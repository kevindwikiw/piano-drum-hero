# Piano Hero Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a free, high-performance web-based piano learning and rhythm game ("Piano Hero") powered by Bun, Rsbuild, TypeScript, HTML5 Canvas, and Web Audio API with microphone pitch detection and USB MIDI support.

**Architecture:** A client-side web application using HTML5 Canvas for a 60 FPS falling-notes waterfall and interactive piano keyboard. A decoupled `InputProvider` abstraction processes input from both a real-time Web Audio microphone pitch detector (featuring guided harmonic matching inspired by JoyTunes' MusicSense) and Web MIDI API. A game engine drives two distinct modes: Wait Mode (learning) and Rhythm Mode (timing & scoring).

**Tech Stack:** Bun, Rsbuild (`@rsbuild/core`), TypeScript, HTML5 Canvas 2D, Web Audio API, Web MIDI API, `bun:test`.

**Spec:** `docs/superpowers/specs/2026-11-27-piano-hero-design.md`

## Global Constraints

* Runtime & package manager must be Bun (`bun 1.3+`).
* Build tool & dev server must be Rsbuild with Rspack.
* Zero external backend requirements; all audio processing, MIDI parsing, and rendering must execute 100% client-side in the browser.
* Microphone mode uses onset + guided harmonic matching and mutes web audio synth during active play to prevent acoustic feedback.
* Multi-track MIDI files in Mic mode isolate the right-hand melody (Option A: top-note reduction).

## Review Focus

* Ambient microphone silence or background noise: must not trigger false positive note hits when no key is struck.
* Consecutive identical notes (e.g. C4 followed immediately by C4): must detect the new attack/onset rather than treating it as one perpetual note.
* High/Low pitch extremes on 88-key piano: pitch-to-frequency algorithm must accurately map A0 (27.5 Hz) through C8 (4186 Hz).
* Browser tab resize / High-DPI screens: Canvas rendering must scale properly without blur or note misalignment.
* Invalid / corrupt MIDI files dropped into the app: must show a user-friendly error rather than crashing the game loop.

---

### Task 1: Project Scaffolding & Rsbuild Setup

**Files:**
- Create: `package.json`
- Create: `rsbuild.config.ts`
- Create: `tsconfig.json`
- Create: `src/index.html`
- Create: `src/index.ts`
- Test: `tests/setup.test.ts`

**Interfaces:**
- Produces: Base project structure and dev server configuration runnable via `bun run dev` and testable via `bun test`.

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, it, expect } from "bun:test";

describe("Project Scaffolding", () => {
  it("verifies package configuration exists", async () => {
    const pkg = await Bun.file("package.json").json();
    expect(pkg.name).toBe("piano-hero");
    expect(pkg.scripts.dev).toBeDefined();
    expect(pkg.scripts.build).toBeDefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/setup.test.ts`  
Expected: FAIL (missing package.json)

- [ ] **Step 3: Implement project configuration**

Initialize `package.json` with scripts (`dev`, `build`, `test`), install `@rsbuild/core` and TypeScript, create `rsbuild.config.ts`, `tsconfig.json`, `src/index.html`, and `src/index.ts`.

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test tests/setup.test.ts`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add package.json rsbuild.config.ts tsconfig.json src/ tests/
git commit -m "chore: setup rsbuild project with bun and typescript"
```

---

### Task 2: Core Musical Utilities & Pitch Mathematics

**Files:**
- Create: `src/core/notes.ts`
- Test: `tests/notes.test.ts`

**Interfaces:**
- Consumes: Standard musical theory parameters (A4 = 440 Hz, MIDI 69).
- Produces:
  - `midiToFrequency(midi: number): number`
  - `frequencyToMidi(freq: number): { midi: number; noteName: string; centsOff: number }`
  - `midiToNoteName(midi: number): string`
  - `isBlackKey(midi: number): boolean`
  - `getOctave(midi: number): number`

- [ ] **Step 1: Write the failing test**

```typescript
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/notes.test.ts`  
Expected: FAIL (cannot find module `../src/core/notes`)

- [ ] **Step 3: Implement `src/core/notes.ts`**

Implement standard equal-temperament mathematical formulas:
$f = 440 \times 2^{(m - 69)/12}$ and $m = 69 + 12 \times \log_2(f / 440)$, note names array, and black key determination (`[1, 3, 6, 8, 10].includes(midi % 12)`).

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test tests/notes.test.ts`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/core/notes.ts tests/notes.test.ts
git commit -m "feat(core): add musical pitch and frequency mapping utilities"
```

---

### Task 3: Pitch Detection & Guided Harmonic Matching

**Files:**
- Create: `src/audio/pitch.ts`
- Create: `src/audio/detector.ts`
- Test: `tests/pitch.test.ts`

**Interfaces:**
- Consumes: Time-domain Float32Array PCM audio buffer from `AnalyserNode`.
- Produces:
  - `autoCorrelate(buffer: Float32Array, sampleRate: number): { pitch: number; clarity: number } | null`
  - `matchTargetHarmonics(buffer: Float32Array, sampleRate: number, targetMidi: number): boolean`
  - `AudioDetector` class managing onset detection and target note verification.

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, it, expect } from "bun:test";
import { autoCorrelate, matchTargetHarmonics } from "../src/audio/pitch";
import { midiToFrequency } from "../src/core/notes";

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
    expect(result!.pitch).toBeCloseTo(440, 1);
    expect(result!.clarity).toBeGreaterThan(0.9);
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
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/pitch.test.ts`  
Expected: FAIL (module not found)

- [ ] **Step 3: Implement `src/audio/pitch.ts`**

Implement normalized square difference function (NSDF / autocorrelation) with peak parabolic interpolation and clarity thresholding, plus harmonic template energy testing for target MIDI notes.

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test tests/pitch.test.ts`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/audio/pitch.ts tests/pitch.test.ts
git commit -m "feat(audio): implement autocorrelation and guided harmonic pitch matching"
```

---

### Task 4: Pluggable Input Layer (`InputProvider`)

**Files:**
- Create: `src/input/types.ts`
- Create: `src/input/MicrophoneInputProvider.ts`
- Create: `src/input/WebMidiInputProvider.ts`
- Test: `tests/input.test.ts`

**Interfaces:**
- Consumes: Audio detector from Task 3, Web MIDI / Web Audio APIs.
- Produces:
  - `InputProvider` interface: `name`, `isAvailable()`, `start(onNote)`, `stop()`
  - Unified `NoteEvent` callbacks (`noteOn` / `noteOff`, `midiNumber`, `timestamp`).

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, it, expect } from "bun:test";
import type { InputProvider, NoteEvent } from "../src/input/types";

describe("InputProvider Abstraction", () => {
  it("defines consistent NoteEvent contract", () => {
    const event: NoteEvent = {
      note: "C4",
      midiNumber: 60,
      velocity: 100,
      type: "noteOn",
      timestamp: Date.now(),
    };
    expect(event.midiNumber).toBe(60);
    expect(event.type).toBe("noteOn");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/input.test.ts`  
Expected: FAIL

- [ ] **Step 3: Implement `src/input/types.ts`, `MicrophoneInputProvider.ts`, and `WebMidiInputProvider.ts`**

Implement `InputProvider` lifecycle with clean event subscriptions and fallback handling.

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test tests/input.test.ts`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/input/ tests/input.test.ts
git commit -m "feat(input): add pluggable InputProvider for Mic and Web MIDI"
```

---

### Task 5: Song Data Model & Melody Extractor

**Files:**
- Create: `src/song/types.ts`
- Create: `src/song/melodyExtractor.ts`
- Create: `src/song/starterSongs.ts`
- Test: `tests/song.test.ts`

**Interfaces:**
- Consumes: MIDI note streams or parsed track arrays.
- Produces:
  - `Song`, `Track`, `SongNote` data structures (`startTime`, `duration`, `midiNumber`).
  - `extractTopMelody(track: Track): Track` (Option A: isolates the highest monophonic melody line).
  - Pre-packaged starter exercises: *Ode to Joy*, *Twinkle Twinkle*, *C Major Scale*.

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, it, expect } from "bun:test";
import { extractTopMelody } from "../src/song/melodyExtractor";
import { STARTER_SONGS } from "../src/song/starterSongs";

describe("Song Processing & Melody Extraction", () => {
  it("isolates top note when chords overlap in time", () => {
    const polyTrack = {
      name: "Chords Test",
      notes: [
        { midiNumber: 60, startTime: 0, duration: 1 }, // C4
        { midiNumber: 64, startTime: 0, duration: 1 }, // E4
        { midiNumber: 67, startTime: 0, duration: 1 }, // G4 (Top note)
      ],
    };
    const mono = extractTopMelody(polyTrack);
    expect(mono.notes.length).toBe(1);
    expect(mono.notes[0].midiNumber).toBe(67);
  });

  it("contains working starter songs with valid note ranges", () => {
    expect(STARTER_SONGS.length).toBeGreaterThanOrEqual(3);
    const ode = STARTER_SONGS.find(s => s.id === "ode-to-joy");
    expect(ode).toBeDefined();
    expect(ode!.tracks[0].notes.length).toBeGreaterThan(10);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/song.test.ts`  
Expected: FAIL

- [ ] **Step 3: Implement `src/song/melodyExtractor.ts` and `src/song/starterSongs.ts`**

Sort overlapping notes by time and choose highest `midiNumber`, then build starter song definitions.

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test tests/song.test.ts`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/song/ tests/song.test.ts
git commit -m "feat(song): add song data models, melody extractor, and starter songs"
```

---

### Task 6: Canvas 2D Waterfall & Piano Visualizer

**Files:**
- Create: `src/render/PianoRenderer.ts`
- Create: `src/render/WaterfallRenderer.ts`
- Create: `src/render/types.ts`
- Test: `tests/render.test.ts`

**Interfaces:**
- Consumes: Canvas context, active song notes, current playhead time, pressed keys list.
- Produces:
  - `PianoRenderer`: renders 88-key or active-range piano keys with hit highlights.
  - `WaterfallRenderer`: renders falling colored note bars scrolling smoothly towards the hit line.
  - Viewport coordinate mapping (`midiToX`, `timeToY`).

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, it, expect } from "bun:test";
import { calculateKeyPositions } from "../src/render/PianoRenderer";

describe("Piano & Waterfall Geometry", () => {
  it("calculates key positions for active range without overlapping white keys", () => {
    const layout = calculateKeyPositions(60, 72, 800); // C4 to C5 on 800px width
    expect(layout.whiteKeys.length).toBe(8);
    expect(layout.blackKeys.length).toBe(5);
    // Keys span the full width
    const lastKey = layout.whiteKeys[layout.whiteKeys.length - 1];
    expect(lastKey.x + lastKey.width).toBeCloseTo(800, 1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/render.test.ts`  
Expected: FAIL

- [ ] **Step 3: Implement key position calculation and renderers in `src/render/`**

Create coordinate projection for white and black keys, falling note rectangles, hit line glow, and particle feedback.

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test tests/render.test.ts`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/render/ tests/render.test.ts
git commit -m "feat(render): implement high-performance canvas piano and waterfall renderers"
```

---

### Task 7: Game Engine (Wait Mode & Rhythm Mode)

**Files:**
- Create: `src/game/GameEngine.ts`
- Create: `src/game/Scoring.ts`
- Test: `tests/game.test.ts`

**Interfaces:**
- Consumes: `Song`, `InputProvider`, renderers.
- Produces:
  - `GameEngine` class: `start()`, `pause()`, `setMode('wait' | 'rhythm')`, `handleNoteHit(midi)`.
  - Scoring system: Perfect (<50ms), Good (<120ms), Miss (>120ms), Combo streak.

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, it, expect } from "bun:test";
import { GameEngine } from "../src/game/GameEngine";
import { STARTER_SONGS } from "../src/song/starterSongs";

describe("GameEngine Modes & Timing", () => {
  it("in Wait Mode, pauses playhead when target note is unhit", () => {
    const song = STARTER_SONGS[0];
    const engine = new GameEngine(song, { mode: "wait" });
    engine.start();
    engine.update(1.0); // Advance time past first note
    expect(engine.isPausedWaitingForNote()).toBe(true);

    // Strike the required note
    const target = engine.getCurrentTargetNote();
    engine.onNoteInput(target!.midiNumber);
    expect(engine.isPausedWaitingForNote()).toBe(false);
  });

  it("in Rhythm Mode, scores accuracy based on timing delta", () => {
    const song = STARTER_SONGS[0];
    const engine = new GameEngine(song, { mode: "rhythm" });
    engine.start();
    const scoreBefore = engine.getScore();
    engine.onNoteInput(song.tracks[0].notes[0].midiNumber);
    expect(engine.getScore()).toBeGreaterThanOrEqual(scoreBefore);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/game.test.ts`  
Expected: FAIL

- [ ] **Step 3: Implement `src/game/GameEngine.ts` and `src/game/Scoring.ts`**

Implement playhead time advancement, pause-at-hitline logic for Wait Mode, and score/streak tracking for Rhythm Mode.

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test tests/game.test.ts`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/game/ tests/game.test.ts
git commit -m "feat(game): implement GameEngine with Wait Mode and Rhythm Mode"
```

---

### Task 8: Full UI Assembly, MIDI Drag & Drop, and Launch

**Files:**
- Modify: `src/index.html`
- Modify: `src/index.ts`
- Create: `src/ui/controls.ts`
- Create: `src/ui/midiLoader.ts`
- Test: `tests/integration.test.ts`

**Interfaces:**
- Consumes: All previous modules (`InputProvider`, `GameEngine`, `WaterfallRenderer`).
- Produces: Complete playable browser app with HUD, song selector, mic start toggle, MIDI file dropzone, mode switch.

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, it, expect } from "bun:test";
import { parseMidiFile } from "../src/ui/midiLoader";

describe("MIDI File Loader", () => {
  it("rejects empty or corrupt buffers cleanly", async () => {
    const emptyBuf = new Uint8Array([0, 0, 0, 0]);
    expect(() => parseMidiFile(emptyBuf.buffer)).toThrow();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/integration.test.ts`  
Expected: FAIL

- [ ] **Step 3: Implement UI controls, MIDI loader, and bootstrap in `src/index.ts`**

Assemble the Canvas element, header HUD, mode toggle (Wait vs Rhythm), input selector (Mic vs MIDI), song selection dropdown, and drag-and-drop MIDI file importer.

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test tests/integration.test.ts`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/ui/ src/index.ts src/index.html tests/integration.test.ts
git commit -m "feat(ui): assemble complete game UI with song selector and MIDI importer"
```
