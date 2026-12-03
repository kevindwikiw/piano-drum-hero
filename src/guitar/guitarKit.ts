export interface GuitarStringDef {
  /** 0 = Low E2 (thickest), 5 = High E4 (thinnest) */
  index: number;
  name: string;
  openMidi: number;
  colorHex: string;
  rgb: [number, number, number];
}

export const GUITAR_STRINGS: readonly GuitarStringDef[] = [
  { index: 0, name: "E2", openMidi: 40, colorHex: "#e05a47", rgb: [0.88, 0.35, 0.28] }, // Red: Bass Anchor
  { index: 1, name: "A2", openMidi: 45, colorHex: "#e59838", rgb: [0.90, 0.60, 0.22] }, // Orange: Warm Pulse
  { index: 2, name: "D3", openMidi: 50, colorHex: "#e5c547", rgb: [0.90, 0.77, 0.28] }, // Yellow: Bright Rhythm
  { index: 3, name: "G3", openMidi: 55, colorHex: "#4cae73", rgb: [0.30, 0.68, 0.45] }, // Green: Mid Balance
  { index: 4, name: "B3", openMidi: 59, colorHex: "#4a90d9", rgb: [0.29, 0.56, 0.85] }, // Blue: Melodic Calm
  { index: 5, name: "e4", openMidi: 64, colorHex: "#9b6bd6", rgb: [0.61, 0.42, 0.84] }, // Violet: High Peak
] as const;

export interface GuitarStringFret {
  stringIndex: number;
  stringName: string;
  fret: number;
  midi: number;
}

/**
 * Maps a MIDI note (40..88) to the most ergonomic guitar string (0..5) and fret (0..24),
 * preferring open strings and lower frets (<= 12).
 */
export function mapMidiToGuitarStringFret(midi: number, preferredStringIndex?: number): GuitarStringFret {
  const clamped = Math.max(40, Math.min(88, Math.round(midi)));
  if (
    preferredStringIndex !== undefined &&
    preferredStringIndex >= 0 &&
    preferredStringIndex < GUITAR_STRINGS.length
  ) {
    const s = GUITAR_STRINGS[preferredStringIndex];
    if (clamped >= s.openMidi) {
      return {
        stringIndex: s.index,
        stringName: s.name,
        fret: clamped - s.openMidi,
        midi: clamped,
      };
    }
  }
  // Pick highest-pitched string whose openMidi <= clamped (keeps fret as low as possible)
  for (let i = GUITAR_STRINGS.length - 1; i >= 0; i--) {
    const s = GUITAR_STRINGS[i];
    if (clamped >= s.openMidi) {
      return {
        stringIndex: s.index,
        stringName: s.name,
        fret: clamped - s.openMidi,
        midi: clamped,
      };
    }
  }
  return { stringIndex: 0, stringName: "E2", fret: 0, midi: 40 };
}

/** Standard open-chord voicings as [stringIndex (0=E2..5=e4), fret] pairs */
export const GUITAR_CHORD_VOICINGS: Record<string, readonly [number, number][]> = {
  C: [[1, 3], [2, 2], [3, 0], [4, 1], [5, 0]],
  G: [[0, 3], [1, 2], [2, 0], [3, 0], [4, 3], [5, 3]],
  Am: [[1, 0], [2, 2], [3, 2], [4, 1], [5, 0]],
  F: [[2, 3], [3, 2], [4, 1], [5, 1]],
  Em: [[0, 0], [1, 2], [2, 2], [3, 0], [4, 0], [5, 0]],
  Dm: [[2, 0], [3, 2], [4, 3], [5, 1]],
  D: [[2, 0], [3, 2], [4, 3], [5, 2]],
  E: [[0, 0], [1, 2], [2, 2], [3, 1], [4, 0], [5, 0]],
  A: [[1, 0], [2, 2], [3, 2], [4, 2], [5, 0]],
};

export function buildGuitarChordNotes(
  chordName: string,
  startTime: number,
  duration: number
): import("../song/types").SongNote[] {
  const voicing = GUITAR_CHORD_VOICINGS[chordName];
  if (!voicing) return [];
  return voicing.map(([stringIndex, fret]) => ({
    midiNumber: GUITAR_STRINGS[stringIndex].openMidi + fret,
    startTime,
    duration,
    velocity: 94,
    stringIndex,
    chordName,
  }));
}

export interface GuitarLaneRect {
  stringIndex: number;
  x: number;
  width: number;
}

export function calculateGuitarLanePositions(totalWidth: number): GuitarLaneRect[] {
  const padX = Math.max(16, totalWidth * 0.08);
  const usableW = Math.max(120, totalWidth - padX * 2);
  const laneW = usableW / GUITAR_STRINGS.length;
  return GUITAR_STRINGS.map((s, i) => ({
    stringIndex: s.index,
    x: padX + i * laneW + 4,
    width: Math.max(16, laneW - 8),
  }));
}
