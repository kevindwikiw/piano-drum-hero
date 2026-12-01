import { describe, it, expect } from "bun:test";
import { PianoSynth, computePianoHarmonics } from "../src/audio/pianoSynth";
import { collectNotesInWindow } from "../src/audio/demoPlayback";
import type { SongNote } from "../src/song/types";

describe("Acoustic Piano Synth & Demo Playback", () => {
  it("computes accurate fundamental and warm harmonic frequencies for MIDI pitches", () => {
    const a4 = computePianoHarmonics(69);
    expect(a4.fundamental).toBeCloseTo(440, 2);
    expect(a4.secondHarmonic).toBeCloseTo(880, 2);

    const c4 = computePianoHarmonics(60);
    expect(c4.fundamental).toBeCloseTo(261.63, 1);
  });

  it("safely handles noteOn, noteOff, playNote, and stopAll in headless environments", () => {
    const synth = new PianoSynth();
    expect(() => {
      synth.noteOn(60, 100);
      synth.noteOff(60);
      synth.playNote(64, 0.5, 90);
      synth.stopAll();
    }).not.toThrow();
  });

  it("collects exact notes crossing the playhead window without double-triggering", () => {
    const notes: SongNote[] = [
      { midiNumber: 60, startTime: 0.5, duration: 0.5 },
      { midiNumber: 64, startTime: 0.5, duration: 0.5 },
      { midiNumber: 67, startTime: 1.0, duration: 0.5 },
      { midiNumber: 72, startTime: 1.5, duration: 0.5 },
    ];

    const out: SongNote[] = [];
    collectNotesInWindow(notes, 0.45, 0.52, out);
    expect(out.map((n) => n.midiNumber)).toEqual([60, 64]);

    collectNotesInWindow(notes, 0.52, 0.99, out);
    expect(out.length).toBe(0);

    collectNotesInWindow(notes, 0.99, 1.55, out);
    expect(out.map((n) => n.midiNumber)).toEqual([67, 72]);
  });
});
