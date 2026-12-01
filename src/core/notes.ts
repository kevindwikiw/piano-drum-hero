const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function frequencyToMidi(freq: number): { midi: number; noteName: string; centsOff: number } {
  if (freq <= 0) {
    return { midi: 0, noteName: "C-1", centsOff: 0 };
  }
  const exactMidi = 69 + 12 * Math.log2(freq / 440);
  const midi = Math.round(exactMidi);
  const exactFreq = midiToFrequency(midi);
  const centsOff = 1200 * Math.log2(freq / exactFreq);
  return {
    midi,
    noteName: midiToNoteName(midi),
    centsOff,
  };
}

export function midiToNoteName(midi: number): string {
  const noteIndex = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES[noteIndex]}${octave}`;
}

export function isBlackKey(midi: number): boolean {
  const noteIndex = ((midi % 12) + 12) % 12;
  return [1, 3, 6, 8, 10].includes(noteIndex);
}

export function getOctave(midi: number): number {
  return Math.floor(midi / 12) - 1;
}

export const PIANO_KEYS_88 = {
  MIN_MIDI: 21, // A0
  MAX_MIDI: 108, // C8
  TOTAL_KEYS: 88,
  WHITE_KEYS_COUNT: 52,
  BLACK_KEYS_COUNT: 36,
};
