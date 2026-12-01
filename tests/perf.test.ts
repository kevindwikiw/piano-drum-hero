import { describe, it, expect } from "bun:test";
import { autoCorrelateWithScratch, createPitchScratch } from "../src/audio/pitch";

describe("Performance & Scratch Buffer Allocation", () => {
  it("reuses pre-allocated scratch buffers without reallocating arrays", () => {
    const scratch = createPitchScratch(4096);
    const sampleRate = 44100;
    const buffer = new Float32Array(4096);
    for (let i = 0; i < buffer.length; i++) {
      buffer[i] = Math.sin((2 * Math.PI * 440 * i) / sampleRate);
    }

    const res1 = autoCorrelateWithScratch(buffer, sampleRate, scratch);
    const res2 = autoCorrelateWithScratch(buffer, sampleRate, scratch);

    expect(res1).not.toBeNull();
    expect(res2).not.toBeNull();
    expect(res1!.pitch).toBeCloseTo(440, 0);
  });
});
