export type Hand = "right" | "left";
export type DifficultyLevel = "easy" | "medium" | "hard" | "expert";

export interface TimeSignature {
  numerator: number;
  denominator: number;
}

export interface SongNote {
  midiNumber: number;
  startTime: number;  // in seconds
  duration: number;   // in seconds
  velocity?: number;
  hand?: Hand;
  finger?: 1 | 2 | 3 | 4 | 5;
  anchorMidi?: number; // Thumb anchor MIDI for hand-guide rendering
  stringIndex?: number; // 0..5 for 6-string guitar
  chordName?: string;   // e.g. "C", "G", "Am", "F"
}

export interface Track {
  name: string;
  channel?: number;
  isDrum?: boolean;
  notes: SongNote[];
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  bpm: number;
  timeSignature?: TimeSignature;
  duration: number; // in seconds
  instrument?: "piano" | "drum" | "guitar";
  difficulty?: DifficultyLevel;
  tier?: number;
  tierLabel?: string;
  tracks: Track[];
}
