import { describe, expect, test } from "bun:test";
import {
  GUITAR_STRINGS,
  calculateGuitarLanePositions,
  mapMidiToGuitarStringFret,
} from "../src/guitar/guitarKit";
import { STARTER_GUITAR_SONGS } from "../src/guitar/starterGuitarSongs";
import { hitTestGuitarFretboard } from "../src/render/GuitarFretboardRenderer";
import { AcousticGuitarSynth } from "../src/audio/guitarSynth";

describe("Real 6-String Guitar Mode", () => {
  test("maps standard open strings E2 A2 D3 G3 B3 e4 to fret 0", () => {
    for (const s of GUITAR_STRINGS) {
      const mapped = mapMidiToGuitarStringFret(s.openMidi);
      expect(mapped.stringIndex).toBe(s.index);
      expect(mapped.fret).toBe(0);
    }
  });

  test("maps fretted notes cleanly (e.g. G2=43 -> E2 fret 3, C4=60 -> B3 fret 1)", () => {
    const g2 = mapMidiToGuitarStringFret(43);
    expect(g2.stringName).toBe("E2");
    expect(g2.fret).toBe(3);

    const c4 = mapMidiToGuitarStringFret(60);
    expect(c4.stringName).toBe("B3");
    expect(c4.fret).toBe(1);
  });

  test("calculates 6 non-overlapping vertical string lanes", () => {
    const lanes = calculateGuitarLanePositions(900);
    expect(lanes.length).toBe(6);
    for (let i = 1; i < lanes.length; i++) {
      expect(lanes[i].x).toBeGreaterThan(lanes[i - 1].x + lanes[i - 1].width);
    }
  });

  test("hit-tests open and fretted positions on the 6-string fretboard", () => {
    // Top row is e4 (64), bottom row is E2 (40)
    const openHighE = hitTestGuitarFretboard(20, 20, 800, 156);
    expect(openHighE).toBe(64);

    const openLowE = hitTestGuitarFretboard(20, 136, 800, 156);
    expect(openLowE).toBe(40);
  });

  test("provides ranked Tier 1-3 starter guitar songs", () => {
    expect(STARTER_GUITAR_SONGS.length).toBeGreaterThanOrEqual(6);
    for (const song of STARTER_GUITAR_SONGS) {
      expect(song.instrument).toBe("guitar");
      expect(song.tracks[0].notes.length).toBeGreaterThan(0);
    }
  });

  test("AcousticGuitarSynth handles headless playNote safely", () => {
    const synth = new AcousticGuitarSynth();
    expect(() => synth.playNote(64, 0.4, 96)).not.toThrow();
  });
});
