import { describe, it, expect } from "bun:test";
import { assignHandFingering, assignSongFingering, getUpcomingHandGuide } from "../src/song/fingering";
import { STARTER_SONGS } from "../src/song/starterSongs";
import type { SongNote } from "../src/song/types";

describe("Piano Fingering Solver (Parncutt 1997 DP)", () => {
  it("assigns ascending fingers 1..5 for Right Hand C-D-E-F-G", () => {
    const notes: SongNote[] = [
      { midiNumber: 60, startTime: 0, duration: 0.5, hand: "right" },
      { midiNumber: 62, startTime: 0.5, duration: 0.5, hand: "right" },
      { midiNumber: 64, startTime: 1.0, duration: 0.5, hand: "right" },
      { midiNumber: 65, startTime: 1.5, duration: 0.5, hand: "right" },
      { midiNumber: 67, startTime: 2.0, duration: 0.5, hand: "right" },
    ];
    const result = assignHandFingering(notes, "right");
    expect(result.map((n) => n.finger)).toEqual([1, 2, 3, 4, 5]);
  });

  it("uses classic thumb-under fingering (1-2-3-1-2-3-4-5) for 1-octave C Major scale", () => {
    const scaleMidis = [60, 62, 64, 65, 67, 69, 71, 72]; // C4..C5
    const notes: SongNote[] = scaleMidis.map((m, i) => ({
      midiNumber: m,
      startTime: i * 0.5,
      duration: 0.45,
      hand: "right",
    }));
    const result = assignHandFingering(notes, "right");
    expect(result.map((n) => n.finger)).toEqual([1, 2, 3, 1, 2, 3, 4, 5]);
  });

  it("keeps Ode to Joy opening in natural C-position without putting thumb on D4", () => {
    const odeToJoy = assignSongFingering(STARTER_SONGS[0]);
    const rhNotes = odeToJoy.tracks[0].notes.filter((n) => n.hand === "right");
    // E4, E4, F4, G4, G4, F4, E4, D4, C4 -> 3, 3, 4, 5, 5, 4, 3, 2, 1
    expect(rhNotes.slice(0, 9).map((n) => n.finger)).toEqual([3, 3, 4, 5, 5, 4, 3, 2, 1]);
  });

  it("avoids placing thumb (1) on black keys between white keys", () => {
    const notes: SongNote[] = [
      { midiNumber: 60, startTime: 0, duration: 0.5, hand: "right" }, // C4
      { midiNumber: 61, startTime: 0.5, duration: 0.5, hand: "right" }, // C#4
      { midiNumber: 62, startTime: 1.0, duration: 0.5, hand: "right" }, // D4
    ];
    const result = assignHandFingering(notes, "right");
    expect(result[1].finger).not.toBe(1);
  });

  it("preserves explicit fingerings from MusicXML", () => {
    const notes: SongNote[] = [
      { midiNumber: 60, startTime: 0, duration: 0.5, hand: "right", finger: 2 },
    ];
    const result = assignHandFingering(notes, "right");
    expect(result[0].finger).toBe(2);
  });

  it("assigns valid 1..5 fingerings across all starter songs", () => {
    for (const song of STARTER_SONGS) {
      const fingered = assignSongFingering(song);
      for (const track of fingered.tracks) {
        for (const note of track.notes) {
          expect(note.finger).toBeGreaterThanOrEqual(1);
          expect(note.finger).toBeLessThanOrEqual(5);
          expect(note.anchorMidi).toBeDefined();
        }
      }
    }
  });

  it("handles Left Hand ascending 5-finger position, chords, wide leaps, and empty inputs safely", () => {
    // Empty input
    expect(assignHandFingering([], "left")).toEqual([]);

    // Left Hand C3-D3-E3-F3-G3 -> 5-4-3-2-1
    const lhNotes: SongNote[] = [48, 50, 52, 53, 55].map((m, i) => ({
      midiNumber: m,
      startTime: i * 0.5,
      duration: 0.45,
      hand: "left",
    }));
    expect(assignHandFingering(lhNotes, "left").map((n) => n.finger)).toEqual([5, 4, 3, 2, 1]);

    // Wide 2-octave leap + chord edge case
    const leapNotes: SongNote[] = [
      { midiNumber: 48, startTime: 0, duration: 0.5, hand: "right" },
      { midiNumber: 72, startTime: 0.5, duration: 0.5, hand: "right" },
      { midiNumber: 76, startTime: 0.5, duration: 0.5, hand: "right" },
    ];
    const leapRes = assignHandFingering(leapNotes, "right");
    expect(leapRes.every((n) => n.finger! >= 1 && n.finger! <= 5)).toBe(true);

    // Ode to Joy LH: C3(1) -> G2(4) keeps all 5 fingers evenly on F2..C3 with thumb on C3 (48)
    const ode = assignSongFingering(STARTER_SONGS[0]);
    const odeLhG2 = ode.tracks[1].notes.find((n) => n.midiNumber === 43);
    expect(odeLhG2?.finger).toBe(4);
    expect(odeLhG2?.anchorMidi).toBe(48);

    // Twinkle LH: opens in C-position (C3=5, E3=3, F3=2) then G2(4)->C3(1) sits evenly on F2..C3 (thumb on C3)
    const twinkle = assignSongFingering(STARTER_SONGS[1]);
    expect(twinkle.tracks[1].notes.slice(0, 3).map((n) => n.finger)).toEqual([5, 3, 2]);
    const twinkleLhG2 = twinkle.tracks[1].notes.find((n) => n.midiNumber === 43);
    expect(twinkleLhG2?.finger).toBe(4);
    expect(twinkleLhG2?.anchorMidi).toBe(48);
  });

  it("assigns distinct ergonomic fingers (no duplicates) for simultaneous RH and LH chords", () => {
    // RH C-major triad (C4-E4-G4) -> 1-3-5
    const rhTriad: SongNote[] = [
      { midiNumber: 60, startTime: 0.0, duration: 0.5, hand: "right" },
      { midiNumber: 64, startTime: 0.0, duration: 0.5, hand: "right" },
      { midiNumber: 67, startTime: 0.0, duration: 0.5, hand: "right" },
    ];
    const rhRes = assignHandFingering(rhTriad, "right");
    expect(rhRes.map((n) => n.finger)).toEqual([1, 3, 5]);

    // LH C-major triad (C3-E3-G3) -> 5-3-1
    const lhTriad: SongNote[] = [
      { midiNumber: 48, startTime: 0.0, duration: 0.5, hand: "left" },
      { midiNumber: 52, startTime: 0.0, duration: 0.5, hand: "left" },
      { midiNumber: 55, startTime: 0.0, duration: 0.5, hand: "left" },
    ];
    const lhRes = assignHandFingering(lhTriad, "left");
    expect(lhRes.map((n) => n.finger)).toEqual([5, 3, 1]);

    // Pop chord progression (e.g. A#3-C#4-F#4 -> B3-D#4-F#4) has unique strictly ascending fingers per chord
    const prog: SongNote[] = [
      { midiNumber: 58, startTime: 0.0, duration: 0.5, hand: "right" },
      { midiNumber: 61, startTime: 0.0, duration: 0.5, hand: "right" },
      { midiNumber: 66, startTime: 0.0, duration: 0.5, hand: "right" },
      { midiNumber: 59, startTime: 0.5, duration: 0.5, hand: "right" },
      { midiNumber: 63, startTime: 0.5, duration: 0.5, hand: "right" },
      { midiNumber: 66, startTime: 0.5, duration: 0.5, hand: "right" },
    ];
    const progRes = assignHandFingering(prog, "right");
    const c1 = progRes.slice(0, 3).map((n) => n.finger!);
    const c2 = progRes.slice(3, 6).map((n) => n.finger!);
    expect(new Set(c1).size).toBe(3);
    expect(new Set(c2).size).toBe(3);
    expect(c1[0] < c1[1] && c1[1] < c1[2]).toBe(true);
    expect(c2[0] < c2[1] && c2[1] < c2[2]).toBe(true);
  });

  it("positions initial resting hand guide on each hand's exact opening notes before playback starts", () => {
    const staggered: SongNote[] = [
      // RH starts at 0.5s with a C-major chord
      { midiNumber: 60, startTime: 0.5, duration: 0.5, hand: "right" },
      { midiNumber: 64, startTime: 0.5, duration: 0.5, hand: "right" },
      { midiNumber: 67, startTime: 0.5, duration: 0.5, hand: "right" },
      // LH enters later at 1.2s on G2 -> C3
      { midiNumber: 43, startTime: 1.2, duration: 0.5, hand: "left" },
      { midiNumber: 48, startTime: 1.8, duration: 0.5, hand: "left" },
    ];
    const assigned = [
      ...assignHandFingering(staggered.filter((n) => n.hand === "right"), "right"),
      ...assignHandFingering(staggered.filter((n) => n.hand === "left"), "left"),
    ].sort((a, b) => a.startTime - b.startTime || a.midiNumber - b.midiNumber);

    const rhGuide = getUpcomingHandGuide(assigned, "right", 0);
    expect(rhGuide).not.toBeNull();
    expect(rhGuide!.anchorMidi).toBe(60);
    expect(rhGuide!.fingerToMidi?.get(1)).toBe(60);
    expect(rhGuide!.fingerToMidi?.get(3)).toBe(64);
    expect(rhGuide!.fingerToMidi?.get(5)).toBe(67);

    const lhGuide = getUpcomingHandGuide(assigned, "left", 0);
    expect(lhGuide).not.toBeNull();
    expect(lhGuide!.anchorMidi).toBe(48);
    expect(lhGuide!.fingerToMidi?.get(4)).toBe(43);
  });

  it("resets hand-position shift penalty across musical rests so new phrases start cleanly", () => {
    // Phrase 1 ends on G4 (finger 5), followed by a 0.6s rest, then Phrase 2 ascends A4-B4-C5-D5-E5
    const notes: SongNote[] = [
      { midiNumber: 60, startTime: 0.0, duration: 0.3, hand: "right" }, // C4 (1)
      { midiNumber: 64, startTime: 0.3, duration: 0.3, hand: "right" }, // E4 (3)
      { midiNumber: 67, startTime: 0.6, duration: 0.3, hand: "right" }, // G4 (5) -> ends at 0.9s
      // 0.6s rest before Phrase 2 at 1.5s
      { midiNumber: 69, startTime: 1.5, duration: 0.3, hand: "right" }, // A4
      { midiNumber: 71, startTime: 1.8, duration: 0.3, hand: "right" }, // B4
      { midiNumber: 72, startTime: 2.1, duration: 0.3, hand: "right" }, // C5
      { midiNumber: 74, startTime: 2.4, duration: 0.3, hand: "right" }, // D5
      { midiNumber: 76, startTime: 2.7, duration: 0.3, hand: "right" }, // E5
    ];

    const res = assignHandFingering(notes, "right");
    expect(res.slice(0, 3).map((n) => n.finger)).toEqual([1, 3, 5]);
    expect(res.slice(3).map((n) => n.finger)).toEqual([1, 2, 3, 4, 5]);
  });

  it("supports selectable FingeringStyle presets (standard, anchored, relaxed, off)", () => {
    const twinkle = STARTER_SONGS[1];
    const standard = assignSongFingering(twinkle, "standard");
    const anchored = assignSongFingering(twinkle, "anchored");
    const relaxed = assignSongFingering(twinkle, "relaxed");
    const off = assignSongFingering(twinkle, "off");

    expect(standard.tracks[0].notes[0].finger).toBe(1);
    expect(anchored.tracks[0].notes[0].finger).toBe(1);
    expect(relaxed.tracks[0].notes[0].finger).toBe(1);
    expect(relaxed.tracks[0].notes[relaxed.tracks[0].notes.length - 1].finger).toBe(1);
    expect(off.tracks[0].notes.every((n) => n.finger === undefined)).toBe(true);
    expect(off.tracks[1].notes.every((n) => n.finger === undefined)).toBe(true);

    // Anchored still preserves classic C Major scale thumb-under on both RH & LH
    const cScaleRh: SongNote[] = [60, 62, 64, 65, 67, 69, 71, 72].map((m, i) => ({
      midiNumber: m,
      startTime: i * 0.4,
      duration: 0.35,
      hand: "right",
    }));
    const cScaleLh: SongNote[] = [48, 50, 52, 53, 55, 57, 59, 60].map((m, i) => ({
      midiNumber: m,
      startTime: i * 0.4,
      duration: 0.35,
      hand: "left",
    }));
    expect(assignHandFingering(cScaleRh, "right", "anchored").map((n) => n.finger)).toEqual([
      1, 2, 3, 1, 2, 3, 4, 5,
    ]);
    expect(assignHandFingering(cScaleLh, "left", "anchored").map((n) => n.finger)).toEqual([
      5, 4, 3, 2, 1, 3, 2, 1,
    ]);
  });

  it("pivots to 1-4 on black-key octaves and keeps 1-5 on white-key octaves & broken octave arpeggios", () => {
    const blackOctaveLh: SongNote[] = [
      { midiNumber: 42, startTime: 0, duration: 0.5, hand: "left" }, // F#2
      { midiNumber: 54, startTime: 0, duration: 0.5, hand: "left" }, // F#3
    ];
    const whiteOctaveLh: SongNote[] = [
      { midiNumber: 48, startTime: 0, duration: 0.5, hand: "left" }, // C3
      { midiNumber: 60, startTime: 0, duration: 0.5, hand: "left" }, // C4
    ];
    const brokenOctaveRh: SongNote[] = [
      { midiNumber: 60, startTime: 0, duration: 0.5, hand: "right" }, // C4
      { midiNumber: 72, startTime: 0.5, duration: 0.5, hand: "right" }, // C5
    ];

    expect(assignHandFingering(blackOctaveLh, "left").map((n) => n.finger)).toEqual([4, 1]);
    expect(assignHandFingering(whiteOctaveLh, "left").map((n) => n.finger)).toEqual([5, 1]);
    expect(assignHandFingering(brokenOctaveRh, "right").map((n) => n.finger)).toEqual([1, 5]);
  });
});
