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

export const STARTER_DRUM_SONGS: Song[] = [
  {
    id: "drum-basic-rock",
    title: "Basic Rock Beat",
    artist: "Drum Trainer (8th Groove)",
    bpm: 84,
    duration: rock.duration,
    instrument: "drum",
    tracks: [{ name: "Drum Kit", isDrum: true, notes: rock.notes }],
  },
  {
    id: "drum-pop-groove",
    title: "Pop Four-on-the-Floor",
    artist: "Drum Trainer (Off-Beat Hat)",
    bpm: 104,
    duration: disco.duration,
    instrument: "drum",
    tracks: [{ name: "Drum Kit", isDrum: true, notes: disco.notes }],
  },
  {
    id: "drum-fill-crash",
    title: "Ride Groove & Tom Fill",
    artist: "Drum Trainer (16th Fill)",
    bpm: 92,
    duration: fillAndCrash.duration,
    instrument: "drum",
    tracks: [{ name: "Drum Kit", isDrum: true, notes: fillAndCrash.notes }],
  },
];
