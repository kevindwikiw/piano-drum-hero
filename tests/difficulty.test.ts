import { describe, expect, test } from "bun:test";
import {
  arrangeSongForDifficulty,
  computeSongDifficultyRating,
  formatDifficultyStars,
} from "../src/song/difficulty";
import { STARTER_SONGS } from "../src/song/starterSongs";
import { STARTER_DRUM_SONGS } from "../src/drum/starterDrumSongs";

function countNotes(song: { tracks: { notes: unknown[] }[] }): number {
  return song.tracks.reduce((sum, t) => sum + t.notes.length, 0);
}

describe("Guitar Hero Difficulty Arranger", () => {
  test("arranges all starter piano songs across easy/medium/hard/expert", () => {
    for (const song of STARTER_SONGS) {
      const easy = arrangeSongForDifficulty(song, "easy");
      const med = arrangeSongForDifficulty(song, "medium");
      const hard = arrangeSongForDifficulty(song, "hard");
      const exp = arrangeSongForDifficulty(song, "expert");

      expect(easy.difficulty).toBe("easy");
      expect(med.difficulty).toBe("medium");
      expect(hard.difficulty).toBe("hard");
      expect(exp.difficulty).toBe("expert");

      expect(countNotes(easy)).toBeGreaterThan(0);
      expect(countNotes(easy)).toBeLessThanOrEqual(countNotes(med));
      expect(countNotes(med)).toBeLessThanOrEqual(countNotes(hard));
      expect(countNotes(hard)).toBeLessThanOrEqual(countNotes(exp));
    }
  });

  test("arranges all starter drum songs across easy/medium/hard/expert", () => {
    for (const song of STARTER_DRUM_SONGS) {
      const easy = arrangeSongForDifficulty(song, "easy");
      const med = arrangeSongForDifficulty(song, "medium");
      const hard = arrangeSongForDifficulty(song, "hard");
      const exp = arrangeSongForDifficulty(song, "expert");

      expect(countNotes(easy)).toBeGreaterThan(0);
      expect(countNotes(easy)).toBeLessThanOrEqual(countNotes(med));
      expect(countNotes(med)).toBeLessThanOrEqual(countNotes(hard));
      expect(countNotes(hard)).toBeLessThanOrEqual(countNotes(exp));
    }
  });

  test("caches arranged songs in WeakMap for O(1) repeat switching", () => {
    const song = STARTER_SONGS[0];
    const first = arrangeSongForDifficulty(song, "medium");
    const second = arrangeSongForDifficulty(song, "medium");
    expect(first).toBe(second);
  });

  test("computes 1-5 star ratings and formats stars", () => {
    for (const song of [...STARTER_SONGS, ...STARTER_DRUM_SONGS]) {
      const rating = computeSongDifficultyRating(song);
      expect(rating).toBeGreaterThanOrEqual(1);
      expect(rating).toBeLessThanOrEqual(5);
      const stars = formatDifficultyStars(rating);
      expect(stars.length).toBe(5);
    }
  });
});
