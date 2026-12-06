import { normalizeDrumMidi } from "../drum/drumKit";

/**
 * Lightweight zero-asset Web Audio drum synthesizer so tapping pads or pressing
 * keyboard shortcuts gives immediate, musical acoustic drum feedback.
 */
export class DrumSynth {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    if (!this.noiseBuffer) {
      const len = Math.floor(this.ctx.sampleRate * 0.5);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public trigger(midiNumber: number, velocity: number = 100): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const gainScale = Math.max(0.15, Math.min(1, velocity / 110));
    const piece = normalizeDrumMidi(midiNumber);
    const now = ctx.currentTime;

    if (piece === 36) {
      // Kick: punchy sine pitch drop
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      gain.gain.setValueAtTime(0.95 * gainScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.23);
    } else if (piece === 38) {
      // Snare: crisp bandpass noise + 185Hz body
      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = 1800;
        filter.Q.value = 0.8;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.65 * gainScale, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        src.connect(filter).connect(gain).connect(ctx.destination);
        src.start(now);
        src.stop(now + 0.17);
      }
      const osc = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.08);
      bodyGain.gain.setValueAtTime(0.45 * gainScale, now);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(bodyGain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.11);
    } else if (piece === 42) {
      // Hi-Hat: tight high-pass noise
      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = "highpass";
        filter.frequency.value = 6500;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.42 * gainScale, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
        src.connect(filter).connect(gain).connect(ctx.destination);
        src.start(now);
        src.stop(now + 0.075);
      }
    } else if (piece === 48 || piece === 45) {
      // Tom 1 (higher) & Tom 2 (lower)
      const startFreq = piece === 48 ? 195 : 135;
      const endFreq = piece === 48 ? 105 : 68;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.18);
      gain.gain.setValueAtTime(0.75 * gainScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    } else {
      // Crash (49) & Ride (51): shimmering metallic high-pass noise
      const dur = piece === 49 ? 0.48 : 0.28;
      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = "highpass";
        filter.frequency.value = piece === 49 ? 4200 : 5200;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.45 * gainScale, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        src.connect(filter).connect(gain).connect(ctx.destination);
        src.start(now);
        src.stop(now + dur + 0.02);
      }
    }
  }
}
