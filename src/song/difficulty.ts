import type { DifficultyLevel, Song, SongNote, Track } from "./types";

export type { DifficultyLevel };

export interface DifficultyMeta {
  id: DifficultyLevel;
  label: string;
  shortLabel: string;
  color: string;
}

export const DIFFICULTY_LEVELS: readonly DifficultyMeta[] = [
  { id: "easy", label: "Easy", shortLabel: "EASY", color: "#4ade80" },
  { id: "medium", label: "Medium", shortLabel: "MED", color: "#facc15" },
  { id: "hard", label: "Hard", shortLabel: "HARD", color: "#fb923c" },
  { id: "expert", label: "Expert", shortLabel: "EXP", color: "#f43f5e" },
] as const;

const songDifficultyCache = new WeakMap<
  Song,
  Partial<Record<DifficultyLevel, Song>>
>();

/** Compute a 1–5 star difficulty rating from a song's note density and polyphony. */
export function computeSongDifficultyRating(song: Song): 1 | 2 | 3 | 4 | 5 {
  let totalNotes = 0;
  const onsetTimes = new Set<number>();
  for (const track of song.tracks) {
    totalNotes += track.notes.length;
    for (const n of track.notes) {
      onsetTimes.add(Math.round(n.startTime * 20)); // 50ms buckets
    }
  }
  if (totalNotes === 0 || song.duration <= 0) return 1;

  const nps = totalNotes / song.duration;
  const avgPolyphony = onsetTimes.size > 0 ? totalNotes / onsetTimes.size : 1;
  const score = nps + (avgPolyphony - 1) * 1.4;

  if (score < 2.2) return 1;
  if (score < 3.6) return 2;
  if (score < 5.2) return 3;
  if (score < 7.5) return 4;
  return 5;
}

export function formatDifficultyStars(rating: 1 | 2 | 3 | 4 | 5): string {
  return "★".repeat(rating) + "☆".repeat(5 - rating);
}

const CORE_DRUM_EASY = new Set([35, 36, 38, 40, 42, 44, 46]);
const CORE_DRUM_MEDIUM = new Set([35, 36, 38, 40, 42, 44, 46, 49, 51, 57]);

function thinDrumNotes(notes: SongNote[], level: DifficultyLevel): SongNote[] {
  if (level === "expert") return notes;

  const sorted = [...notes].sort((a, b) => a.startTime - b.startTime);
  const minGap = level === "easy" ? 0.28 : level === "medium" ? 0.16 : 0.08;
  const allowedSet =
    level === "easy"
      ? CORE_DRUM_EASY
      : level === "medium"
        ? CORE_DRUM_MEDIUM
        : null;

  const lastHitByPiece = new Map<number, number>();
  const result: SongNote[] = [];

  for (const note of sorted) {
    if (allowedSet && !allowedSet.has(note.midiNumber)) continue;
    const prev = lastHitByPiece.get(note.midiNumber);
    if (prev !== undefined && note.startTime - prev < minGap) continue;
    lastHitByPiece.set(note.midiNumber, note.startTime);
    result.push(note);
  }

  // Fallback: if filtering removed everything, keep thinned original notes
  if (result.length === 0 && sorted.length > 0) {
    return sorted.filter((_, i) => i % (level === "easy" ? 3 : 2) === 0);
  }
  return result;
}

function thinPianoNotes(notes: SongNote[], level: DifficultyLevel): SongNote[] {
  if (level === "expert") return notes;

  const sorted = [...notes].sort(
    (a, b) => a.startTime - b.startTime || b.midiNumber - a.midiNumber
  );

  // Group into chord slices (notes within 35ms)
  const slices: SongNote[][] = [];
  for (const note of sorted) {
    const lastSlice = slices[slices.length - 1];
    if (lastSlice && note.startTime - lastSlice[0].startTime <= 0.035) {
      lastSlice.push(note);
    } else {
      slices.push([note]);
    }
  }

  const maxPerSlice = level === "easy" ? 1 : level === "medium" ? 2 : 3;
  const minGap = level === "easy" ? 0.32 : level === "medium" ? 0.18 : 0.08;

  let lastKeptTime = -Infinity;
  const result: SongNote[] = [];

  for (const slice of slices) {
    const sliceTime = slice[0].startTime;
    if (sliceTime - lastKeptTime < minGap) continue;

    // Sort slice descending by pitch so index 0 is top melody, last is lowest bass
    const byPitch = [...slice].sort((a, b) => b.midiNumber - a.midiNumber);
    let picked: SongNote[];

    if (maxPerSlice === 1 || byPitch.length <= maxPerSlice) {
      picked = byPitch.slice(0, maxPerSlice);
    } else if (maxPerSlice === 2) {
      // Top melody + lowest bass
      picked = [byPitch[0], byPitch[byPitch.length - 1]];
    } else {
      // Top melody + middle harmony + lowest bass
      const mid = byPitch[Math.floor(byPitch.length / 2)];
      picked = [byPitch[0], mid, byPitch[byPitch.length - 1]];
    }

    result.push(...picked);
    lastKeptTime = sliceTime;
  }

  return result;
}

function arrangeTrack(
  track: Track,
  isDrumSong: boolean,
  level: DifficultyLevel
): Track {
  const isDrum = Boolean(track.isDrum || isDrumSong);
  const notes = isDrum
    ? thinDrumNotes(track.notes, level)
    : thinPianoNotes(track.notes, level);
  return { ...track, notes };
}

/**
 * Arrange any Song (Piano or Drum) for the requested Guitar Hero-style difficulty level.
 * Results are cached per (song, level) in a WeakMap for O(1) repeat switching.
 */
export function arrangeSongForDifficulty(
  song: Song,
  level: DifficultyLevel
): Song {
  let byLevel = songDifficultyCache.get(song);
  if (!byLevel) {
    byLevel = {};
    songDifficultyCache.set(song, byLevel);
  }
  const cached = byLevel[level];
  if (cached) return cached;

  const arranged: Song =
    level === "expert"
      ? { ...song, difficulty: "expert" }
      : {
          ...song,
          difficulty: level,
          tracks: song.tracks.map((t) =>
            arrangeTrack(t, song.instrument === "drum", level)
          ),
        };

  byLevel[level] = arranged;
  return arranged;
}

/**
 * Returns the song's explicit tier (1-3) or auto-classifies imported MIDI songs
 * from their 1-5 star difficulty rating (1-2★ -> Tier 1, 3★ -> Tier 2, 4-5★ -> Tier 3).
 */
export function getEffectiveTier(song: Song): 1 | 2 | 3 {
  if (song.tier === 1 || song.tier === 2 || song.tier === 3) return song.tier;
  const stars = computeSongDifficultyRating(song);
  if (stars <= 2) return 1;
  if (stars === 3) return 2;
  return 3;
}
