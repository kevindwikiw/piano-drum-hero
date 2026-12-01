import { describe, it, expect } from "bun:test";
import { autoCorrelate, matchTargetHarmonics } from "../src/audio/pitch";
import { AudioDetector } from "../src/audio/detector";

describe("Pitch Detection & Guided Matching", () => {
  it("detects 440Hz sine wave via autocorrelation", () => {
    const sampleRate = 44100;
    const freq = 440;
    const buffer = new Float32Array(2048);
    for (let i = 0; i < buffer.length; i++) {
      buffer[i] = Math.sin((2 * Math.PI * freq * i) / sampleRate);
    }

    const result = autoCorrelate(buffer, sampleRate);
    expect(result).not.toBeNull();
    expect(result!.pitch).toBeCloseTo(440, 0);
    expect(result!.clarity).toBeGreaterThan(0.9);
  });

  it("detects C4 (261.63Hz) and C3 (130.81Hz) accurately without lobe leakage", () => {
    const sampleRate = 44100;
    const bufferC4 = new Float32Array(4096);
    for (let i = 0; i < bufferC4.length; i++) {
      bufferC4[i] = Math.sin((2 * Math.PI * 261.63 * i) / sampleRate);
    }
    const resultC4 = autoCorrelate(bufferC4, sampleRate);
    expect(resultC4).not.toBeNull();
    expect(resultC4!.pitch).toBeCloseTo(261.63, 0);

    const bufferC3 = new Float32Array(4096);
    for (let i = 0; i < bufferC3.length; i++) {
      bufferC3[i] = Math.sin((2 * Math.PI * 130.81 * i) / sampleRate);
    }
    const resultC3 = autoCorrelate(bufferC3, sampleRate);
    expect(resultC3).not.toBeNull();
    expect(resultC3!.pitch).toBeCloseTo(130.81, 0);
  });

  it("rejects DC offset signals", () => {
    const sampleRate = 44100;
    const bufferDC = new Float32Array(2048).fill(0.5);
    const resultDC = autoCorrelate(bufferDC, sampleRate);
    expect(resultDC).toBeNull();
  });

  it("returns null on silence / low amplitude noise", () => {
    const sampleRate = 44100;
    const buffer = new Float32Array(2048).fill(0.001);
    const result = autoCorrelate(buffer, sampleRate);
    expect(result).toBeNull();
  });

  it("verifies matching target harmonics when correct note is present", () => {
    const sampleRate = 44100;
    const a4 = 69; // 440Hz
    const buffer = new Float32Array(2048);
    for (let i = 0; i < buffer.length; i++) {
      // Fundamental + 2nd harmonic
      buffer[i] = 0.7 * Math.sin((2 * Math.PI * 440 * i) / sampleRate) +
                  0.3 * Math.sin((2 * Math.PI * 880 * i) / sampleRate);
    }
    expect(matchTargetHarmonics(buffer, sampleRate, a4)).toBe(true);
    expect(matchTargetHarmonics(buffer, sampleRate, 60)).toBe(false); // C4 mismatch
  });

  it("detects audio onset spike accurately", () => {
    const detector = new AudioDetector();
    const quiet = new Float32Array(512).fill(0.005);
    const loud = new Float32Array(512).fill(0.3);

    expect(detector.isOnset(quiet)).toBe(false);
    expect(detector.isOnset(loud)).toBe(true);
  });
});
