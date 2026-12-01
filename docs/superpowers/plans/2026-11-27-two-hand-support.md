# Two-Hand Practice Support (Right & Left Hand) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement full two-hand (Right Hand & Left Hand) support in Piano Hero with hand filtering (Both, Right, Left), distinct color coding (Cyan for RH, Amber for LH), two-hand starter songs, and automatic MIDI hand splitting.

**Architecture:** Extend the `SongNote` model with a `hand: 'right' | 'left'` property. Add an automatic hand-splitting module for single-track or multi-track MIDI files (using pitch split at Middle C / 60 when appropriate). Update the waterfall and piano renderers to color-code notes by hand. Update `GameEngine` to filter active notes by selected hand mode and implement Option A multi-note evaluation. Add a Hand Selector dropdown in the UI.

**Tech Stack:** Bun, TypeScript, HTML5 Canvas, Web Audio / Web MIDI, `bun:test`.

**Spec:** `docs/superpowers/specs/2026-11-27-piano-hero-design.md` (Section 3.8)

## Global Constraints

* Must maintain 100% backward compatibility with existing tests and single-hand playback.
* Right-hand notes default to Cyan (`#00d2d3`), Left-hand notes default to Amber/Orange (`#ff9f43`).
* In Mic mode with "Both Hands" selected, hitting either hand's note satisfies Wait Mode (Option A).
* Hand filtering ("Both", "Right", "Left") immediately updates the active notes on screen and target note calculations.

## Review Focus

* Note without explicit `hand` attribute: must default gracefully to `'right'`.
* Single-track MIDI files: notes below C4 (60) must be assigned to `'left'` hand and $\ge$ C4 to `'right'` hand.
* Switching hand mode mid-song: must cleanly update the target note and active key highlights without crashing or desyncing the playhead.
* Two notes occurring at the exact same timestamp (one RH, one LH): must both render simultaneously without overlapping color collisions.
* Starter songs: *Ode to Joy*, *Twinkle Twinkle*, and *C Major Scale* must each have real left-hand bass accompaniment tracks.

---

### Task 1: Song Model & Hand Partitioning

**Files:**
- Modify: `src/song/types.ts`
- Create: `src/song/handSplitter.ts`
- Modify: `src/song/starterSongs.ts`
- Test: `tests/handSplitter.test.ts`

**Interfaces:**
- Produces:
  - `SongNote.hand?: 'right' | 'left'`
  - `partitionSongHands(song: Song): Song`
  - `filterSongByHand(song: Song, hand: 'both' | 'right' | 'left'): Song`

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, it, expect } from "bun:test";
import { partitionSongHands, filterSongByHand } from "../src/song/handSplitter";
import type { Song } from "../src/song/types";

describe("Hand Partitioning & Filtering", () => {
  it("splits single-track notes by Middle C (60)", () => {
    const singleTrackSong: Song = {
      id: "test",
      title: "Test",
      artist: "Test",
      bpm: 120,
      duration: 10,
      tracks: [
        {
          name: "All Notes",
          notes: [
            { midiNumber: 48, startTime: 0, duration: 1 }, // C3 -> Left Hand
            { midiNumber: 64, startTime: 0, duration: 1 }, // E4 -> Right Hand
          ],
        },
      ],
    };

    const partitioned = partitionSongHands(singleTrackSong);
    expect(partitioned.tracks[0].notes[0].hand).toBe("left");
    expect(partitioned.tracks[0].notes[1].hand).toBe("right");
  });

  it("filters notes by hand mode", () => {
    const song: Song = {
      id: "test",
      title: "Test",
      artist: "Test",
      bpm: 120,
      duration: 10,
      tracks: [
        {
          name: "Track",
          notes: [
            { midiNumber: 48, startTime: 0, duration: 1, hand: "left" },
            { midiNumber: 64, startTime: 0, duration: 1, hand: "right" },
          ],
        },
      ],
    };

    const rhOnly = filterSongByHand(song, "right");
    expect(rhOnly.tracks[0].notes.length).toBe(1);
    expect(rhOnly.tracks[0].notes[0].midiNumber).toBe(64);

    const lhOnly = filterSongByHand(song, "left");
    expect(lhOnly.tracks[0].notes.length).toBe(1);
    expect(lhOnly.tracks[0].notes[0].midiNumber).toBe(48);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/handSplitter.test.ts`  
Expected: FAIL (module not found)

- [ ] **Step 3: Implement `src/song/handSplitter.ts`, update `src/song/types.ts` and `src/song/starterSongs.ts`**

Implement hand assignment (Track 0=right, Track 1=left if 2 tracks; or pitch split at 60 if 1 track) and filtering. Add bass accompaniment notes to starter songs.

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test tests/handSplitter.test.ts`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/song/ tests/handSplitter.test.ts
git commit -m "feat(song): add hand attribution, partitioning, and two-hand starter songs"
```

---

### Task 2: Two-Hand Visual Color Coding in Renderers

**Files:**
- Modify: `src/render/WaterfallRenderer.ts`
- Modify: `src/render/PianoRenderer.ts`
- Test: `tests/renderHands.test.ts`

**Interfaces:**
- Consumes: `SongNote.hand`, `targetMidis` map.
- Produces:
  - Waterfall bars colored by hand: Right Hand = Cyan (`#00d2d3`), Left Hand = Amber (`#ff9f43`).
  - Target key and active key highlights colored by hand.

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, it, expect } from "bun:test";
import { getNoteColor } from "../src/render/WaterfallRenderer";

describe("Two-Hand Color Palette", () => {
  it("returns cyan palette for right hand and amber palette for left hand", () => {
    expect(getNoteColor("right", false)).toBe("#00d2d3");
    expect(getNoteColor("left", false)).toBe("#ff9f43");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/renderHands.test.ts`  
Expected: FAIL (function not defined)

- [ ] **Step 3: Implement `getNoteColor` and update `WaterfallRenderer.ts` & `PianoRenderer.ts`**

Apply hand-specific colors for note tiles and target key outlines.

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test tests/renderHands.test.ts`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/render/ tests/renderHands.test.ts
git commit -m "feat(render): color-code falling tiles and piano keys by hand"
```

---

### Task 3: GameEngine Two-Hand Note Tracking & Hit Evaluation

**Files:**
- Modify: `src/game/GameEngine.ts`
- Test: `tests/gameHands.test.ts`

**Interfaces:**
- Consumes: Hand mode option (`handMode: 'both' | 'right' | 'left'`).
- Produces:
  - `engine.setHandMode(mode: 'both' | 'right' | 'left'): void`
  - Option A evaluation: in "both" mode, hitting any of the active hand target notes satisfies the step.
  - `getCurrentTargetNotes(): SongNote[]` (can return up to 2 simultaneous notes: 1 RH, 1 LH).

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, it, expect } from "bun:test";
import { GameEngine } from "../src/game/GameEngine";

describe("GameEngine Two-Hand Practice", () => {
  it("evaluates either hand note in Both Hands mode (Option A)", () => {
    const song = {
      id: "two-hand",
      title: "Two Hand Song",
      artist: "Test",
      bpm: 120,
      duration: 10,
      tracks: [
        {
          name: "All",
          notes: [
            { midiNumber: 48, startTime: 0.5, duration: 0.5, hand: "left" as const },
            { midiNumber: 64, startTime: 0.5, duration: 0.5, hand: "right" as const },
          ],
        },
      ],
    };

    const engine = new GameEngine(song, { mode: "wait", handMode: "both" });
    engine.start();
    engine.update(0.6);
    expect(engine.isPausedWaitingForNote()).toBe(true);

    // Hitting left-hand note 48 satisfies the wait step (Option A)
    const hit = engine.onNoteInput(48);
    expect(hit).not.toBeNull();
    expect(engine.isPausedWaitingForNote()).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/gameHands.test.ts`  
Expected: FAIL

- [ ] **Step 3: Implement two-hand evaluation in `src/game/GameEngine.ts`**

Update `GameEngine` constructor options with `handMode`, group simultaneous notes at the playhead, and evaluate hits across active hands.

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test tests/gameHands.test.ts`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/game/ tests/gameHands.test.ts
git commit -m "feat(game): implement two-hand target evaluation and hand filtering"
```

---

### Task 4: UI Hand Selector & App Integration

**Files:**
- Modify: `src/index.html`
- Modify: `src/index.ts`
- Test: `tests/integrationHands.test.ts`

**Interfaces:**
- Produces:
  - Hand selector UI element (`#select-hand`: Both Hands, Right Hand Only, Left Hand Only).
  - Target note HUD display showing both RH and LH notes (e.g. `RH: E4 | LH: C3`).
  - Seamless MIDI drop hand partitioning.

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, it, expect } from "bun:test";
import { partitionSongHands } from "../src/song/handSplitter";
import { parseMidiFile } from "../src/ui/midiLoader";

describe("MIDI Hand Integration", () => {
  it("partitions imported MIDI tracks into hands", () => {
    const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 1, 0xe0];
    const track = [0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, 4, 0, 0xff, 0x2f, 0];
    const song = parseMidiFile(new Uint8Array([...header, ...track]).buffer, "Test.mid");
    const partitioned = partitionSongHands(song);
    expect(partitioned).toBeDefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/integrationHands.test.ts`  
Expected: FAIL

- [ ] **Step 3: Update `src/index.html` and `src/index.ts`**

Add `#select-hand` dropdown, connect to `engine.setHandMode`, update HUD with dual-hand target notes, and partition imported MIDI files.

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test tests/integrationHands.test.ts && bun test`  
Expected: PASS (all tests pass)

- [ ] **Step 5: Commit**

```bash
git add src/index.html src/index.ts tests/integrationHands.test.ts
git commit -m "feat(ui): add hand selector dropdown and two-hand target display"
```
