import { frequencyToMidi, midiToFrequency } from "../core/notes";

export interface PitchResult {
  pitch: number;
  clarity: number;
}

export interface PitchScratch {
  nsdf: Float32Array;
  maxLag: number;
}

export function createPitchScratch(bufferSize: number): PitchScratch {
  const maxLag = Math.floor(bufferSize / 2);
  return {
    nsdf: new Float32Array(maxLag + 1),
    maxLag,
  };
}

// Global reusable scratch for calls without explicit scratch
let defaultScratch: PitchScratch | null = null;

export function autoCorrelate(
  buffer: Float32Array,
  sampleRate: number,
  clarityThreshold: number = 0.8
): PitchResult | null {
  if (!defaultScratch || defaultScratch.maxLag < Math.floor(buffer.length / 2)) {
    defaultScratch = createPitchScratch(buffer.length);
  }
  return autoCorrelateWithScratch(buffer, sampleRate, defaultScratch, clarityThreshold);
}

/**
 * Normalized Square Difference Function (NSDF / McLeod Pitch Method)
 * with pre-allocated scratch buffers to avoid any GC allocations.
 */
export function autoCorrelateWithScratch(
  buffer: Float32Array,
  sampleRate: number,
  scratch: PitchScratch,
  clarityThreshold: number = 0.8
): PitchResult | null {
  const size = buffer.length;
  if (size < 256) return null;

  // 1. DC offset removal (mean subtraction) and RMS energy check
  let sum = 0;
  for (let i = 0; i < size; i++) sum += buffer[i];
  const mean = sum / size;

  let sumSquares = 0;
  for (let i = 0; i < size; i++) {
    const val = buffer[i] - mean;
    sumSquares += val * val;
  }

  const rms = Math.sqrt(sumSquares / size);
  if (rms < 0.008) {
    return null; // Silence or pure DC
  }

  // 2. Frequency range bounds (A0 ~27.5 Hz to C8 ~4186 Hz)
  const minPeriod = Math.max(2, Math.floor(sampleRate / 4200));
  const maxPeriod = Math.min(scratch.maxLag, Math.floor(sampleRate / 27));

  const windowSize = size - maxPeriod;
  if (windowSize <= 0) return null;

  const nsdf = scratch.nsdf;
  const step = windowSize > 1024 ? 2 : 1;

  for (let tau = minPeriod; tau <= maxPeriod; tau++) {
    let r = 0;
    let m = 0;
    for (let i = 0; i < windowSize; i += step) {
      const x1 = buffer[i] - mean;
      const x2 = buffer[i + tau] - mean;
      r += x1 * x2;
      m += x1 * x1 + x2 * x2;
    }
    nsdf[tau] = m > 0 ? (2 * r) / m : 0;
  }

  // 3. Peak picking: find all local maxima above threshold after passing initial descent
  let maxPos = -1;
  let maxVal = -1;
  let firstPassPos = -1;
  let hasDropped = false;

  for (let tau = minPeriod + 1; tau < maxPeriod; tau++) {
    if (!hasDropped && nsdf[tau] < 0.3) {
      hasDropped = true;
    }

    if (hasDropped) {
      if (nsdf[tau] > nsdf[tau - 1] && nsdf[tau] >= nsdf[tau + 1] && nsdf[tau] >= clarityThreshold) {
        if (firstPassPos === -1) {
          firstPassPos = tau;
        }
        if (nsdf[tau] > maxVal) {
          maxVal = nsdf[tau];
          maxPos = tau;
        }
      }
    }
  }

  if (maxPos <= 0 || maxVal < clarityThreshold) {
    return null;
  }

  // Choose the first peak if within 90% of global max to prevent subharmonic doubling
  const targetPeakPos =
    firstPassPos !== -1 && nsdf[firstPassPos] >= maxVal * 0.9 ? firstPassPos : maxPos;

  // 4. Parabolic interpolation on the chosen peak
  const alpha = nsdf[targetPeakPos - 1];
  const beta = nsdf[targetPeakPos];
  const gamma = nsdf[targetPeakPos + 1];
  const delta = (alpha - gamma) / (2 * (alpha - 2 * beta + gamma));
  const refinedPeriod = targetPeakPos + (Math.abs(delta) < 1 ? delta : 0);

  const pitch = sampleRate / refinedPeriod;
  return { pitch, clarity: maxVal };
}

/**
 * Goertzel algorithm to compute power of a specific frequency in the buffer.
 */
function goertzelPower(buffer: Float32Array, sampleRate: number, targetFreq: number): number {
  const n = buffer.length;
  const k = (n * targetFreq) / sampleRate;
  const w = (2 * Math.PI * k) / n;
  const coeff = 2 * Math.cos(w);
  const hannStep = (2 * Math.PI) / Math.max(1, n - 1);

  let q0 = 0;
  let q1 = 0;
  let q2 = 0;

  for (let i = 0; i < n; i++) {
    const win = 0.5 * (1 - Math.cos(hannStep * i));
    q0 = coeff * q1 - q2 + buffer[i] * win;
    q2 = q1;
    q1 = q0;
  }

  return q1 * q1 + q2 * q2 - coeff * q1 * q2;
}

/**
 * Guided harmonic matching: verifies whether energy is concentrated
 * around the target fundamental frequency f0 or its second harmonic.
 */
export function matchTargetHarmonics(
  buffer: Float32Array,
  sampleRate: number,
  targetMidi: number
): boolean {
  const f0 = midiToFrequency(targetMidi);
  const detected = autoCorrelate(buffer, sampleRate, 0.7);
  if (detected) {
    const ratio = detected.pitch / f0;
    // Check if detected pitch matches target f0 or 2*f0 within ±3% (~50 cents)
    if (Math.abs(ratio - 1.0) < 0.03 || Math.abs(ratio - 2.0) < 0.03) {
      return true;
    }
    return false;
  }

  // Fallback: check Goertzel energy ratio relative to total AC power
  let sumSq = 0;
  for (let i = 0; i < buffer.length; i++) sumSq += buffer[i] * buffer[i];
  if (sumSq < 0.1) return false;

  const powerF0 = goertzelPower(buffer, sampleRate, f0);
  const power2F0 = goertzelPower(buffer, sampleRate, f0 * 2);
  const targetEnergy = (powerF0 + power2F0) / (buffer.length * buffer.length);

  return targetEnergy / (sumSq / buffer.length) > 0.35;
}

/**
 * Shared single-pass pitch detector used by both the Web Worker and synchronous fallback.
 * Runs autocorrelation once, matches against expected target harmonics (with Goertzel fallback),
 * and falls back to open pitch detection when clarity >= 0.8.
 */
export function detectPitchFromBuffer(
  buffer: Float32Array,
  sampleRate: number,
  scratch: PitchScratch,
  expectedMidis: number[]
): number | null {
  const result = autoCorrelateWithScratch(buffer, sampleRate, scratch, 0.7);

  if (result) {
    for (let i = 0; i < expectedMidis.length; i++) {
      const targetMidi = expectedMidis[i];
      const f0 = midiToFrequency(targetMidi);
      const ratio = result.pitch / f0;
      if (Math.abs(ratio - 1.0) < 0.03 || Math.abs(ratio - 2.0) < 0.03) {
        return targetMidi;
      }
    }
  } else if (expectedMidis.length > 0) {
    for (let i = 0; i < expectedMidis.length; i++) {
      if (matchTargetHarmonics(buffer, sampleRate, expectedMidis[i])) {
        return expectedMidis[i];
      }
    }
  }

  if (result && result.clarity >= 0.8) {
    if (result.pitch >= 27.5 && result.pitch <= 4200) {
      return frequencyToMidi(result.pitch).midi;
    }
  }

  return null;
}

/**
 * Polyphonic helper for simultaneous notes/chords via Microphone:
 * returns primary detected pitch plus any additional expectedMidis whose
 * fundamental/2nd-harmonic energy is clearly present via Goertzel.
 */
export function detectMultiPitchFromBuffer(
  buffer: Float32Array,
  sampleRate: number,
  scratch: PitchScratch,
  expectedMidis: number[]
): number[] {
  const primary = detectPitchFromBuffer(buffer, sampleRate, scratch, expectedMidis);
  const found: number[] = primary !== null ? [primary] : [];
  if (expectedMidis.length <= 1) return found;

  let sumSq = 0;
  for (let i = 0; i < buffer.length; i++) sumSq += buffer[i] * buffer[i];
  const avgSq = sumSq / buffer.length;
  if (avgSq < 0.0001) return found;

  for (let i = 0; i < expectedMidis.length; i++) {
    const midi = expectedMidis[i];
    if (found.includes(midi)) continue;
    const f0 = midiToFrequency(midi);
    const p1 = goertzelPower(buffer, sampleRate, f0);
    const p2 = goertzelPower(buffer, sampleRate, f0 * 2);
    const p3 = goertzelPower(buffer, sampleRate, f0 * 3);
    const ratio = (p1 + p2 + 0.5 * p3) / (buffer.length * buffer.length) / avgSq;
    if (ratio > 0.045) {
      found.push(midi);
    }
  }
  return found;
}
