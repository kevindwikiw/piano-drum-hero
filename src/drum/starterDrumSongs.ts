import type { Song, SongNote } from "../song/types";

function buildPattern(
  bpm: number,
  bars: number,
  stepsPerBar: number,
  stepNotes: (step: number, bar: number) => number[]
): { notes: SongNote[]; duration: number } {
  const stepSec = (60 / bpm) * (4 / stepsPerBar);
  const leadIn = 0.6;
  const notes: SongNote[] = [];

  for (let bar = 0; bar < bars; bar++) {
    for (let step = 0; step < stepsPerBar; step++) {
      const midis = stepNotes(step, bar);
      const startTime = Number((leadIn + (bar * stepsPerBar + step) * stepSec).toFixed(3));
      for (const midiNumber of midis) {
        notes.push({
          midiNumber,
          startTime,
          duration: 0.14,
          velocity: 100,
        });
      }
    }
  }

  const totalDur = Number((leadIn + bars * stepsPerBar * stepSec + 1.0).toFixed(2));
  return { notes, duration: totalDur };
}

const rock = buildPattern(84, 4, 8, (step, bar) => {
  const hits = [42]; // 8th-note Hi-Hat pulse
  if (step === 0 && bar === 0) hits[0] = 49; // Crash on bar 1 beat 1
  if (step === 0 || step === 4) hits.push(36); // Kick on 1 & 3
  if (step === 2 || step === 6) hits.push(38); // Snare on 2 & 4
  if (bar === 3 && step === 7) hits.push(48); // Quick tom pickup at end
  return hits;
});

const disco = buildPattern(104, 4, 8, (step, bar) => {
  const hits: number[] = [];
  if (step % 2 === 0) hits.push(36); // Four-on-the-floor Kick
  else hits.push(42); // Off-beat Hi-Hat
  if (step === 2 || step === 6) hits.push(38); // Snare backbeat
  if (bar === 0 && step === 0) hits.push(49);
  return hits;
});

const fillAndCrash = buildPattern(92, 4, 16, (step, bar) => {
  if (bar === 3 && step >= 8) {
    // 16th-note tom & snare fill across bar 4 beats 3-4
    if (step === 8 || step === 9) return [38];
    if (step === 10 || step === 11) return [48];
    if (step === 12 || step === 13) return [45];
    if (step === 14) return [36];
    return [49, 36]; // Final crash + kick!
  }
  const hits: number[] = [];
  if (step % 2 === 0) hits.push(step === 0 && bar === 0 ? 49 : 51); // Ride groove
  if (step === 0 || step === 6 || step === 8) hits.push(36);
  if (step === 4 || step === 12) hits.push(38);
  return hits;
});

// Tier 1 patterns
const waltz = buildPattern(96, 4, 16, (step, bar) => {
  const hits: number[] = [42];
  if (step === 0) hits.push(36);
  if (step === 4 || step === 8) hits.push(38);
  if (bar === 0 && step === 0) hits.push(49);
  return hits;
});

// Tier 2 patterns
const funk16 = buildPattern(102, 4, 16, (step, bar) => {
  const hits: number[] = [];
  if (step % 2 === 0) hits.push(42);
  if (step === 0 || step === 3 || step === 10) hits.push(36);
  if (step === 4 || step === 12 || step === 7 || step === 9) hits.push(38);
  if (bar === 3 && step >= 12) hits.push([48, 45, 45, 38][step - 12]);
  return hits;
});

const reggae = buildPattern(86, 4, 16, (step) => {
  const hits: number[] = [];
  if (step % 2 === 0) hits.push(42);
  if (step === 8) hits.push(36, 38); // One-drop on beat 3
  return hits;
});

// Tier 3 patterns (Encore Boss)
const metalDoubleKick = buildPattern(144, 4, 16, (step, bar) => {
  const hits: number[] = [];
  hits.push(36); // Continuous 16th double-kick
  if (step % 2 === 0) hits.push(step === 0 && bar === 0 ? 49 : 51);
  if (step === 4 || step === 12) hits.push(38);
  return hits;
});

const jazzSwing = buildPattern(132, 4, 16, (step, bar) => {
  const hits: number[] = [];
  if (step === 0 || step === 4 || step === 7 || step === 8 || step === 12 || step === 15) {
    hits.push(51); // Ride swing pattern
  }
  if (step === 4 || step === 12) hits.push(42); // Hi-hat chick
  if (step === 0 && bar === 0) hits.push(49);
  if (step === 10 || step === 14) hits.push(38);
  return hits;
});

const sambaBoss = buildPattern(138, 4, 16, (step, bar) => {
  const hits: number[] = [];
  if (step % 2 === 0) hits.push(42);
  if (step === 0 || step === 3 || step === 4 || step === 8 || step === 11 || step === 12) {
    hits.push(36);
  }
  if (step === 2 || step === 6 || step === 10 || step === 14) hits.push(38);
  if (bar === 3 && step >= 12) hits.push(step === 15 ? 49 : 45);
  return hits;
});

export const STARTER_DRUM_SONGS: Song[] = [
  // Tier 1 · Opening Licks
  {
    id: "drum-basic-rock",
    title: "Basic Rock Beat",
    artist: "Drum Trainer (8th Groove)",
    bpm: 84,
    duration: rock.duration,
    instrument: "drum",
    tier: 1,
    tierLabel: "Tier 1 · Opening Licks",
    tracks: [{ name: "Drum Kit", isDrum: true, notes: rock.notes }],
  },
  {
    id: "drum-pop-groove",
    title: "Pop Four-on-the-Floor",
    artist: "Drum Trainer (Off-Beat Hat)",
    bpm: 104,
    duration: disco.duration,
    instrument: "drum",
    tier: 1,
    tierLabel: "Tier 1 · Opening Licks",
    tracks: [{ name: "Drum Kit", isDrum: true, notes: disco.notes }],
  },
  {
    id: "drum-simple-waltz",
    title: "Simple Waltz Groove",
    artist: "Drum Trainer (Steady Pulse)",
    bpm: 96,
    duration: waltz.duration,
    instrument: "drum",
    tier: 1,
    tierLabel: "Tier 1 · Opening Licks",
    tracks: [{ name: "Drum Kit", isDrum: true, notes: waltz.notes }],
  },
  // Tier 2 · Rising Virtuoso
  {
    id: "drum-fill-crash",
    title: "Ride Groove & Tom Fill",
    artist: "Drum Trainer (16th Fill)",
    bpm: 92,
    duration: fillAndCrash.duration,
    instrument: "drum",
    tier: 2,
    tierLabel: "Tier 2 · Rising Virtuoso",
    tracks: [{ name: "Drum Kit", isDrum: true, notes: fillAndCrash.notes }],
  },
  {
    id: "drum-funk-16",
    title: "Funk Pocket 16ths",
    artist: "Drum Trainer (Syncopated)",
    bpm: 102,
    duration: funk16.duration,
    instrument: "drum",
    tier: 2,
    tierLabel: "Tier 2 · Rising Virtuoso",
    tracks: [{ name: "Drum Kit", isDrum: true, notes: funk16.notes }],
  },
  {
    id: "drum-reggae-onedrop",
    title: "Reggae One-Drop",
    artist: "Drum Trainer (Beat 3 Drop)",
    bpm: 86,
    duration: reggae.duration,
    instrument: "drum",
    tier: 2,
    tierLabel: "Tier 2 · Rising Virtuoso",
    tracks: [{ name: "Drum Kit", isDrum: true, notes: reggae.notes }],
  },
  // Tier 3 · Encore Boss
  {
    id: "drum-jazz-swing",
    title: "Jazz Swing Ride",
    artist: "Drum Trainer (Swung Ride)",
    bpm: 132,
    duration: jazzSwing.duration,
    instrument: "drum",
    tier: 3,
    tierLabel: "Tier 3 · Encore Boss",
    tracks: [{ name: "Drum Kit", isDrum: true, notes: jazzSwing.notes }],
  },
  {
    id: "drum-metal-doublekick",
    title: "Double-Kick Metal Drive",
    artist: "Drum Trainer (16th Kick)",
    bpm: 144,
    duration: metalDoubleKick.duration,
    instrument: "drum",
    tier: 3,
    tierLabel: "Tier 3 · Encore Boss",
    tracks: [{ name: "Drum Kit", isDrum: true, notes: metalDoubleKick.notes }],
  },
  {
    id: "drum-samba-boss",
    title: "Latin Samba Boss",
    artist: "Drum Trainer (Encore Boss)",
    bpm: 138,
    duration: sambaBoss.duration,
    instrument: "drum",
    tier: 3,
    tierLabel: "Tier 3 · Encore Boss",
    tracks: [{ name: "Drum Kit", isDrum: true, notes: sambaBoss.notes }],
  },
  (() => {
    const jazzSwing = buildPattern(120, 32, 16, (step, bar) => {
      const hits: number[] = [];
      if (step === 0 || step === 4 || step === 7 || step === 8 || step === 12 || step === 15) hits.push(51); // Ride swing
      if (step === 4 || step === 12) hits.push(42); // Hi-hat chik on 2 & 4
      if (step === 0 || (bar % 2 === 1 && step === 10)) hits.push(36); // Feather kick
      if (step === 6 || (bar % 4 === 3 && step === 14)) hits.push(38); // Snare comping
      return hits;
    });
    return {
      id: "drum-jazz-swing-hihat",
      title: "Jazz Swing & Hi-Hat",
      artist: "Drum Trainer (Jazz Standard)",
      bpm: 120,
      duration: jazzSwing.duration,
      instrument: "drum" as const,
      tier: 2,
      tierLabel: "Tier 2 · Rising Virtuoso",
      tracks: [{ name: "Drum Kit", isDrum: true, notes: jazzSwing.notes }],
    };
  })(),
];
