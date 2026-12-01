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
    expect(partitioned.tracks.length).toBe(1);
  });
});
