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

    const targets = engine.getCurrentTargetNotes();
    expect(targets.length).toBe(2);

    // Hitting left-hand note 48 satisfies the wait step (Option A)
    const hit = engine.onNoteInput(48);
    expect(hit).not.toBeNull();
    expect(engine.isPausedWaitingForNote()).toBe(false);
  });

  it("filters notes when practicing single hand mode", () => {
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

    const engine = new GameEngine(song, { mode: "wait", handMode: "right" });
    const notes = engine.getNotes();
    expect(notes.length).toBe(1);
    expect(notes[0].midiNumber).toBe(64);
  });
});
