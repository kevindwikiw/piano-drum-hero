import { isBlackKey } from "../core/notes";
import type { Hand, Song, SongNote } from "./types";

export type FingeringStyle = "standard" | "anchored" | "relaxed" | "off";

type Finger = 1 | 2 | 3 | 4 | 5;
const FINGERS: readonly Finger[] = [1, 2, 3, 4, 5];

// Comfortable semitone spans [minComf, maxComf] for ordered finger pairs (lowFinger < highFinger)
// Based on Parncutt et al. (1997) "An Ergonomic Model of Keyboard Fingering for Melodic Fragments"
const SPAN_TABLE: Record<string, [number, number]> = {
  "1-2": [1, 4],
  "1-3": [2, 5],
  "1-4": [4, 6],
  "1-5": [5, 12],
  "2-3": [1, 3],
  "2-4": [2, 5],
  "2-5": [4, 8],
  "3-4": [1, 3],
  "3-5": [2, 5],
  "4-5": [1, 4],
};

function singleNoteCost(midi: number, finger: Finger): number {
  let cost = 0;

  // Parncutt Rule: Thumb-on-Black & Pinky-on-Black anatomical penalty
  if (isBlackKey(midi)) {
    if (finger === 1) cost += 5.0;
    else if (finger === 5) cost += 3.0;
  }

  // Natural preference: Thumb (1), Middle (3), & Pinky (5) anchor 5-finger positions cleanly
  if (finger === 2) cost += 0.04;
  else if (finger === 4) cost += 0.05;
  else if (finger === 5) cost += 0.03;

  return cost;
}

function transitionCost(
  midi1: number,
  f1: Finger,
  midi2: number,
  f2: Finger,
  hand: Hand,
  style: FingeringStyle = "standard"
): number {
  let cost = 0;

  // Mirror pitch direction for Left Hand so one ergonomic model handles both hands
  const orientedDelta = hand === "right" ? midi2 - midi1 : midi1 - midi2;
  const fingerDelta = f2 - f1;

  // Same pitch
  if (orientedDelta === 0) {
    return f1 === f2 ? 0 : 2.5;
  }

  // Extending pinky (5->5) by 1-2 semitones keeps the thumb anchored on the home key (e.g., C-position);
  // shifting thumb (1->1) costs slightly more so home position is preferred over moving the thumb
  if (fingerDelta === 0) {
    if (Math.abs(orientedDelta) <= 2 && f1 === 5) {
      return style === "anchored" ? 0.56 : style === "relaxed" ? 1.1 : 0.7;
    }
    if (Math.abs(orientedDelta) <= 2 && f1 === 1) {
      return style === "anchored" ? 4.4 : style === "relaxed" ? 1.8 : 3.6;
    }
    return Math.abs(orientedDelta) <= 2 ? 3.2 : Math.abs(orientedDelta) >= 10 ? 4.0 : 8.0;
  }

  // Extra Thumb-on-Black penalty when transitioning to/from a white key (Parncutt Rule)
  if ((f1 === 1 && isBlackKey(midi1) && !isBlackKey(midi2)) ||
      (f2 === 1 && isBlackKey(midi2) && !isBlackKey(midi1))) {
    cost += 2.0;
  }

  // Natural same-direction movement (e.g., ascending pitch with ascending RH finger)
  if ((orientedDelta > 0 && fingerDelta > 0) || (orientedDelta < 0 && fingerDelta < 0)) {
    const lowF = Math.min(f1, f2);
    const highF = Math.max(f1, f2);
    const absSemi = Math.abs(orientedDelta);
    const [minComf, maxComf] = SPAN_TABLE[`${lowF}-${highF}`] ?? [1, 5];

    if (absSemi < minComf) {
      // Cramped finger spacing
      cost += (minComf - absSemi) * 1.5;
    } else if (absSemi > maxComf) {
      // Octave / major-7th arpeggio reaches (11-12 semitones) favor natural 1-5 and 1-4 pivots over 1-2/1-3
      if (absSemi >= 11 && absSemi <= 12) {
        if (lowF === 1 && highF === 5) cost += 0.4;
        else if (lowF === 1 && highF === 4) cost += 0.9;
        else if (lowF === 1 && highF === 3) cost += 2.8;
        else cost += (absSemi - maxComf) * 2.5;
      } else {
        cost += absSemi >= 8 ? 1.2 : (absSemi - maxComf) * 2.5;
      }
    } else {
      // Prefer adjacent fingers for stepwise motion;
      // thumb-to-pinky (1-5) on a 5th (7-8 semitones) is natural without step penalty
      if (!(lowF === 1 && highF === 5 && absSemi >= 7 && absSemi <= 8)) {
        const idealFingerStep = Math.max(1, Math.round(absSemi / 2));
        cost += Math.abs(Math.abs(fingerDelta) - idealFingerStep) * 0.35;
      }
    }
    return cost;
  }

  // Opposite direction: Thumb-Under / Finger-Cross-Over
  const absSemi = Math.abs(orientedDelta);
  if (f1 === 1 || f2 === 1) {
    const other = f1 === 1 ? f2 : f1;
    // Standard piano thumb-under (1 under 3 preferred for diatonic scales, 1 under 4 for 4th degree)
    if (absSemi <= 4 && other === 3) {
      return cost + 1.5;
    }
    if (absSemi <= 4 && other === 4) {
      return cost + 2.0;
    }
    if (absSemi <= 3 && other === 2) {
      return cost + 2.6;
    }
    if (other === 5) {
      return cost + 10.0;
    }
    return cost + 4.5 + Math.max(0, absSemi - 4) * 1.5;
  }

  // Non-thumb finger crossing over another non-thumb finger is awkward
  return cost + 14.0 + absSemi;
}

function validExplicitFinger(finger?: number): Finger | undefined {
  return finger !== undefined && finger >= 1 && finger <= 5 && Number.isInteger(finger)
    ? (finger as Finger)
    : undefined;
}

interface ChordSlice {
  notes: SongNote[];
  candidates: Finger[][];
  staticCosts: number[];
  centroids: number[];
}

function generateChordFingerCombos(
  notes: SongNote[],
  hand: Hand,
  enforceExplicit: boolean
): Finger[][] {
  const m = notes.length;
  const results: Finger[][] = [];
  const current: Finger[] = new Array(m);

  // RH ascending pitches -> ascending fingers; LH ascending pitches -> descending fingers
  const backtrack = (idx: number, prevChoice: number) => {
    if (idx === m) {
      results.push([...current]);
      return;
    }
    const explicit = enforceExplicit ? validExplicitFinger(notes[idx].finger) : undefined;
    if (hand === "right") {
      for (let f = prevChoice + 1; f <= 5; f++) {
        if (explicit && explicit !== f) continue;
        current[idx] = f as Finger;
        backtrack(idx + 1, f);
      }
    } else {
      for (let f = prevChoice - 1; f >= 1; f--) {
        if (explicit && explicit !== f) continue;
        current[idx] = f as Finger;
        backtrack(idx + 1, f);
      }
    }
  };

  backtrack(0, hand === "right" ? 0 : 6);
  return results;
}

function chordStaticCost(notes: SongNote[], fingers: Finger[], hand: Hand): number {
  let cost = 0;
  for (let i = 0; i < notes.length; i++) {
    cost += singleNoteCost(notes[i].midiNumber, fingers[i]);
  }

  for (let i = 0; i < notes.length; i++) {
    for (let j = i + 1; j < notes.length; j++) {
      const absSemi = Math.abs(notes[j].midiNumber - notes[i].midiNumber);
      const lowF = Math.min(fingers[i], fingers[j]);
      const highF = Math.max(fingers[i], fingers[j]);
      const [minComf, maxComf] = SPAN_TABLE[`${lowF}-${highF}`] ?? [1, 5];

      if (absSemi < minComf) {
        cost += (minComf - absSemi) * 1.5;
      } else if (absSemi > maxComf) {
        // Allow ergonomic 1-4 octave pivot (especially on black-key octaves where pinky is awkward)
        if (lowF === 1 && highF === 4 && absSemi >= 10 && absSemi <= 12) {
          cost += 1.4;
        } else {
          cost += (absSemi - maxComf) * 2.5;
        }
      } else if (hand === "right" || hand === "left") {
        // Gentle preference for natural spacing inside comfortable span
        const idealSpan = (highF - lowF) * 1.85;
        cost += Math.abs(absSemi - idealSpan) * 0.04;
      }
    }
  }
  return cost;
}

function estimateHandCentroid(notes: SongNote[], fingers: Finger[], hand: Hand): number {
  let sum = 0;
  for (let i = 0; i < notes.length; i++) {
    const offset = hand === "right" ? -(fingers[i] - 1) * 1.75 : (fingers[i] - 1) * 1.75;
    sum += notes[i].midiNumber + offset;
  }
  return sum / notes.length;
}

function sliceTransitionCost(
  prev: ChordSlice,
  prevFingers: Finger[],
  prevCentroid: number,
  curr: ChordSlice,
  currFingers: Finger[],
  currCentroid: number,
  hand: Hand,
  style: FingeringStyle = "standard"
): number {
  if (prev.notes.length === 1 && curr.notes.length === 1) {
    return transitionCost(
      prev.notes[0].midiNumber,
      prevFingers[0],
      curr.notes[0].midiNumber,
      currFingers[0],
      hand,
      style
    );
  }

  // Hand frame shift cost between chords/notes
  let cost = Math.abs(currCentroid - prevCentroid) * 0.22;

  // Common-tone finger continuity (repeated chords or shared notes keep the same finger)
  for (let i = 0; i < curr.notes.length; i++) {
    const cm = curr.notes[i].midiNumber;
    const cf = currFingers[i];
    for (let j = 0; j < prev.notes.length; j++) {
      if (prev.notes[j].midiNumber === cm) {
        if (prevFingers[j] !== cf) {
          cost += 0.9;
        }
        break;
      }
    }
  }

  return cost;
}

/**
 * Computes globally optimal ergonomic piano fingerings (1=Thumb .. 5=Pinky)
 * for a single hand's chronological note/chord sequence using Chord-Slice
 * Dynamic Programming based on Parncutt et al. (1997) & polyphonic chord models.
 * Preserves any explicit fingerings.
 */
export function assignHandFingering(
  notes: SongNote[],
  hand: Hand,
  style: FingeringStyle = "standard"
): SongNote[] {
  if (notes.length === 0) return [];
  if (style === "off") {
    return notes.map((n) => ({ ...n, finger: undefined, anchorMidi: undefined }));
  }

  const sorted = [...notes].sort((a, b) => a.startTime - b.startTime || a.midiNumber - b.midiNumber);
  const n = sorted.length;

  // 1. Group simultaneous notes (<= 35ms) into ChordSlices
  const slices: ChordSlice[] = [];
  let start = 0;
  while (start < n) {
    const t0 = sorted[start].startTime;
    let end = start + 1;
    while (end < n && sorted[end].startTime - t0 <= 0.055) {
      end++;
    }
    const rawGroup = sorted.slice(start, end);
    // Deduplicate identical MIDI pitches in the same slice for finger assignment
    const uniqueNotes: SongNote[] = [];
    for (const item of rawGroup) {
      if (uniqueNotes.length === 0 || uniqueNotes[uniqueNotes.length - 1].midiNumber !== item.midiNumber) {
        uniqueNotes.push(item);
      }
    }

    // Cap to at most 5 distinct notes per hand slice
    const chordNotes = uniqueNotes.length <= 5 ? uniqueNotes : uniqueNotes.slice(0, 5);
    let candidates: Finger[][];
    if (chordNotes.length === 1) {
      const explicit = validExplicitFinger(chordNotes[0].finger);
      candidates = explicit ? [[explicit]] : FINGERS.map((f) => [f]);
    } else {
      candidates = generateChordFingerCombos(chordNotes, hand, true);
      if (candidates.length === 0) {
        candidates = generateChordFingerCombos(chordNotes, hand, false);
      }
    }

    const staticCosts = candidates.map((combo) =>
      chordNotes.length === 1
        ? singleNoteCost(chordNotes[0].midiNumber, combo[0])
        : chordStaticCost(chordNotes, combo, hand)
    );
    const centroids = candidates.map((combo) => estimateHandCentroid(chordNotes, combo, hand));

    slices.push({ notes: chordNotes, candidates, staticCosts, centroids });
    start = end;
  }

  // 2. Forward DP pass over ChordSlices
  const m = slices.length;
  const dp: number[][] = new Array(m);
  const parent: number[][] = new Array(m);

  dp[0] = [...slices[0].staticCosts];
  parent[0] = new Array(slices[0].candidates.length).fill(-1);

  for (let i = 1; i < m; i++) {
    const prevSlice = slices[i - 1];
    const currSlice = slices[i];
    let prevEndTime = 0;
    for (const pn of prevSlice.notes) {
      const endT = pn.startTime + pn.duration;
      if (endT > prevEndTime) prevEndTime = endT;
    }
    const isPhraseBreak = currSlice.notes[0].startTime - prevEndTime >= 0.35;

    const cCount = currSlice.candidates.length;
    const pCount = prevSlice.candidates.length;
    dp[i] = new Array(cCount).fill(Infinity);
    parent[i] = new Array(cCount).fill(-1);

    for (let cIdx = 0; cIdx < cCount; cIdx++) {
      const currFingers = currSlice.candidates[cIdx];
      const currStatic = currSlice.staticCosts[cIdx];
      const currCent = currSlice.centroids[cIdx];
      let bestCost = Infinity;
      let bestPrev = -1;

      for (let pIdx = 0; pIdx < pCount; pIdx++) {
        const prevCost = dp[i - 1][pIdx];
        if (!Number.isFinite(prevCost)) continue;

        const trans = isPhraseBreak
          ? 0
          : sliceTransitionCost(
              prevSlice,
              prevSlice.candidates[pIdx],
              prevSlice.centroids[pIdx],
              currSlice,
              currFingers,
              currCent,
              hand,
              style
            );
        const total = prevCost + trans + currStatic;
        if (total < bestCost) {
          bestCost = total;
          bestPrev = pIdx;
        }
      }

      dp[i][cIdx] = bestCost;
      parent[i][cIdx] = bestPrev;
    }
  }

  // 3. Backtrack optimal finger sequence per slice
  let bestLastIdx = 0;
  for (let cIdx = 1; cIdx < dp[m - 1].length; cIdx++) {
    if (dp[m - 1][cIdx] < dp[m - 1][bestLastIdx]) {
      bestLastIdx = cIdx;
    }
  }

  const chosenBySlice: Finger[][] = new Array(m);
  let currIdx = bestLastIdx;
  for (let i = m - 1; i >= 0; i--) {
    const safeIdx = currIdx >= 0 ? currIdx : 0;
    chosenBySlice[i] = slices[i].candidates[safeIdx];
    currIdx = parent[i][safeIdx];
  }

  // Map slice finger assignments back to all original sorted notes
  const chosen: Finger[] = new Array(n);
  let noteCursor = 0;
  for (let sIdx = 0; sIdx < m; sIdx++) {
    const slice = slices[sIdx];
    const combo = chosenBySlice[sIdx];
    const t0 = sorted[noteCursor].startTime;
    while (noteCursor < n && sorted[noteCursor].startTime - t0 <= 0.035) {
      const nm = sorted[noteCursor].midiNumber;
      const matchIdx = slice.notes.findIndex((sn) => sn.midiNumber === nm);
      chosen[noteCursor] = combo[matchIdx >= 0 ? matchIdx : combo.length - 1];
      noteCursor++;
    }
  }

  // Compute thumb anchorMidi per note so pinky extensions (e.g. G4->A4) keep the thumb visually anchored on C4
  const DIATONIC_STEPS = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
  const toWhiteIndex = (m: number) => Math.floor(m / 12) * 7 + DIATONIC_STEPS[((m % 12) + 12) % 12];
  const whiteIndexToMidi = (idx: number) => {
    const oct = Math.floor(idx / 7);
    const deg = ((idx % 7) + 7) % 7;
    const semitones = [0, 2, 4, 5, 7, 9, 11][deg];
    return oct * 12 + semitones;
  };

  let currentThumbAnchor = sorted[0].midiNumber;
  return sorted.map((note, idx) => {
    const finger = validExplicitFinger(note.finger) ?? chosen[idx];
    const midi = note.midiNumber;
    const prevFinger = idx > 0 ? (validExplicitFinger(sorted[idx - 1].finger) ?? chosen[idx - 1]) : finger;
    const nextNote = idx + 1 < n ? sorted[idx + 1] : null;
    const nextFinger = nextNote ? (validExplicitFinger(nextNote.finger) ?? chosen[idx + 1]) : null;

    if (hand === "right") {
      if (finger === 1) {
        currentThumbAnchor = midi;
      } else {
        const spanFromAnchor = midi - currentThumbAnchor;
        const maxSpan = prevFinger === 5 ? 9 : 7;
        const keepAnchor = finger === 5 && spanFromAnchor >= 4 && spanFromAnchor <= maxSpan;
        if (!keepAnchor) {
          if (finger === 5 && nextNote && nextFinger === 1 && nextNote.midiNumber - midi >= 4 && nextNote.midiNumber - midi <= 7) {
            currentThumbAnchor = nextNote.midiNumber;
          } else {
            currentThumbAnchor = whiteIndexToMidi(toWhiteIndex(midi) - (finger - 1));
          }
        }
      }
    } else {
      if (finger === 1) {
        currentThumbAnchor = midi;
      } else {
        const spanFromAnchor = currentThumbAnchor - midi;
        const maxSpan = prevFinger === 5 ? 9 : 7;
        const keepAnchor = finger === 5 && spanFromAnchor >= 4 && spanFromAnchor <= maxSpan;
        if (!keepAnchor) {
          if (finger === 5 && nextNote && nextFinger === 1 && nextNote.midiNumber - midi >= 4 && nextNote.midiNumber - midi <= 7) {
            currentThumbAnchor = nextNote.midiNumber;
          } else {
            currentThumbAnchor = whiteIndexToMidi(toWhiteIndex(midi) + (finger - 1));
          }
        }
      }
    }

    return {
      ...note,
      finger,
      anchorMidi: currentThumbAnchor,
    };
  });
}

export interface UpcomingHandGuide {
  anchorMidi: number;
  fingerToMidi: Map<number, number>;
}

/**
 * Finds the next upcoming note/chord for a given hand at or after `fromTime`
 * so the resting hand guide always aligns with the exact opening/next keys.
 */
export function getUpcomingHandGuide(
  notes: SongNote[],
  hand: Hand,
  fromTime: number = 0
): UpcomingHandGuide | null {
  let firstIdx = -1;
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    if ((n.hand || "right") !== hand) continue;
    if (n.startTime >= fromTime - 0.05) {
      firstIdx = i;
      break;
    }
  }
  if (firstIdx === -1) return null;

  const t0 = notes[firstIdx].startTime;
  const firstNote = notes[firstIdx];
  const fingerToMidi = new Map<number, number>();
  let anchorMidi = firstNote.anchorMidi ?? firstNote.midiNumber;

  for (let i = firstIdx; i < notes.length; i++) {
    const n = notes[i];
    if (n.startTime - t0 > 0.055) break;
    if ((n.hand || "right") !== hand) continue;
    if (n.finger) {
      fingerToMidi.set(n.finger, n.midiNumber);
    }
    if (n.anchorMidi !== undefined) {
      anchorMidi = n.anchorMidi;
    }
  }

  return { anchorMidi, fingerToMidi };
}

/**
 * Assigns ergonomic piano fingerings (1-5) for both Right Hand and Left Hand across all tracks.
 */
const songFingeringCache = new WeakMap<Song, Partial<Record<FingeringStyle, Song>>>();

export function assignSongFingering(song: Song, style: FingeringStyle = "standard"): Song {
  let byStyle = songFingeringCache.get(song);
  const cached = byStyle?.[style];
  if (cached) return cached;

  const result: Song = {
    ...song,
    tracks: song.tracks.map((track) => {
      const rh: SongNote[] = [];
      const lh: SongNote[] = [];
      for (const n of track.notes) {
        const hand: Hand = n.hand || (n.midiNumber < 60 ? "left" : "right");
        if (hand === "left") lh.push({ ...n, hand });
        else rh.push({ ...n, hand });
      }
      const assigned = [
        ...assignHandFingering(rh, "right", style),
        ...assignHandFingering(lh, "left", style),
      ].sort((a, b) => a.startTime - b.startTime || a.midiNumber - b.midiNumber);
      return { ...track, notes: assigned };
    }),
  };

  if (!byStyle) {
    byStyle = {};
    songFingeringCache.set(song, byStyle);
  }
  byStyle[style] = result;
  return result;
}
