import { describe, it, expect } from "bun:test";
import { GameEngine } from "../src/game/GameEngine";
import { STARTER_SONGS } from "../src/song/starterSongs";

describe("GameEngine Modes & Timing", () => {
  it("in Wait Mode, pauses playhead when target note is unhit", () => {
    const song = STARTER_SONGS[0];
    const engine = new GameEngine(song, { mode: "wait" });
    engine.start();

    // Advance time past first note (first note is at 0.5s)
    engine.update(0.6);
    expect(engine.isPausedWaitingForNote()).toBe(true);

    // Strike the required note (first chord of Ode to Joy has C3 = 48 and E4 = 64)
    const targets = engine.getCurrentTargetNotes();
    expect(targets.length).toBeGreaterThan(0);
    const targetMidis = targets.map((t) => t.midiNumber);
    expect(targetMidis).toContain(64);

    engine.onNoteInput(64);
    expect(engine.isPausedWaitingForNote()).toBe(false);
  });

  it("in Rhythm Mode, scores accuracy based on timing delta", () => {
    const song = STARTER_SONGS[0];
    const engine = new GameEngine(song, { mode: "rhythm" });
    engine.start();

    // Align with first note at 0.5s
    engine.update(0.5);
    const scoreBefore = engine.getScore();
    const hitResult = engine.onNoteInput(64); // E4

    expect(hitResult).toBeDefined();
    expect(["perfect", "good"]).toContain(hitResult!.rating);
    expect(engine.getScore()).toBeGreaterThan(scoreBefore);
    expect(engine.getCombo()).toBe(1);
  });

  it("seeks cleanly forward and backward to any timestamp for targeted practice", () => {
    const song = STARTER_SONGS[0];
    const engine = new GameEngine(song, { mode: "wait" });
    engine.start();

    // Pause in wait mode on first note, then seek forward to 3.0s
    engine.update(0.6);
    expect(engine.isPausedWaitingForNote()).toBe(true);

    engine.seekTo(3.0);
    expect(engine.getCurrentTime()).toBe(3.0);
    expect(engine.isPausedWaitingForNote()).toBe(false);
    const midTargets = engine.getCurrentTargetNotes();
    expect(midTargets.length).toBeGreaterThan(0);
    expect(midTargets[0].startTime).toBeGreaterThanOrEqual(2.95);

    // Seek back to start (0.0s)
    engine.seekTo(0);
    expect(engine.getCurrentTime()).toBe(0);
    const startTargets = engine.getCurrentTargetNotes();
    expect(startTargets[0].startTime).toBe(0.5);
  });

  it("supports variable playbackRate and A-B section looping", () => {
    const song = STARTER_SONGS[0];
    const engine = new GameEngine(song, { mode: "rhythm" });
    engine.setPlaybackRate(0.5);
    engine.setAbLoop({ start: 1.0, end: 2.0 });
    engine.seekTo(1.0);
    engine.start();

    engine.update(1.0); // scaledDt = 0.5s -> 1.5s
    expect(engine.getCurrentTime()).toBeCloseTo(1.5, 4);

    engine.update(1.2); // scaledDt = 0.6s -> 2.1s >= 2.0s -> wraps back to 1.0s
    expect(engine.getCurrentTime()).toBeCloseTo(1.0, 4);
  });
});
