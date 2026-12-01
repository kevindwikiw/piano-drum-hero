import type { Song } from "./types";

export const STARTER_SONGS: Song[] = [
  {
    id: "ode-to-joy",
    title: "Ode to Joy",
    artist: "Ludwig van Beethoven",
    bpm: 120,
    duration: 16,
    tracks: [
      {
        name: "Right Hand (Melody)",
        notes: [
          // E4, E4, F4, G4, G4, F4, E4, D4, C4, C4, D4, E4, E4, D4, D4
          { midiNumber: 64, startTime: 0.5, duration: 0.45, hand: "right" },
          { midiNumber: 64, startTime: 1.0, duration: 0.45, hand: "right" },
          { midiNumber: 65, startTime: 1.5, duration: 0.45, hand: "right" },
          { midiNumber: 67, startTime: 2.0, duration: 0.45, hand: "right" },
          { midiNumber: 67, startTime: 2.5, duration: 0.45, hand: "right" },
          { midiNumber: 65, startTime: 3.0, duration: 0.45, hand: "right" },
          { midiNumber: 64, startTime: 3.5, duration: 0.45, hand: "right" },
          { midiNumber: 62, startTime: 4.0, duration: 0.45, hand: "right" },
          { midiNumber: 60, startTime: 4.5, duration: 0.45, hand: "right" },
          { midiNumber: 60, startTime: 5.0, duration: 0.45, hand: "right" },
          { midiNumber: 62, startTime: 5.5, duration: 0.45, hand: "right" },
          { midiNumber: 64, startTime: 6.0, duration: 0.45, hand: "right" },
          { midiNumber: 64, startTime: 6.5, duration: 0.7, hand: "right" },
          { midiNumber: 62, startTime: 7.25, duration: 0.2, hand: "right" },
          { midiNumber: 62, startTime: 7.5, duration: 0.9, hand: "right" },
        ],
      },
      {
        name: "Left Hand (Bass Accompaniment)",
        notes: [
          // C3 bass notes on measure beats (C3=48, G2=43)
          { midiNumber: 48, startTime: 0.5, duration: 0.9, hand: "left" },
          { midiNumber: 48, startTime: 1.5, duration: 0.9, hand: "left" },
          { midiNumber: 48, startTime: 2.5, duration: 0.9, hand: "left" },
          { midiNumber: 48, startTime: 3.5, duration: 0.9, hand: "left" },
          { midiNumber: 48, startTime: 4.5, duration: 0.9, hand: "left" },
          { midiNumber: 43, startTime: 5.5, duration: 0.9, hand: "left" },
          { midiNumber: 48, startTime: 6.5, duration: 0.9, hand: "left" },
          { midiNumber: 43, startTime: 7.5, duration: 0.9, hand: "left" },
        ],
      },
    ],
  },
  {
    id: "twinkle-twinkle",
    title: "Twinkle Twinkle Little Star",
    artist: "Traditional",
    bpm: 100,
    duration: 16,
    tracks: [
      {
        name: "Right Hand (Melody)",
        notes: [
          { midiNumber: 60, startTime: 0.5, duration: 0.5, hand: "right" },
          { midiNumber: 60, startTime: 1.1, duration: 0.5, hand: "right" },
          { midiNumber: 67, startTime: 1.7, duration: 0.5, hand: "right" },
          { midiNumber: 67, startTime: 2.3, duration: 0.5, hand: "right" },
          { midiNumber: 69, startTime: 2.9, duration: 0.5, hand: "right" },
          { midiNumber: 69, startTime: 3.5, duration: 0.5, hand: "right" },
          { midiNumber: 67, startTime: 4.1, duration: 1.0, hand: "right" },
          { midiNumber: 65, startTime: 5.3, duration: 0.5, hand: "right" },
          { midiNumber: 65, startTime: 5.9, duration: 0.5, hand: "right" },
          { midiNumber: 64, startTime: 6.5, duration: 0.5, hand: "right" },
          { midiNumber: 64, startTime: 7.1, duration: 0.5, hand: "right" },
          { midiNumber: 62, startTime: 7.7, duration: 0.5, hand: "right" },
          { midiNumber: 62, startTime: 8.3, duration: 0.5, hand: "right" },
          { midiNumber: 60, startTime: 8.9, duration: 1.0, hand: "right" },
        ],
      },
      {
        name: "Left Hand (Bass Accompaniment)",
        notes: [
          // C3 chord root, F2, C3, G2
          { midiNumber: 48, startTime: 0.5, duration: 1.0, hand: "left" },
          { midiNumber: 52, startTime: 1.7, duration: 1.0, hand: "left" }, // E3
          { midiNumber: 53, startTime: 2.9, duration: 1.0, hand: "left" }, // F3
          { midiNumber: 48, startTime: 4.1, duration: 1.0, hand: "left" }, // C3
          { midiNumber: 53, startTime: 5.3, duration: 1.0, hand: "left" }, // F3
          { midiNumber: 52, startTime: 6.5, duration: 1.0, hand: "left" }, // E3
          { midiNumber: 43, startTime: 7.7, duration: 1.0, hand: "left" }, // G2
          { midiNumber: 48, startTime: 8.9, duration: 1.0, hand: "left" }, // C3
        ],
      },
    ],
  },
  {
    id: "c-major-scale",
    title: "C Major Scale Warmup",
    artist: "Exercise",
    bpm: 100,
    duration: 10,
    tracks: [
      {
        name: "Right Hand (Treble)",
        notes: [
          { midiNumber: 60, startTime: 0.5, duration: 0.5, hand: "right" },
          { midiNumber: 62, startTime: 1.1, duration: 0.5, hand: "right" },
          { midiNumber: 64, startTime: 1.7, duration: 0.5, hand: "right" },
          { midiNumber: 65, startTime: 2.3, duration: 0.5, hand: "right" },
          { midiNumber: 67, startTime: 2.9, duration: 0.5, hand: "right" },
          { midiNumber: 69, startTime: 3.5, duration: 0.5, hand: "right" },
          { midiNumber: 71, startTime: 4.1, duration: 0.5, hand: "right" },
          { midiNumber: 72, startTime: 4.7, duration: 1.0, hand: "right" },
        ],
      },
      {
        name: "Left Hand (Bass Octave)",
        notes: [
          { midiNumber: 48, startTime: 0.5, duration: 0.5, hand: "left" }, // C3
          { midiNumber: 50, startTime: 1.1, duration: 0.5, hand: "left" }, // D3
          { midiNumber: 52, startTime: 1.7, duration: 0.5, hand: "left" }, // E3
          { midiNumber: 53, startTime: 2.3, duration: 0.5, hand: "left" }, // F3
          { midiNumber: 55, startTime: 2.9, duration: 0.5, hand: "left" }, // G3
          { midiNumber: 57, startTime: 3.5, duration: 0.5, hand: "left" }, // A3
          { midiNumber: 59, startTime: 4.1, duration: 0.5, hand: "left" }, // B3
          { midiNumber: 60, startTime: 4.7, duration: 1.0, hand: "left" }, // C4
        ],
      },
    ],
  },
];
