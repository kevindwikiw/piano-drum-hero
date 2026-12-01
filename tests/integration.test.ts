import { describe, it, expect } from "bun:test";
import { parseMidiFile } from "../src/ui/midiLoader";

describe("MIDI File Loader", () => {
  it("rejects empty or corrupt buffers cleanly", () => {
    const emptyBuf = new Uint8Array([0, 0, 0, 0]).buffer;
    expect(() => parseMidiFile(emptyBuf)).toThrow("Invalid MIDI header");
  });

  it("parses valid minimal MIDI chunk", () => {
    // Minimal standard MIDI header: 'MThd' (4 bytes), length 6, format 0, 1 track, 480 division
    const header = [
      0x4d, 0x54, 0x68, 0x64, // 'MThd'
      0x00, 0x00, 0x00, 0x06, // length 6
      0x00, 0x00,             // format 0
      0x00, 0x01,             // 1 track
      0x01, 0xe0,             // 480 ticks/beat
    ];

    // Minimal track: 'MTrk', length 4, end of track meta event (delta 0, 0xFF, 0x2F, 0x00)
    const track = [
      0x4d, 0x54, 0x72, 0x6b, // 'MTrk'
      0x00, 0x00, 0x00, 0x04, // length 4
      0x00, 0xff, 0x2f, 0x00, // end of track
    ];

    const midiBuffer = new Uint8Array([...header, ...track]).buffer;
    const song = parseMidiFile(midiBuffer, "TestSong.mid");

    expect(song.title).toBe("TestSong");
    expect(song.tracks.length).toBe(1);
  });

  it("correctly parses Format 1 MIDI with conductor Track 0 and notes in Track 1", () => {
    // Format 1 header: 2 tracks
    const header = [
      0x4d, 0x54, 0x68, 0x64, // 'MThd'
      0x00, 0x00, 0x00, 0x06, // length 6
      0x00, 0x01,             // format 1
      0x00, 0x02,             // 2 tracks
      0x01, 0xe0,             // 480 ticks/beat
    ];

    // Track 0 (conductor): set tempo 500,000 µs (120 BPM) then end of track
    const track0 = [
      0x4d, 0x54, 0x72, 0x6b,
      0x00, 0x00, 0x00, 0x0b, // length 11
      0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20, // delta 0, Set Tempo 500000
      0x00, 0xff, 0x2f, 0x00,                   // delta 0, End of Track
    ];

    // Track 1: Note On (C4=60, vel=100) at delta 0, Note Off (C4=60, vel=0) at delta 480, End of Track
    const track1 = [
      0x4d, 0x54, 0x72, 0x6b,
      0x00, 0x00, 0x00, 0x0f, // length 15
      0x00, 0x90, 0x3c, 0x64, // delta 0, Note On C4
      0x83, 0x60, 0x80, 0x3c, 0x00, // delta 480 (0x83 0x60 in VLQ), Note Off C4
      0x00, 0xff, 0x2f, 0x00, // End of Track
    ];

    const buf = new Uint8Array([...header, ...track0, ...track1]).buffer;
    const song = parseMidiFile(buf, "MultiTrack.mid");

    expect(song.tracks.length).toBeGreaterThan(0);
    expect(song.tracks[0].notes.length).toBe(1);
    expect(song.tracks[0].notes[0].midiNumber).toBe(60);
    expect(song.tracks[0].notes[0].startTime).toBeCloseTo(0, 2);
    expect(song.tracks[0].notes[0].duration).toBeCloseTo(0.5, 2); // 480 ticks at 120BPM = 0.5s
  });
});
