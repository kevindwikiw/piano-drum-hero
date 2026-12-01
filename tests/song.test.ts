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
    const ode = STARTER_SONGS.find((s) => s.id === "ode-to-joy");
    expect(ode).toBeDefined();
    expect(ode!.tracks[0].notes.length).toBeGreaterThan(10);

    const twinkle = STARTER_SONGS.find((s) => s.id === "twinkle-twinkle");
    expect(twinkle).toBeDefined();
    expect(twinkle!.tracks[0].notes.length).toBeGreaterThan(10);
  });
});
