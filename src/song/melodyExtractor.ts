import type { Track, SongNote } from "./types";

/**
 * Isolates the highest monophonic melody line (Option A)
 * by clustering notes occurring at roughly the same time and taking the highest pitch.
 */
export function extractTopMelody(track: Track): Track {
  if (track.notes.length === 0) return { ...track, notes: [] };

  // Sort notes strictly by startTime ascending, then midiNumber descending
  const sorted = [...track.notes].sort((a, b) => (a.startTime - b.startTime) || (b.midiNumber - a.midiNumber));

  const melodyNotes: SongNote[] = [];

  for (const note of sorted) {
    if (melodyNotes.length === 0) {
      melodyNotes.push({ ...note });
      continue;
    }

    const last = melodyNotes[melodyNotes.length - 1];

    // If starting at almost identical time (< 40ms difference), keep the higher pitch
    if (Math.abs(note.startTime - last.startTime) < 0.04) {
      if (note.midiNumber > last.midiNumber) {
        melodyNotes[melodyNotes.length - 1] = { ...note };
      }
    } else if (note.startTime >= last.startTime + 0.04) {
      // If note starts before last note finishes, truncate last note's duration so it doesn't overlap
      if (last.startTime + last.duration > note.startTime) {
        last.duration = Math.max(0.05, note.startTime - last.startTime);
      }
      melodyNotes.push({ ...note });
    }
  }

  return {
    name: `${track.name} (Melody)`,
    notes: melodyNotes,
  };
}
