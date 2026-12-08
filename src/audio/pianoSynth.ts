import { midiToFrequency } from "../core/notes";

export function computePianoHarmonics(midiNumber: number): {
  fundamental: number;
  secondHarmonic: number;
} {
  const f = midiToFrequency(midiNumber);
  return {
    fundamental: f,
    secondHarmonic: f * 2,
  };
}

interface ActiveVoice {
  osc1: OscillatorNode;
  osc2: OscillatorNode;
  gain: GainNode;
}

/**
 * Lightweight zero-asset polyphonic Web Audio acoustic piano synthesizer.
 * Uses a soft master DynamicsCompressor so multi-note chords never clip.
 */
export class PianoSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeVoices = new Map<number, ActiveVoice>();

  private ensureContext(): { ctx: AudioContext; out: AudioNode } | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -8;
      comp.knee.value = 12;
      comp.ratio.value = 3;
      comp.attack.value = 0.003;
      comp.release.value = 0.15;
      const master = this.ctx.createGain();
      master.gain.value = 0.92;
      master.connect(comp).connect(this.ctx.destination);
      this.masterGain = master;
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.masterGain ? { ctx: this.ctx, out: this.masterGain } : null;
  }

  public unlock(): void {
    this.ensureContext();
  }

  private spawnVoice(midiNumber: number, velocity: number): ActiveVoice | null {
    const audio = this.ensureContext();
    if (!audio) return null;

    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const { fundamental, secondHarmonic } = computePianoHarmonics(midiNumber);
    const velGain = Math.max(0.18, Math.min(1, velocity / 110)) * 0.68;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(velGain, now + 0.006); // crisp hammer attack
    env.gain.exponentialRampToValueAtTime(velGain * 0.45, now + 0.22); // natural piano decay
    env.gain.exponentialRampToValueAtTime(0.001, now + 1.8);

    // Warm lowpass filter that mellows slightly after hammer strike
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(Math.min(6200, fundamental * 6.5), now);
    filter.frequency.exponentialRampToValueAtTime(Math.min(2400, fundamental * 2.8), now + 0.45);

    const osc1 = ctx.createOscillator();
    osc1.type = "triangle";
    osc1.frequency.setValueAtTime(fundamental, now);

    const osc2 = ctx.createOscillator();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(secondHarmonic, now);

    const h2Gain = ctx.createGain();
    h2Gain.gain.value = 0.22;

    osc1.connect(filter);
    osc2.connect(h2Gain).connect(filter);
    filter.connect(env).connect(out);

    osc1.start(now);
    osc2.start(now);

    return { osc1, osc2, gain: env };
  }

  public noteOn(midiNumber: number, velocity: number = 96): void {
    this.noteOff(midiNumber);
    const voice = this.spawnVoice(midiNumber, velocity);
    if (voice) {
      this.activeVoices.set(midiNumber, voice);
    }
  }

  public noteOff(midiNumber: number): void {
    const voice = this.activeVoices.get(midiNumber);
    if (!voice || !this.ctx) return;
    this.activeVoices.delete(midiNumber);

    const now = this.ctx.currentTime;
    try {
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(Math.max(0.001, voice.gain.gain.value), now);
      voice.gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.14);
      voice.osc1.stop(now + 0.16);
      voice.osc2.stop(now + 0.16);
    } catch {
      // ignore if already stopped
    }
  }

  private midiOut: MIDIOutput | null = null;
  private midiInitAttempted = false;
  private sampleBuffers = new Map<number, AudioBuffer>();
  private samplesLoading = false;

  private ensureRealSamplesLoaded(): void {
    if (this.samplesLoading || typeof fetch === "undefined") return;
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx } = audio;
    this.samplesLoading = true;

    const anchors: [number, string][] = [
      [36, "C2"],
      [42, "Gb2"],
      [48, "C3"],
      [54, "Gb3"],
      [60, "C4"],
      [66, "Gb4"],
      [72, "C5"],
      [78, "Gb5"],
      [84, "C6"],
    ];
    const baseUrl = "https://gleitz.github.io/midi-js-soundfonts/MusyngKite/acoustic_grand_piano-mp3/";
    for (const [midi, name] of anchors) {
      fetch(`${baseUrl}${name}.mp3`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
        .then((buf) => ctx.decodeAudioData(buf))
        .then((decoded) => {
          this.sampleBuffers.set(midi, decoded);
        })
        .catch(() => {
          // Offline or blocked — oscillator synth fallback remains active
        });
    }
  }

  private playRealSample(midiNumber: number, durationSec: number, velocity: number): boolean {
    if (this.sampleBuffers.size === 0) return false;
    const audio = this.ensureContext();
    if (!audio) return false;
    const { ctx, out } = audio;

    let bestMidi = -1;
    let bestDist = Infinity;
    for (const anchor of this.sampleBuffers.keys()) {
      const d = Math.abs(midiNumber - anchor);
      if (d < bestDist) {
        bestDist = d;
        bestMidi = anchor;
      }
    }
    const buffer = this.sampleBuffers.get(bestMidi);
    if (!buffer) return false;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = Math.pow(2, (midiNumber - bestMidi) / 12);

    const gain = ctx.createGain();
    const peak = Math.max(0.15, Math.min(1.0, (velocity / 127) * 1.15));
    const now = ctx.currentTime;
    const stopAt = now + Math.max(0.08, durationSec) + 0.35;
    gain.gain.setValueAtTime(peak, now);
    gain.gain.setValueAtTime(peak, now + Math.max(0.05, durationSec));
    gain.gain.exponentialRampToValueAtTime(0.0008, stopAt);

    src.connect(gain);
    gain.connect(out);
    src.start(now);
    src.stop(stopAt + 0.02);
    return true;
  }

  private ensureMidiOut(): void {
    if (this.midiInitAttempted || typeof navigator === "undefined" || !navigator.requestMIDIAccess) {
      return;
    }
    this.midiInitAttempted = true;
    navigator.requestMIDIAccess().then((access) => {
      const outputs = Array.from(access.outputs.values());
      // Prefer Roland RP107 if connected, otherwise first available MIDI output
      this.midiOut =
        outputs.find((o) => /roland|rp107/i.test(o.name ?? "")) ?? outputs[0] ?? null;
    }).catch(() => {
      // Ignore if MIDI permission denied or unavailable
    });
  }

  public playNote(midiNumber: number, durationSec: number = 0.4, velocity: number = 92): void {
    this.ensureMidiOut();
    this.ensureRealSamplesLoaded();
    if (this.midiOut) {
      const vel = Math.max(1, Math.min(127, Math.round(velocity)));
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      this.midiOut.send([0x90, midiNumber, vel], now);
      this.midiOut.send([0x80, midiNumber, 0], now + Math.max(40, durationSec * 1000));
      return;
    }
    if (this.playRealSample(midiNumber, durationSec, velocity)) {
      return;
    }
    const voice = this.spawnVoice(midiNumber, velocity);
    if (!voice || !this.ctx) return;

    const now = this.ctx.currentTime;
    const releaseAt = now + Math.max(0.08, Math.min(3.0, durationSec));
    const holdGain = Math.max(0.08, Math.min(0.45, (velocity / 110) * 0.3));
    voice.gain.gain.setValueAtTime(holdGain, releaseAt);
    voice.gain.gain.exponentialRampToValueAtTime(0.0008, releaseAt + 0.18);
    voice.osc1.stop(releaseAt + 0.2);
    voice.osc2.stop(releaseAt + 0.2);
  }

  public playMetronomeClick(accent: boolean): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(accent ? 1180 : 880, now);
    osc.frequency.exponentialRampToValueAtTime(accent ? 720 : 540, now + 0.035);
    gain.gain.setValueAtTime(accent ? 0.16 : 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.045);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public stopAll(): void {
    for (const midi of Array.from(this.activeVoices.keys())) {
      this.noteOff(midi);
    }
  }
}
