import { describe, it, expect } from "bun:test";
import { midiToFrequency, frequencyToMidi, midiToNoteName, isBlackKey } from "../src/core/notes";

describe("Notes Math & Mapping", () => {
  it("converts MIDI note 69 to 440Hz (A4)", () => {
    expect(midiToFrequency(69)).toBeCloseTo(440, 2);
    expect(midiToNoteName(69)).toBe("A4");
    expect(isBlackKey(69)).toBe(false);
  });

  it("converts MIDI note 60 to ~261.63Hz (C4)", () => {
    expect(midiToFrequency(60)).toBeCloseTo(261.63, 1);
    expect(midiToNoteName(60)).toBe("C4");
    expect(isBlackKey(60)).toBe(false);
  });

  it("identifies black keys correctly (e.g. C#4 = 61)", () => {
    expect(isBlackKey(61)).toBe(true);
    expect(midiToNoteName(61)).toBe("C#4");
  });

  it("maps frequency back to nearest MIDI note with cents offset", () => {
    const res = frequencyToMidi(442);
    expect(res.midi).toBe(69);
    expect(res.noteName).toBe("A4");
    expect(res.centsOff).toBeGreaterThan(0);
  });
});
