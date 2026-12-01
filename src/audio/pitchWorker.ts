import { createPitchScratch, detectPitchFromBuffer, type PitchScratch } from "./pitch";

export interface PitchWorkerRequest {
  buffer: Float32Array;
  sampleRate: number;
  expectedMidis: number[];
  timestamp: number;
}

export interface PitchWorkerResponse {
  midiNumber: number | null;
  timestamp: number;
}

let scratch: PitchScratch | null = null;

self.onmessage = (e: MessageEvent<PitchWorkerRequest>) => {
  const { buffer, sampleRate, expectedMidis, timestamp } = e.data;

  if (!scratch || scratch.maxLag < Math.floor(buffer.length / 2)) {
    scratch = createPitchScratch(buffer.length);
  }

  const detectedMidi = detectPitchFromBuffer(buffer, sampleRate, scratch, expectedMidis);
  const response: PitchWorkerResponse = { midiNumber: detectedMidi, timestamp };
  self.postMessage(response);
};
