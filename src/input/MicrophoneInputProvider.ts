import type { InputProvider, NoteEvent } from "./types";
import { createPitchScratch, detectMultiPitchFromBuffer, type PitchScratch } from "../audio/pitch";
import type { PitchWorkerResponse } from "../audio/pitchWorker";
import { AudioDetector } from "../audio/detector";
import { midiToNoteName } from "../core/notes";

export class MicrophoneInputProvider implements InputProvider {
  public name = "Microphone (Acoustic Listening)";
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private stream: MediaStream | null = null;
  private timerId: ReturnType<typeof setInterval> | null = null;
  private callback: ((event: NoteEvent) => void) | null = null;
  private detector = new AudioDetector(0.012);
  private expectedMidis: number[] = [];
  private lastMidiTime = new Map<number, number>();
  private scratch: PitchScratch | null = null;
  private buffer: Float32Array<ArrayBuffer> | null = null;
  private freqBuf: Uint8Array<ArrayBuffer> | null = null;
  private prevFreqBuf: Uint8Array<ArrayBuffer> | null = null;
  private worker: Worker | null = null;
  private workerBusy = false;

  public async isAvailable(): Promise<boolean> {
    return typeof navigator !== "undefined" && !!navigator.mediaDevices && !!navigator.mediaDevices.getUserMedia;
  }

  public setExpectedNotes(targetMidis: number[]): void {
    this.expectedMidis = targetMidis;
  }

  public async start(onNote: (event: NoteEvent) => void): Promise<void> {
    this.callback = onNote;
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioCtx = new AudioContextClass();
    if (this.audioCtx.state === "suspended") {
      void this.audioCtx.resume().catch(() => {});
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
    } catch {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    }
    if (this.audioCtx.state === "suspended") {
      await this.audioCtx.resume().catch(() => {});
    }

    const source = this.audioCtx.createMediaStreamSource(this.stream);

    // Piano-tuned noise reduction & sensitivity boost (avoids browser voice-only noiseSuppression cutting sustain)
    const highPass = this.audioCtx.createBiquadFilter();
    highPass.type = "highpass";
    highPass.frequency.value = 80;
    highPass.Q.value = 0.7;

    const lowPass = this.audioCtx.createBiquadFilter();
    lowPass.type = "lowpass";
    lowPass.frequency.value = 4200;
    lowPass.Q.value = 0.7;

    const compressor = this.audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -36;
    compressor.knee.value = 24;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.15;

    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 2048;
    source.connect(highPass);
    highPass.connect(lowPass);
    lowPass.connect(compressor);
    compressor.connect(this.analyser);

    // WebKit/iOS Safari requires the graph to reach destination (via 0-gain) or AnalyserNode stays silent
    const silentGain = this.audioCtx.createGain();
    silentGain.gain.value = 0;
    this.analyser.connect(silentGain);
    silentGain.connect(this.audioCtx.destination);

    this.buffer = new Float32Array(this.analyser.fftSize);
    this.freqBuf = new Uint8Array(this.analyser.frequencyBinCount);
    this.prevFreqBuf = new Uint8Array(this.analyser.frequencyBinCount);
    this.scratch = createPitchScratch(this.analyser.fftSize);

    // Offload O(N^2) pitch detection to a Web Worker so main render thread has ZERO audio jitter
    if (typeof Worker !== "undefined") {
      try {
        this.worker = new Worker(new URL("../audio/pitchWorker.ts", import.meta.url), { type: "module" });
        this.worker.onmessage = (e: MessageEvent<PitchWorkerResponse>) => {
          this.workerBusy = false;
          const { midiNumber, midiNumbers, timestamp } = e.data;
          const list = midiNumbers && midiNumbers.length > 0 ? midiNumbers : midiNumber !== null ? [midiNumber] : [];
          for (const m of list) {
            this.emitDetectedNote(m, timestamp);
          }
        };
        this.worker.onerror = () => {
          this.workerBusy = false;
          this.worker?.terminate();
          this.worker = null;
        };
      } catch {
        this.worker = null;
      }
    }

    // Run audio onset check at ~35 Hz (every 28ms)
    this.timerId = setInterval(() => {
      if (!this.analyser || !this.audioCtx || !this.buffer || !this.scratch) return;
      if (this.audioCtx.state === "suspended") {
        void this.audioCtx.resume().catch(() => {});
      }
      this.analyser.getFloatTimeDomainData(this.buffer);

      const isTimeOnset = this.detector.isOnset(this.buffer);

      // Spectral Flux Onset Detection (Dixon 2006): catches new notes even during loud sustain
      let isSpectralOnset = false;
      if (this.freqBuf && this.prevFreqBuf) {
        this.analyser.getByteFrequencyData(this.freqBuf);
        let flux = 0;
        const maxBin = Math.min(256, this.freqBuf.length);
        for (let i = 2; i < maxBin; i++) {
          const diff = this.freqBuf[i] - this.prevFreqBuf[i];
          if (diff > 0) flux += diff;
          this.prevFreqBuf[i] = this.freqBuf[i];
        }
        isSpectralOnset = flux > 140;
      }

      // Chord soft-onset: when waiting for 2+ simultaneous notes, allow Goertzel check while energy is active
      let hasChordEnergy = false;
      if (!isTimeOnset && !isSpectralOnset && this.expectedMidis.length > 1) {
        let sumSq = 0;
        for (let i = 0; i < this.buffer.length; i++) sumSq += this.buffer[i] * this.buffer[i];
        hasChordEnergy = Math.sqrt(sumSq / this.buffer.length) >= 0.012;
      }
      if (!isTimeOnset && !isSpectralOnset && !hasChordEnergy) return;

      const now = Date.now();
      const sampleRate = this.audioCtx.sampleRate;

      // Offload to Web Worker when available
      if (this.worker) {
        if (this.workerBusy) return;
        this.workerBusy = true;
        const copy = new Float32Array(this.buffer);
        this.worker.postMessage(
          { buffer: copy, sampleRate, expectedMidis: this.expectedMidis, timestamp: now },
          [copy.buffer]
        );
        return;
      }

      // Synchronous fallback if Worker is unavailable
      const detectedMidis = detectMultiPitchFromBuffer(this.buffer, sampleRate, this.scratch, this.expectedMidis);
      for (const m of detectedMidis) {
        this.emitDetectedNote(m, now);
      }
    }, 20);
  }

  private emitDetectedNote(struckMidi: number, now: number): void {
    const prevTime = this.lastMidiTime.get(struckMidi) ?? 0;
    if (now - prevTime > 120) {
      this.lastMidiTime.set(struckMidi, now);

      this.callback?.({
        note: midiToNoteName(struckMidi),
        midiNumber: struckMidi,
        velocity: 90,
        type: "noteOn",
        timestamp: now,
      });

      setTimeout(() => {
        if (this.lastMidiTime.get(struckMidi) === now) {
          this.callback?.({
            note: midiToNoteName(struckMidi),
            midiNumber: struckMidi,
            velocity: 0,
            type: "noteOff",
            timestamp: Date.now(),
          });
        }
      }, 250);
    }
  }

  public stop(): void {
    if (this.timerId) clearInterval(this.timerId);
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.workerBusy = false;
    if (this.stream) this.stream.getTracks().forEach((track) => track.stop());
    if (this.audioCtx && this.audioCtx.state !== "closed") this.audioCtx.close();
    this.timerId = null;
    this.stream = null;
    this.audioCtx = null;
    this.analyser = null;
    this.buffer = null;
    this.scratch = null;
    this.callback = null;
    this.detector.reset();
  }
}
