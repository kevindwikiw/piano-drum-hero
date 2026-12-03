import type { Song, SongNote } from "../song/types";
import { buildGuitarChordNotes } from "./guitarKit";

function buildChordProgression(
  bpm: number,
  chords: string[],
  beatsPerChord: number = 2
): { notes: SongNote[]; duration: number } {
  const stepSec = (60 / bpm) * beatsPerChord;
  const leadIn = 0.8;
  const notes: SongNote[] = [];
  chords.forEach((ch, i) => {
    notes.push(...buildGuitarChordNotes(ch, leadIn + i * stepSec, stepSec * 0.85));
  });
  return { notes, duration: leadIn + chords.length * stepSec + 0.6 };
}

function buildGuitarTab(
  bpm: number,
  stepSec: number,
  midis: (number | null)[]
): { notes: SongNote[]; duration: number } {
  const leadIn = 0.8;
  const notes: SongNote[] = [];
  midis.forEach((m, i) => {
    if (m === null) return;
    notes.push({
      midiNumber: m,
      startTime: leadIn + i * stepSec,
      duration: Math.max(0.25, stepSec * 0.88),
      velocity: 96,
    });
  });
  return { notes, duration: leadIn + midis.length * stepSec + 0.6 };
}

const openStrings = buildGuitarTab(84, 0.7, [
  40, 45, 50, 55, 59, 64, 59, 55, 50, 45, 40,
]);

const smokeRiff = buildGuitarTab(112, 0.42, [
  40, 43, 45, null, 40, 43, 46, 45, null, 40, 43, 45, 43, 40,
]);

const sevenNation = buildGuitarTab(120, 0.38, [
  52, null, 52, 55, 52, 50, 48, 47, null,
  52, null, 52, 55, 52, 50, 48, 50, 48, 47,
]);

const romanceAnonimo = buildGuitarTab(96, 0.34, [
  64, 59, 55, 64, 59, 55, 64, 59, 55,
  64, 62, 60, 60, 59, 57, 57, 55, 54,
]);

const nothingElse = buildGuitarTab(92, 0.36, [
  40, 55, 59, 64, 59, 55,
  40, 55, 59, 64, 59, 55,
  40, 55, 59, 64, 66, 67, 66, 64,
]);

const asturias = buildGuitarTab(136, 0.22, [
  40, 59, 43, 59, 45, 59, 47, 59,
  48, 59, 47, 59, 45, 59, 43, 59,
  40, 59, 43, 59, 45, 59, 48, 59, 47, 59, 45, 59, 43, 59,
]);

const openChords = buildChordProgression(84, [
  "C", "C", "G", "G", "Am", "Am", "F", "F",
  "C", "G", "Am", "F", "C",
]);

const campfireStrum = buildChordProgression(100, [
  "Em", "Em", "C", "C", "G", "G", "D", "D",
  "Em", "C", "G", "D", "Em",
]);

export const STARTER_GUITAR_SONGS: Song[] = [
  {
    id: "guitar-open-chords",
    title: "Open Chords Strum (C - G - Am - F)",
    artist: "Guitar Trainer (Chord Strum)",
    bpm: 84,
    duration: openChords.duration,
    instrument: "guitar",
    tier: 1,
    tierLabel: "Tier 1 · Opening Licks",
    tracks: [{ name: "Guitar Chords", notes: openChords.notes }],
  },
  {
    id: "guitar-open-strings",
    title: "Open Strings Warmup",
    artist: "Guitar Trainer (E A D G B e)",
    bpm: 84,
    duration: openStrings.duration,
    instrument: "guitar",
    tier: 1,
    tierLabel: "Tier 1 · Opening Licks",
    tracks: [{ name: "Guitar", notes: openStrings.notes }],
  },
  {
    id: "guitar-smoke-riff",
    title: "Classic Rock Riff (0-3-5)",
    artist: "Guitar Trainer (Low E)",
    bpm: 112,
    duration: smokeRiff.duration,
    instrument: "guitar",
    tier: 1,
    tierLabel: "Tier 1 · Opening Licks",
    tracks: [{ name: "Guitar", notes: smokeRiff.notes }],
  },
  {
    id: "guitar-seven-nation",
    title: "Stadium Riff",
    artist: "Guitar Trainer (E Minor)",
    bpm: 120,
    duration: sevenNation.duration,
    instrument: "guitar",
    tier: 2,
    tierLabel: "Tier 2 · Rising Virtuoso",
    tracks: [{ name: "Guitar", notes: sevenNation.notes }],
  },
  {
    id: "guitar-romance-anonimo",
    title: "Romance Anónimo",
    artist: "Classical Guitar (Arpeggio)",
    bpm: 96,
    duration: romanceAnonimo.duration,
    instrument: "guitar",
    tier: 2,
    tierLabel: "Tier 2 · Rising Virtuoso",
    tracks: [{ name: "Guitar", notes: romanceAnonimo.notes }],
  },
  {
    id: "guitar-campfire-strum",
    title: "Campfire Strum (Em - C - G - D)",
    artist: "Guitar Trainer (Pop Strum)",
    bpm: 100,
    duration: campfireStrum.duration,
    instrument: "guitar",
    tier: 2,
    tierLabel: "Tier 2 · Rising Virtuoso",
    tracks: [{ name: "Guitar Chords", notes: campfireStrum.notes }],
  },
  {
    id: "guitar-nothing-else",
    title: "Ballad Arpeggio (Intro)",
    artist: "Guitar Trainer (Open Fingerpicking)",
    bpm: 92,
    duration: nothingElse.duration,
    instrument: "guitar",
    tier: 3,
    tierLabel: "Tier 3 · Encore Boss",
    tracks: [{ name: "Guitar", notes: nothingElse.notes }],
  },
  {
    id: "guitar-asturias",
    title: "Asturias Etude (Boss)",
    artist: "Isaac Albéniz",
    bpm: 136,
    duration: asturias.duration,
    instrument: "guitar",
    tier: 3,
    tierLabel: "Tier 3 · Encore Boss",
    tracks: [{ name: "Guitar", notes: asturias.notes }],
  },
];
