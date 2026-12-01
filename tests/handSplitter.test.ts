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
