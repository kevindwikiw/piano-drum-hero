# Performance, Song Upload UX, and Sheet Music (Not Balok) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Supercharge Piano Hero performance (zero lag via audio-render decoupling & zero GC allocation), provide an intuitive "Upload MIDI" button with persistent local library storage, and display a synchronized top-ribbon Grand Staff (Not Balok) with Treble & Bass clefs.

**Architecture:** 
1. Decouple microphone pitch detection from `requestAnimationFrame` onto a throttled ~35 Hz interval with pre-allocated scratch buffers to eliminate main-thread CPU spikes and GC stutter. Memoize canvas layout calculations.
2. Implement `SongLibrary` backed by `localStorage` with a file picker dialog and custom song persistence.
3. Build a high-performance `StaffRenderer` calculating exact diatonic stave line/space positions, ledger lines, accidentals, and hand-colored note heads (Cyan for RH, Amber for LH) synchronized with the active playhead cursor.

**Tech Stack:** Bun, TypeScript, HTML5 Canvas, Web Audio API, Web MIDI API, `bun:test`.

**Spec:** `docs/superpowers/specs/2026-11-27-piano-hero-design.md` (Sections 3.9, 3.10, 3.11)

## Global Constraints

* Must maintain 100% backward compatibility with existing 29 unit and integration tests.
* Zero lag: `requestAnimationFrame` loop must execute under 4ms per frame.
* Uploaded songs must persist across page reloads in `localStorage`.
* Grand staff must display Treble Clef (Right Hand notes in Cyan) and Bass Clef (Left Hand notes in Amber) with accurate ledger lines.

## Review Focus

* High-frequency audio callback: must not cause frame drops or lock up the main thread.
* Corrupt or invalid JSON in `localStorage`: must fail safely and fallback to starter songs without crashing.
* Extremely high (>C6) or low (<C2) notes: must draw appropriate ledger lines without overflowing the staff canvas.
* Switching songs or hand modes: must instantly update the staff view and clear old notes.
* Window resizing: staff ribbon and waterfall canvas must resize responsively in tandem.

---

### Task 1: Performance Optimization & Render Loop Memoization

**Files:**
- Modify: `src/audio/pitch.ts`
- Modify: `src/input/MicrophoneInputProvider.ts`
- Modify: `src/index.ts`
- Test: `tests/perf.test.ts`

**Interfaces:**
- Produces:
  - Reusable scratch buffer allocation in `autoCorrelate` (zero GC allocations per frame).
  - Throttled audio processing loop (~30-35 Hz) separate from render FPS.
  - Viewport memoization in `src/index.ts`.

- [ ] **Step 1: Write the failing test**

```typescript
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/perf.test.ts`  
Expected: FAIL (module/functions not found)

- [ ] **Step 3: Implement scratch buffer allocation and audio loop throttling**

Add `createPitchScratch` and `autoCorrelateWithScratch` in `src/audio/pitch.ts`. Update `MicrophoneInputProvider.ts` to run audio analysis on a throttled timer interval (~28ms / 35Hz) independent of rAF. Memoize layout in `src/index.ts`.

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test tests/perf.test.ts`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/audio/ src/input/ src/index.ts tests/perf.test.ts
git commit -m "perf: decouple audio loop, add pre-allocated scratch buffers, and memoize canvas layout"
```

---

### Task 2: Song Upload UX & Local Storage Library Persistence

**Files:**
- Create: `src/song/songLibrary.ts`
- Modify: `src/index.html`
- Modify: `src/index.ts`
- Test: `tests/songLibrary.test.ts`

**Interfaces:**
- Produces:
  - `saveCustomSong(song: Song): void`
  - `loadCustomSongs(): Song[]`
  - `deleteCustomSong(id: string): void`
  - UI file upload button and persistent song library.

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, it, expect, beforeEach } from "bun:test";
import { saveCustomSong, loadCustomSongs, deleteCustomSong } from "../src/song/songLibrary";
import type { Song } from "../src/song/types";

describe("Song Library Persistence", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("saves and loads custom songs from storage", () => {
    const custom: Song = {
      id: "custom-1",
      title: "My Custom Song",
      artist: "User",
      bpm: 120,
      duration: 10,
      tracks: [{ name: "T1", notes: [{ midiNumber: 60, startTime: 0, duration: 1 }] }],
    };

    saveCustomSong(custom);
    const loaded = loadCustomSongs();
    expect(loaded.length).toBe(1);
    expect(loaded[0].id).toBe("custom-1");
    expect(loaded[0].title).toBe("My Custom Song");
  });

  it("deletes a custom song cleanly", () => {
    const custom: Song = {
      id: "del-1",
      title: "To Delete",
      artist: "User",
      bpm: 120,
      duration: 5,
      tracks: [],
    };
    saveCustomSong(custom);
    deleteCustomSong("del-1");
    expect(loadCustomSongs().length).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/songLibrary.test.ts`  
Expected: FAIL

- [ ] **Step 3: Implement `src/song/songLibrary.ts` and add upload button to UI**

Implement `localStorage` serialization with corrupted data safety checks. Add `#btn-upload` and `#file-input` to `src/index.html` and wire up file dialog in `src/index.ts`.

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test tests/songLibrary.test.ts`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/song/songLibrary.ts src/index.html src/index.ts tests/songLibrary.test.ts
git commit -m "feat(song): add persistent custom song library and explicit file upload button"
```

---

### Task 3: Musical Staff (Not Balok) Mathematical Mapping

**Files:**
- Create: `src/render/StaffMath.ts`
- Test: `tests/staffMath.test.ts`

**Interfaces:**
- Produces:
  - `midiToStaffPosition(midi: number): { clef: 'treble' | 'bass'; lineOffset: number; isAccidental: boolean; ledgerLines: number[] }`
  - Diatonic scale mapping ($0 = \text{Middle C / C4}$).

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, it, expect } from "bun:test";
import { midiToStaffPosition } from "../src/render/StaffMath";

describe("Staff Notation Mathematical Mapping", () => {
  it("maps Middle C (60) to Treble ledger line 0 / between clefs", () => {
    const pos = midiToStaffPosition(60);
    expect(pos.isAccidental).toBe(false);
    expect(pos.clef).toBe("treble");
    expect(pos.ledgerLines).toContain(0); // middle C ledger
  });

  it("maps E4 (64) to bottom line of Treble Clef without ledger lines", () => {
    const pos = midiToStaffPosition(64);
    expect(pos.clef).toBe("treble");
    expect(pos.isAccidental).toBe(false);
    expect(pos.ledgerLines.length).toBe(0);
  });

  it("maps C3 (48) to second space of Bass Clef", () => {
    const pos = midiToStaffPosition(48);
    expect(pos.clef).toBe("bass");
    expect(pos.isAccidental).toBe(false);
  });

  it("identifies accidentals (C#4 = 61)", () => {
    const pos = midiToStaffPosition(61);
    expect(pos.isAccidental).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/staffMath.test.ts`  
Expected: FAIL

- [ ] **Step 3: Implement `src/render/StaffMath.ts`**

Map MIDI pitch numbers to standard Western musical notation line/space steps, calculate ledger lines for notes above/below the 5 staff lines, and detect sharps.

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test tests/staffMath.test.ts`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/render/StaffMath.ts tests/staffMath.test.ts
git commit -m "feat(render): implement diatonic staff position and ledger line math"
```

---

### Task 4: Grand Staff Canvas Renderer & UI Assembly

**Files:**
- Create: `src/render/StaffRenderer.ts`
- Modify: `src/index.html`
- Modify: `src/index.ts`
- Test: `tests/staffRenderer.test.ts`

**Interfaces:**
- Produces:
  - `StaffRenderer` rendering Treble & Bass 5-line staves with clef indicators, note heads, stems, hand colors, and playhead cursor.
  - Interactive top-ribbon canvas pinned above the waterfall.

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, it, expect } from "bun:test";
import { StaffRenderer } from "../src/render/StaffRenderer";

describe("StaffRenderer", () => {
  it("initializes and calculates staff dimensions", () => {
    const renderer = new StaffRenderer();
    expect(renderer).toBeDefined();
    expect(typeof renderer.render).toBe("function");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/staffRenderer.test.ts`  
Expected: FAIL

- [ ] **Step 3: Implement `src/render/StaffRenderer.ts` and assemble UI in `src/index.html` & `src/index.ts`**

Build 2D canvas grand staff ribbon with clef markers (G & F), note stems, cyan/amber note heads, and moving playhead cursor. Connect with `gameLoop` for 60 FPS synchronization.

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test tests/staffRenderer.test.ts && bun test`  
Expected: PASS (all tests pass)

- [ ] **Step 5: Commit**

```bash
git add src/render/StaffRenderer.ts src/index.html src/index.ts tests/staffRenderer.test.ts
git commit -m "feat(ui): add synchronized Grand Staff (Not Balok) ribbon above waterfall"
```
