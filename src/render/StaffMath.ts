export interface StaffNotePosition {
  midi: number;
  naturalMidi: number;
  clef: "treble" | "bass";
  step: number;             // Diatonic step relative to Middle C (C4 = 0)
  lineOffset: number;       // Step relative to the bottom line of the assigned clef
  isAccidental: boolean;
  ledgerLines: number[];    // Steps where ledger lines must be drawn
}

const SEMITONE_TO_DIATONIC: { step: number; isSharp: boolean; naturalOffset: number }[] = [
  { step: 0, isSharp: false, naturalOffset: 0 },  // C
  { step: 0, isSharp: true, naturalOffset: 0 },   // C#
  { step: 1, isSharp: false, naturalOffset: 0 },  // D
  { step: 1, isSharp: true, naturalOffset: 0 },   // D#
  { step: 2, isSharp: false, naturalOffset: 0 },  // E
  { step: 3, isSharp: false, naturalOffset: 0 },  // F
  { step: 3, isSharp: true, naturalOffset: 0 },   // F#
  { step: 4, isSharp: false, naturalOffset: 0 },  // G
  { step: 4, isSharp: true, naturalOffset: 0 },   // G#
  { step: 5, isSharp: false, naturalOffset: 0 },  // A
  { step: 5, isSharp: true, naturalOffset: 0 },   // A#
  { step: 6, isSharp: false, naturalOffset: 0 },  // B
];

export function midiToStaffPosition(midi: number, preferredClef?: "treble" | "bass"): StaffNotePosition {
  const octave = Math.floor(midi / 12) - 1;
  const semitone = ((midi % 12) + 12) % 12;
  const diatonicInfo = SEMITONE_TO_DIATONIC[semitone];

  // Global diatonic step relative to Middle C (C4 = 0)
  const step = (octave - 4) * 7 + diatonicInfo.step;
  const isAccidental = diatonicInfo.isSharp;
  const naturalMidi = isAccidental ? midi - 1 : midi;

  // Decide clef: C4 (step 0) and above defaults to treble; below C4 defaults to bass
  const clef = preferredClef ? preferredClef : step >= 0 ? "treble" : "bass";

  const ledgerLines: number[] = [];

  if (clef === "treble") {
    // Treble bottom line is E4 (step 2), top line is F5 (step 10)
    const lineOffset = step - 2;

    // Below treble staff: C4 (step 0), A3 (step -2), etc.
    if (step <= 0) {
      for (let s = 0; s >= step; s -= 2) {
        ledgerLines.push(s);
      }
    }
    // Above treble staff: A5 (step 12), C6 (step 14), etc.
    else if (step >= 12) {
      for (let s = 12; s <= step; s += 2) {
        ledgerLines.push(s);
      }
    }

    return { midi, naturalMidi, clef, step, lineOffset, isAccidental, ledgerLines };
  } else {
    // Bass bottom line is G2 (step -10), top line is A3 (step -2)
    const lineOffset = step - (-10);

    // Below bass staff: E2 (step -12), C2 (step -14), etc.
    if (step <= -12) {
      for (let s = -12; s >= step; s -= 2) {
        ledgerLines.push(s);
      }
    }
    // Above bass staff: C4 (step 0), E4 (step 2), etc.
    else if (step >= 0) {
      for (let s = 0; s <= step; s += 2) {
        ledgerLines.push(s);
      }
    }

    return { midi, naturalMidi, clef, step, lineOffset, isAccidental, ledgerLines };
  }
}
