import type { SongNote } from "../song/types";

export interface KeySignature {
  /** Circle-of-fifths count: -7..+7 (negative = flats, positive = sharps) */
  fifths: number;
  name: string;
  preferFlats: boolean;
  /** Default alteration (-1, 0, +1) for diatonic steps [C, D, E, F, G, A, B] */
  keyAlterByDiatonic: [number, number, number, number, number, number, number];
}

// Krumhansl-Kessler (1982) / Krumhansl-Schmuckler tonal hierarchy profiles
const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

// Order of sharps: F(3), C(0), G(4), D(1), A(5), E(2), B(6)
const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6];
// Order of flats: B(6), E(2), A(5), D(1), G(4), C(0), F(3)
const FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3];

// Semitone (0..11) -> circle-of-fifths for Major keys (prefers fewer accidentals)
const MAJOR_FIFTHS = [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5];
const MAJOR_NAMES = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
// Relative minor shares the same key signature as major +3 semitones
const MINOR_FIFTHS = [-3, 4, -1, -6, 1, -4, 3, -2, 5, 0, -5, 2];
const MINOR_NAMES = ["Cm", "C#m", "Dm", "Ebm", "Em", "Fm", "F#m", "Gm", "G#m", "Am", "Bbm", "Bm"];

export function buildKeySignature(fifths: number, name: string): KeySignature {
  const clamped = Math.max(-7, Math.min(7, fifths));
  const alters: [number, number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0, 0];
  if (clamped > 0) {
    for (let i = 0; i < clamped; i++) alters[SHARP_ORDER[i]] = 1;
  } else if (clamped < 0) {
    for (let i = 0; i < -clamped; i++) alters[FLAT_ORDER[i]] = -1;
  }
  return {
    fifths: clamped,
    name,
    preferFlats: clamped < 0,
    keyAlterByDiatonic: alters,
  };
}

function pearsonCorrelation(xs: number[], ys: number[], shift: number): number {
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < 12; i++) {
    sumX += xs[(i + shift) % 12];
    sumY += ys[i];
  }
  const meanX = sumX / 12;
  const meanY = sumY / 12;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < 12; i++) {
    const dx = xs[(i + shift) % 12] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  return den > 0 ? num / den : 0;
}

/**
 * Krumhansl-Schmuckler key signature detection weighted by note duration.
 */
export function detectKeySignature(notes: SongNote[]): KeySignature {
  if (notes.length === 0) return buildKeySignature(0, "C");
  const hist = new Array<number>(12).fill(0);
  for (let i = 0; i < notes.length; i++) {
    const pc = ((notes[i].midiNumber % 12) + 12) % 12;
    hist[pc] += Math.max(0.1, notes[i].duration);
  }

  let bestScore = -Infinity;
  let bestFifths = 0;
  let bestName = "C";

  for (let tonic = 0; tonic < 12; tonic++) {
    const majScore = pearsonCorrelation(hist, MAJOR_PROFILE, tonic);
    if (majScore > bestScore) {
      bestScore = majScore;
      bestFifths = MAJOR_FIFTHS[tonic];
      bestName = MAJOR_NAMES[tonic];
    }
    const minScore = pearsonCorrelation(hist, MINOR_PROFILE, tonic);
    if (minScore > bestScore) {
      bestScore = minScore;
      bestFifths = MINOR_FIFTHS[tonic];
      bestName = MINOR_NAMES[tonic];
    }
  }

  return buildKeySignature(bestFifths, bestName);
}

const NATURAL_SEMITONES = [0, 2, 4, 5, 7, 9, 11];
const SHARP_SPELLING: { diatonic: number; alter: number }[] = [
  { diatonic: 0, alter: 0 }, // C
  { diatonic: 0, alter: 1 }, // C#
  { diatonic: 1, alter: 0 }, // D
  { diatonic: 1, alter: 1 }, // D#
  { diatonic: 2, alter: 0 }, // E
  { diatonic: 3, alter: 0 }, // F
  { diatonic: 3, alter: 1 }, // F#
  { diatonic: 4, alter: 0 }, // G
  { diatonic: 4, alter: 1 }, // G#
  { diatonic: 5, alter: 0 }, // A
  { diatonic: 5, alter: 1 }, // A#
  { diatonic: 6, alter: 0 }, // B
];
const FLAT_SPELLING: { diatonic: number; alter: number }[] = [
  { diatonic: 0, alter: 0 },  // C
  { diatonic: 1, alter: -1 }, // Db
  { diatonic: 1, alter: 0 },  // D
  { diatonic: 2, alter: -1 }, // Eb
  { diatonic: 2, alter: 0 },  // E
  { diatonic: 3, alter: 0 },  // F
  { diatonic: 4, alter: -1 }, // Gb
  { diatonic: 4, alter: 0 },  // G
  { diatonic: 5, alter: -1 }, // Ab
  { diatonic: 5, alter: 0 },  // A
  { diatonic: 6, alter: -1 }, // Bb
  { diatonic: 6, alter: 0 },  // B
];

export function spellMidiWithKey(
  midi: number,
  key: KeySignature
): { octave: number; diatonic: number; step: number; alter: number } {
  const octave = Math.floor(midi / 12) - 1;
  const semitone = ((midi % 12) + 12) % 12;

  // Prefer a diatonic letter whose key-signature pitch matches this exact semitone
  for (let d = 0; d < 7; d++) {
    const keyAlter = key.keyAlterByDiatonic[d];
    const expectedSemi = ((NATURAL_SEMITONES[d] + keyAlter) % 12 + 12) % 12;
    if (expectedSemi === semitone) {
      let adjOctave = octave;
      if (d === 0 && semitone === 11) adjOctave -= 1; // Cb
      if (d === 6 && semitone === 0) adjOctave += 1;  // B#
      return {
        octave: adjOctave,
        diatonic: d,
        step: (adjOctave - 4) * 7 + d,
        alter: keyAlter,
      };
    }
  }

  const sp = (key.preferFlats ? FLAT_SPELLING : SHARP_SPELLING)[semitone];
  return {
    octave,
    diatonic: sp.diatonic,
    step: (octave - 4) * 7 + sp.diatonic,
    alter: sp.alter,
  };
}

export type AccidentalGlyph = "" | "♯" | "♭" | "♮";

/**
 * Computes bar-by-bar, octave-specific accidental glyphs according to engraving rules:
 * - No accidental printed when pitch matches key signature
 * - Bar-level persistence per octave
 * - Resets at every barline
 * - Prints natural (♮) when cancelling a key-signature accidental or prior bar accidental
 */
export function computeVisibleAccidentals(
  notes: SongNote[],
  key: KeySignature,
  bpm: number
): AccidentalGlyph[] {
  const result = new Array<AccidentalGlyph>(notes.length).fill("");
  if (notes.length === 0) return result;

  const measureSec = (60 / Math.max(40, Math.min(260, bpm || 120))) * 4;
  const anchorTime = notes[0].startTime;
  let currentBar = -1;
  const barState = new Map<string, number>();

  for (let i = 0; i < notes.length; i++) {
    const note = notes[i];
    const barIdx = Math.floor((note.startTime - anchorTime + 0.005) / measureSec);
    if (barIdx !== currentBar) {
      currentBar = barIdx;
      barState.clear();
    }

    const spelled = spellMidiWithKey(note.midiNumber, key);
    const stateKey = `${spelled.octave}:${spelled.diatonic}`;
    const activeAlter = barState.get(stateKey) ?? key.keyAlterByDiatonic[spelled.diatonic];

    if (spelled.alter !== activeAlter) {
      barState.set(stateKey, spelled.alter);
      result[i] = spelled.alter === 1 ? "♯" : spelled.alter === -1 ? "♭" : "♮";
    }
  }

  return result;
}
