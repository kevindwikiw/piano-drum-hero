import type { Song } from "./types";

export const STARTER_SONGS: Song[] = [
  {
    id: "ode-to-joy",
    title: "Ode to Joy",
    artist: "Ludwig van Beethoven",
    bpm: 120,
    duration: 16,
    tier: 1,
    tierLabel: "Tier 1 · Opening Licks",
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
  // Tier 1 · Opening Licks
  {
    id: "mary-had-a-little-lamb",
    title: "Mary Had a Little Lamb",
    artist: "Traditional",
    bpm: 112,
    duration: 9,
    tier: 1,
    tierLabel: "Tier 1 · Opening Licks",
    tracks: [
      {
        name: "Right Hand (Melody)",
        notes: [64, 62, 60, 62, 64, 64, 64, 62, 62, 62, 64, 67, 67].map((m, i) => ({
          midiNumber: m,
          startTime: 0.5 + i * 0.55,
          duration: 0.45,
          hand: "right" as const,
        })),
      },
      {
        name: "Left Hand (Bass)",
        notes: [48, 48, 43, 48].map((m, i) => ({
          midiNumber: m,
          startTime: 0.5 + i * 1.65,
          duration: 1.2,
          hand: "left" as const,
        })),
      },
    ],
  },
  // Tier 2 · Rising Virtuoso
  {
    id: "minuet-in-g",
    title: "Minuet in G",
    artist: "J.S. Bach",
    bpm: 120,
    duration: 12,
    tier: 2,
    tierLabel: "Tier 2 · Rising Virtuoso",
    tracks: [
      {
        name: "Right Hand (Melody)",
        notes: [74, 67, 69, 71, 72, 74, 67, 67, 76, 72, 74, 76, 78, 79, 67, 67].map((m, i) => ({
          midiNumber: m,
          startTime: 0.5 + i * 0.45,
          duration: 0.38,
          hand: "right" as const,
        })),
      },
      {
        name: "Left Hand (Bass)",
        notes: [55, 57, 59, 60, 59, 55, 57, 55].map((m, i) => ({
          midiNumber: m,
          startTime: 0.5 + i * 0.9,
          duration: 0.8,
          hand: "left" as const,
        })),
      },
    ],
  },
  {
    id: "canon-in-d",
    title: "Canon in D",
    artist: "Johann Pachelbel",
    bpm: 96,
    duration: 13,
    tier: 2,
    tierLabel: "Tier 2 · Rising Virtuoso",
    tracks: [
      {
        name: "Right Hand (Melody)",
        notes: [78, 76, 74, 73, 71, 69, 71, 73, 74, 73, 71, 69, 67, 66, 67, 64].map((m, i) => ({
          midiNumber: m,
          startTime: 0.5 + i * 0.55,
          duration: 0.48,
          hand: "right" as const,
        })),
      },
      {
        name: "Left Hand (Arpeggio)",
        notes: [50, 57, 45, 52, 47, 54, 42, 49, 43, 50, 38, 45, 43, 50, 45, 52].map((m, i) => ({
          midiNumber: m,
          startTime: 0.5 + i * 0.55,
          duration: 0.48,
          hand: "left" as const,
        })),
      },
    ],
  },
  {
    id: "greensleeves",
    title: "Greensleeves",
    artist: "Traditional English",
    bpm: 108,
    duration: 12,
    tier: 2,
    tierLabel: "Tier 2 · Rising Virtuoso",
    tracks: [
      {
        name: "Right Hand (Melody)",
        notes: [69, 72, 74, 76, 77, 76, 74, 71, 67, 69, 71, 72, 69, 69, 68, 69].map((m, i) => ({
          midiNumber: m,
          startTime: 0.5 + i * 0.5,
          duration: 0.42,
          hand: "right" as const,
        })),
      },
      {
        name: "Left Hand (Bass)",
        notes: [45, 52, 43, 50, 45, 52, 40, 47].map((m, i) => ({
          midiNumber: m,
          startTime: 0.5 + i * 1.0,
          duration: 0.85,
          hand: "left" as const,
        })),
      },
    ],
  },
  {
    id: "fur-elise",
    title: "Für Elise (Opening)",
    artist: "Ludwig van Beethoven",
    bpm: 126,
    duration: 11,
    tier: 2,
    tierLabel: "Tier 2 · Rising Virtuoso",
    tracks: [
      {
        name: "Right Hand (Melody)",
        notes: [76, 75, 76, 75, 76, 71, 74, 72, 69, 60, 64, 69, 71, 64, 68, 71, 72].map((m, i) => ({
          midiNumber: m,
          startTime: 0.5 + i * 0.32,
          duration: 0.28,
          hand: "right" as const,
        })),
      },
      {
        name: "Left Hand (Arpeggio)",
        notes: [45, 52, 57, 40, 52, 56, 45, 52, 57].map((m, i) => ({
          midiNumber: m,
          startTime: 0.5 + i * 0.64,
          duration: 0.5,
          hand: "left" as const,
        })),
      },
    ],
  },
  // Tier 3 · Encore Boss
  {
    id: "moonlight-sonata",
    title: "Moonlight Sonata (1st Mvt)",
    artist: "Ludwig van Beethoven",
    bpm: 100,
    duration: 13,
    tier: 3,
    tierLabel: "Tier 3 · Encore Boss",
    tracks: [
      {
        name: "Right Hand (Triplets)",
        notes: [
          68, 73, 76, 68, 73, 76, 68, 73, 76, 68, 73, 76,
          69, 73, 76, 69, 73, 76, 69, 74, 78, 69, 74, 78,
        ].map((m, i) => ({
          midiNumber: m,
          startTime: 0.5 + i * 0.28,
          duration: 0.24,
          hand: "right" as const,
        })),
      },
      {
        name: "Left Hand (Octave Bass)",
        notes: [37, 49, 35, 47, 33, 45, 30, 42].map((m, i) => ({
          midiNumber: m,
          startTime: 0.5 + (i >> 1) * 1.68,
          duration: 1.5,
          hand: "left" as const,
        })),
      },
    ],
  },
  {
    id: "prelude-e-minor",
    title: "Prelude in E Minor",
    artist: "Frédéric Chopin",
    bpm: 96,
    duration: 12,
    tier: 3,
    tierLabel: "Tier 3 · Encore Boss",
    tracks: [
      {
        name: "Right Hand (Melody)",
        notes: [71, 79, 78, 76, 74, 72, 71, 69, 67, 66, 64].map((m, i) => ({
          midiNumber: m,
          startTime: 0.5 + i * 0.72,
          duration: 0.65,
          hand: "right" as const,
        })),
      },
      {
        name: "Left Hand (Chords)",
        notes: Array.from({ length: 24 }, (_, i) => {
          const step = i % 3;
          const base = i < 12 ? [43, 52, 55] : [42, 50, 54];
          return {
            midiNumber: base[step],
            startTime: 0.5 + Math.floor(i / 3) * 0.9,
            duration: 0.75,
            hand: "left" as const,
          };
        }),
      },
    ],
  },
  {
    id: "turkish-march",
    title: "Turkish March (Rondo Alla Turca)",
    artist: "W.A. Mozart",
    bpm: 138,
    duration: 12,
    tier: 3,
    tierLabel: "Tier 3 · Encore Boss",
    tracks: [
      {
        name: "Right Hand (16th Runs)",
        notes: [
          71, 69, 68, 69, 72, 74, 72, 71, 72, 76, 77, 76, 75, 76,
          83, 81, 80, 81, 83, 81, 80, 81, 84, 81, 79, 78, 76,
        ].map((m, i) => ({
          midiNumber: m,
          startTime: 0.5 + i * 0.22,
          duration: 0.19,
          hand: "right" as const,
        })),
      },
      {
        name: "Left Hand (Alberti Bass)",
        notes: [45, 52, 57, 52, 45, 52, 57, 52, 40, 47, 52, 47, 45, 52, 57, 52].map((m, i) => ({
          midiNumber: m,
          startTime: 0.5 + i * 0.36,
          duration: 0.3,
          hand: "left" as const,
        })),
      },
    ],
  },
  {
    id: "bumblebee-boss",
    title: "Flight of the Bumblebee (Boss)",
    artist: "Rimsky-Korsakov",
    bpm: 160,
    duration: 10,
    tier: 3,
    tierLabel: "Tier 3 · Encore Boss",
    tracks: [
      {
        name: "Right Hand (Chromatic Boss)",
        notes: [
          76, 75, 74, 73, 72, 71, 70, 69, 70, 71, 72, 73, 74, 75, 76, 75,
          74, 73, 72, 71, 70, 69, 68, 67, 68, 69, 70, 71, 72, 73, 74, 76,
        ].map((m, i) => ({
          midiNumber: m,
          startTime: 0.5 + i * 0.16,
          duration: 0.14,
          hand: "right" as const,
        })),
      },
      {
        name: "Left Hand (Staccato Bass)",
        notes: [45, 52, 45, 52, 40, 47, 40, 47, 45, 52, 45, 52].map((m, i) => ({
          midiNumber: m,
          startTime: 0.5 + i * 0.42,
          duration: 0.25,
          hand: "left" as const,
        })),
      },
    ],
  },
  (() => {
    const beat = 60 / 96;
    const rhPattern = [65, 69, 72, 71, 67, 71, 74, 72, 64, 67, 71, 69, 64, 67, 69, 67];
    const lhRoots = [50, 43, 48, 45];
    const rhNotes: { midiNumber: number; startTime: number; duration: number; hand: "right" }[] = [];
    const lhNotes: { midiNumber: number; startTime: number; duration: number; hand: "left" }[] = [];
    for (let bar = 0; bar < 24; bar++) {
      const t0 = 0.6 + bar * 4 * beat;
      const root = lhRoots[bar % lhRoots.length];
      lhNotes.push({ midiNumber: root, startTime: t0, duration: beat * 1.8, hand: "left" });
      lhNotes.push({ midiNumber: root + 7, startTime: t0 + 2 * beat, duration: beat * 1.8, hand: "left" });
      for (let s = 0; s < 4; s++) {
        const idx = (bar * 4 + s) % rhPattern.length;
        rhNotes.push({ midiNumber: rhPattern[idx], startTime: t0 + s * beat, duration: beat * 0.85, hand: "right" });
      }
    }
    return {
      id: "piano-midnight-jazz",
      title: "Midnight Jazz Ballad",
      artist: "Piano Trainer (Jazz)",
      bpm: 96,
      duration: Math.ceil(0.6 + 24 * 4 * beat),
      tier: 2,
      tierLabel: "Tier 2 · Rising Virtuoso",
      tracks: [
        { name: "Right Hand (Jazz Melody)", notes: rhNotes },
        { name: "Left Hand (Shell Bass)", notes: lhNotes },
      ],
    };
  })(),
];
