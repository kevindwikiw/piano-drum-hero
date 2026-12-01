import { describe, it, expect } from "bun:test";
import {
  DRUM_LANES,
  normalizeDrumMidi,
  getDrumLaneByMidi,
  calculateDrumPadPositions,
  hitTestDrumPad,
  calculateDrumKitLayout,
  hitTestDrumKit,
} from "../src/drum/drumKit";
import { STARTER_DRUM_SONGS } from "../src/drum/starterDrumSongs";
import { parseMidiFile } from "../src/ui/midiLoader";

describe("Drum Kit Mapping & Guitar Hero Lanes", () => {
  it("defines 7 canonical drum lanes including wide Kick bar", () => {
    expect(DRUM_LANES.length).toBe(7);
    const kick = getDrumLaneByMidi(36);
    expect(kick?.id).toBe("kick");
    expect(kick?.isWideBar).toBe(true);
  });

  it("normalizes General MIDI Channel 10 drum variants to canonical lane MIDIs", () => {
    expect(normalizeDrumMidi(35)).toBe(36); // Acoustic Bass Drum -> Kick
    expect(normalizeDrumMidi(36)).toBe(36); // Bass Drum 1 -> Kick
    expect(normalizeDrumMidi(40)).toBe(38); // Electric Snare -> Snare
    expect(normalizeDrumMidi(37)).toBe(38); // Side Stick -> Snare
    expect(normalizeDrumMidi(46)).toBe(42); // Open Hi-Hat -> Hi-Hat
    expect(normalizeDrumMidi(44)).toBe(42); // Pedal Hi-Hat -> Hi-Hat
    expect(normalizeDrumMidi(50)).toBe(48); // High Tom -> Tom 1
    expect(normalizeDrumMidi(41)).toBe(45); // Low Floor Tom -> Tom 2
    expect(normalizeDrumMidi(57)).toBe(49); // Crash 2 -> Crash
    expect(normalizeDrumMidi(59)).toBe(51); // Ride 2 -> Ride
  });

  it("calculates non-overlapping pad positions and hit-tests pads accurately", () => {
    const pads = calculateDrumPadPositions(700, 130);
    expect(pads.length).toBe(7);
    expect(pads[0].x).toBe(0);
    expect(pads[6].x + pads[6].width).toBeCloseTo(700, 1);

    // Clicking center of Snare pad (index 2) returns Snare MIDI 38
    const snarePad = pads[2];
    const hitMidi = hitTestDrumPad(pads, snarePad.x + snarePad.width / 2, snarePad.y + snarePad.height / 2);
    expect(hitMidi).toBe(38);
  });

  it("provides playable starter drum grooves with canonical MIDI numbers", () => {
    expect(STARTER_DRUM_SONGS.length).toBeGreaterThanOrEqual(3);
    for (const song of STARTER_DRUM_SONGS) {
      expect(song.instrument).toBe("drum");
      expect(song.tracks[0].notes.length).toBeGreaterThan(0);
      for (const note of song.tracks[0].notes) {
        expect(getDrumLaneByMidi(note.midiNumber)).toBeDefined();
      }
    }
  });

  it("tags MIDI Channel 10 (0x99) tracks with isDrum = true", () => {
    // Minimal Format 0 MIDI with a single Channel 10 (0x99) Kick note (36)
    const bytes = new Uint8Array([
      0x4d, 0x54, 0x68, 0x64, 0x00, 0x00, 0x00, 0x06, 0x00, 0x00, 0x00, 0x01, 0x01, 0xe0, // MThd
      0x4d, 0x54, 0x72, 0x6b, 0x00, 0x00, 0x00, 0x0d, // MTrk (13 bytes)
      0x00, 0x99, 36, 100, // delta 0, ch 10 noteOn Kick
      0x60, 0x89, 36, 0,   // delta 96, ch 10 noteOff Kick
      0x00, 0xff, 0x2f, 0x00, // End of track
    ]);
    const parsed = parseMidiFile(bytes.buffer, "drum_test.mid");
    expect(parsed.tracks[0].isDrum).toBe(true);
    expect(parsed.tracks[0].notes[0].midiNumber).toBe(36);
  });

  it("positions 7 acoustic drum pieces ergonomically in 2D space and hit-tests circles", () => {
    const pieces = calculateDrumKitLayout(900, 420);
    expect(pieces.length).toBe(7);

    const snare = pieces.find((p) => p.lane.id === "snare")!;
    const kick = pieces.find((p) => p.lane.id === "kick")!;
    const ride = pieces.find((p) => p.lane.id === "ride")!;
    expect(snare.cx).toBeLessThan(kick.cx);
    expect(ride.cx).toBeGreaterThan(kick.cx);
    expect(kick.cy).toBeGreaterThan(pieces.find((p) => p.lane.id === "tom1")!.cy);

    expect(hitTestDrumKit(pieces, snare.cx, snare.cy)).toBe(38);
    expect(hitTestDrumKit(pieces, kick.cx, kick.cy)).toBe(36);
    expect(hitTestDrumKit(pieces, 5, 5)).toBeNull();
  });
});
