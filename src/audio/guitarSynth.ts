import { midiToFrequency } from "../core/notes";

export type GuitarTone = "acoustic" | "clean" | "overdrive" | "chorus";

function makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

/**
 * Plucked guitar synthesizer with pick transient, body resonance, and selectable effects.
 */
export class AcousticGuitarSynth {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private tone: GuitarTone = "acoustic";
  private driveCurve = makeDistortionCurve(28);

  public setTone(tone: GuitarTone): void {
    this.tone = tone;
  }

  public getTone(): GuitarTone {
    return this.tone;
  }

  public unlock(): void {
    this.ensureContext();
  }

  private ensureContext(): { ctx: AudioContext; out: GainNode } | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.72;
      this.out.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.out ? { ctx: this.ctx, out: this.out } : null;
  }

  public playNote(
    midiNumber: number,
    durationSec: number = 0.5,
    velocity: number = 96,
    delaySec: number = 0
  ): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;

    const now = ctx.currentTime + Math.max(0, delaySec);
    const freq = midiToFrequency(midiNumber);
    const amp = Math.max(0.05, Math.min(0.55, (velocity / 127) * 0.42));
    const decay = Math.max(0.32, durationSec + 0.45);

    const osc1 = ctx.createOscillator();
    osc1.type = this.tone === "overdrive" ? "sawtooth" : "triangle";
    osc1.frequency.setValueAtTime(freq, now);

    const osc2 = ctx.createOscillator();
    osc2.type = "sawtooth";
    osc2.frequency.setValueAtTime(freq, now);
    if (this.tone === "chorus") {
      osc2.detune.setValueAtTime(8, now);
    } else if (this.tone === "acoustic") {
      osc2.detune.setValueAtTime(2, now);
    }

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = this.tone === "acoustic" ? 0.35 : this.tone === "clean" ? 0.45 : 0.65;

    // Pick / pluck transient (14ms filtered noise burst)
    const bufLen = Math.max(1, Math.floor(ctx.sampleRate * 0.014));
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const ch = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      ch[i] = (Math.random() * 2 - 1) * (1 - i / bufLen);
    }
    const pluck = ctx.createBufferSource();
    pluck.buffer = noiseBuf;
    const pluckGain = ctx.createGain();
    pluckGain.gain.setValueAtTime(amp * 0.55, now);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    const startCutoff =
      this.tone === "clean" ? Math.min(6500, freq * 8) :
      this.tone === "overdrive" ? 3200 :
      Math.min(4600, freq * 5.5);
    const endCutoff = this.tone === "clean" ? Math.max(420, freq * 2.2) : Math.max(200, freq * 1.3);
    filter.frequency.setValueAtTime(startCutoff, now);
    filter.frequency.exponentialRampToValueAtTime(endCutoff, now + decay * 0.65);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(amp, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + decay);

    osc1.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    pluck.connect(pluckGain);
    pluckGain.connect(filter);

    if (this.tone === "overdrive") {
      const shaper = ctx.createWaveShaper();
      shaper.curve = this.driveCurve;
      shaper.oversample = "2x";
      filter.connect(shaper);
      shaper.connect(gain);
    } else {
      filter.connect(gain);
    }
    gain.connect(out);

    osc1.start(now);
    osc2.start(now);
    pluck.start(now);
    osc1.stop(now + decay + 0.02);
    osc2.stop(now + decay + 0.02);
  }
}
