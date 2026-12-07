import { describe, expect, it } from "bun:test";
import {
  buildKeySignature,
  computeVisibleAccidentals,
  detectKeySignature,
  spellMidiWithKey,
} from "../src/render/engraving";
import type { SongNote } from "../src/song/types";

describe("Music Engraving (Key Signature & Bar-Level Accidentals)", () => {
  it("detects F# Major for F#-G#-A#-B-C#-D#-F progression", () => {
    const notes: SongNote[] = [66, 68, 70, 71, 73, 75, 77, 78].map((m, i) => ({
      midiNumber: m,
      startTime: i * 0.5,
      duration: 0.5,
    }));
    const key = detectKeySignature(notes);
    expect(key.fifths).toBe(6);
    expect(key.name).toBe("F#");
  });

  it("prints zero redundant accidentals for diatonic notes matching the Key Signature", () => {
    const fSharpKey = buildKeySignature(6, "F#");
    const notes: SongNote[] = [66, 68, 70, 73, 66, 68, 70, 73].map((m, i) => ({
      midiNumber: m,
      startTime: i * 0.5,
      duration: 0.5,
    }));
    const glyphs = computeVisibleAccidentals(notes, fSharpKey, 120);
    expect(glyphs.every((g) => g === "")).toBe(true);
  });

  it("enforces bar-level persistence and resets on barlines, printing natural when cancelling", () => {
    const cMajor = buildKeySignature(0, "C");
    const notes: SongNote[] = [
      { midiNumber: 61, startTime: 0.0, duration: 0.5 }, // bar 0: C#4 -> ♯
      { midiNumber: 61, startTime: 0.5, duration: 0.5 }, // bar 0: C#4 again -> ""
      { midiNumber: 60, startTime: 1.0, duration: 0.5 }, // bar 0: C4 -> ♮
      { midiNumber: 61, startTime: 2.0, duration: 0.5 }, // bar 1 (after 4 beats at 120bpm): C#4 -> ♯
    ];
    const glyphs = computeVisibleAccidentals(notes, cMajor, 120);
    expect(glyphs).toEqual(["♯", "", "♮", "♯"]);
  });

  it("spells Bb correctly in F Major (1 flat)", () => {
    const fMajor = buildKeySignature(-1, "F");
    const spelled = spellMidiWithKey(70, fMajor); // MIDI 70 = Bb4
    expect(spelled.diatonic).toBe(6); // B
    expect(spelled.alter).toBe(-1);   // flat
  });
});
