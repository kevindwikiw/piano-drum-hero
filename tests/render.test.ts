import { describe, it, expect } from "bun:test";
import { calculateKeyPositions, computeTargetFingerXs } from "../src/render/PianoRenderer";
import { WaterfallRenderer } from "../src/render/WaterfallRenderer";
import type { SongNote } from "../src/song/types";

describe("Piano & Waterfall Geometry", () => {
  it("calculates key positions for active range without overlapping white keys", () => {
    const layout = calculateKeyPositions(60, 72, 800); // C4 to C5 on 800px width
    expect(layout.whiteKeys.length).toBe(8); // C4, D4, E4, F4, G4, A4, B4, C5
    expect(layout.blackKeys.length).toBe(5); // C#4, D#4, F#4, G#4, A#4

    // White keys span the full width
    const lastKey = layout.whiteKeys[layout.whiteKeys.length - 1];
    expect(lastKey.x + lastKey.width).toBeCloseTo(800, 1);
  });

  it("maps midi pitch to horizontal position cleanly", () => {
    const layout = calculateKeyPositions(60, 72, 800);
    const c4Pos = layout.keyMap.get(60);
    const g4Pos = layout.keyMap.get(67);
    expect(c4Pos).toBeDefined();
    expect(g4Pos).toBeDefined();
    expect(g4Pos!.x).toBeGreaterThan(c4Pos!.x);
  });

  it("keeps long sustain notes visible in waterfall after startTime passes", () => {
    const layout = calculateKeyPositions(60, 72, 800);
    const renderer = new WaterfallRenderer();
    const notes: SongNote[] = [
      { midiNumber: 60, startTime: 1.0, duration: 2.0, hand: "right" },
    ];

    const fillRectCalls: number[][] = [];
    const mockCtx = {
      save: () => {},
      restore: () => {},
      createLinearGradient: () => ({ addColorStop: () => {} }),
      fillRect: (x: number, y: number, w: number, h: number) => {
        fillRectCalls.push([x, y, w, h]);
      },
      strokeRect: () => {},
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      stroke: () => {},
      fillText: () => {},
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      font: "",
      textAlign: "left",
    } as unknown as CanvasRenderingContext2D;

    // 0.6s after startTime (still 1.4s of sustain tail remaining above hitLineY)
    renderer.render(mockCtx, notes, 1.6, layout, { pixelsPerSecond: 180, hitLineY: 400 });

    // Expect hit line grad + tile body + glossy highlight (> 1 fillRect call)
    expect(fillRectCalls.length).toBeGreaterThan(1);
  });

  it("keeps idle fingers centered on white keys when active finger plays a black key", () => {
    // D5 (74) to A5 (81): D5=1, E5=2, F#5=3 (black key), G5=4, A5=5
    const layout = calculateKeyPositions(74, 81, 500);
    const d5 = layout.keyMap.get(74)!;
    const fSharp5 = layout.keyMap.get(78)!;
    const g5 = layout.keyMap.get(79)!;

    const xs = computeTargetFingerXs(
      layout,
      "right",
      78,
      3,
      74,
      new Map([[3, 78]])
    )!;

    expect(xs).not.toBeNull();
    // Finger 3 sits dead-center on F#5 black key
    expect(xs[3]).toBeCloseTo(fSharp5.x + fSharp5.width / 2, 1);
    // Finger 4 sits dead-center on G5 white key (NOT shifted right by half a key!)
    expect(xs[4]).toBeCloseTo(g5.x + g5.width / 2, 1);
    // Finger 1 sits dead-center on D5 white key
    expect(xs[1]).toBeCloseTo(d5.x + d5.width / 2, 1);
  });

  it("keeps anchored idle fingers stable on white keys during 1-2 note reaches", () => {
    // A3 (57) to B4 (71)
    const layout = calculateKeyPositions(57, 71, 600);
    const a3 = layout.keyMap.get(57)!;
    const c4 = layout.keyMap.get(60)!;
    const d4 = layout.keyMap.get(62)!;
    const e4 = layout.keyMap.get(64)!;
    const f4 = layout.keyMap.get(65)!;
    const g4 = layout.keyMap.get(67)!;
    const b4 = layout.keyMap.get(71)!;

    // 1) Pinky (5) reaches 2 notes right to B4 while thumb stays anchored on C4
    const pinkyReach = computeTargetFingerXs(layout, "right", 71, 5, 60, new Map([[5, 71]]))!;
    expect(pinkyReach[1]).toBeCloseTo(c4.x + c4.width / 2, 1);
    expect(pinkyReach[3]).toBeCloseTo(e4.x + e4.width / 2, 1); // middle stays anchored
    expect(pinkyReach[5]).toBeCloseTo(b4.x + b4.width / 2, 1);

    // 2) Thumb (1) reaches 2 notes left to A3 while fingers 2..5 stay cleanly on D4..G4
    const thumbReach = computeTargetFingerXs(layout, "right", 57, 1, 60, new Map([[1, 57]]))!;
    expect(thumbReach[1]).toBeCloseTo(a3.x + a3.width / 2, 1);
    expect(thumbReach[2]).toBeCloseTo(d4.x + d4.width / 2, 1);
    expect(thumbReach[4]).toBeCloseTo(f4.x + f4.width / 2, 1);
    expect(thumbReach[5]).toBeCloseTo(g4.x + g4.width / 2, 1);
  });
});
