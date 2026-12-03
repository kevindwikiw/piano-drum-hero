import { midiToFrequency } from "../core/notes";

/**
 * Lightweight plucked acoustic guitar synthesizer for Listen/Demo & Fretboard tap.
 */
export class AcousticGuitarSynth {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;

  private ensureContext(): { ctx: AudioContext; out: GainNode } | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.7;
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
    const decay = Math.max(0.25, durationSec + 0.35);

    // Plucked string: triangle body + filtered sawtooth overtone
    const osc1 = ctx.createOscillator();
    osc1.type = "triangle";
    osc1.frequency.setValueAtTime(freq, now);

    const osc2 = ctx.createOscillator();
    osc2.type = "sawtooth";
    osc2.frequency.setValueAtTime(freq, now);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(Math.min(5000, freq * 6), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(220, freq * 1.4), now + decay * 0.65);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(amp, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + decay);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(out);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + decay + 0.02);
    osc2.stop(now + decay + 0.02);
  }
}
