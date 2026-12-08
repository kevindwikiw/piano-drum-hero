import { describe, it, expect } from "bun:test";
import { StaffRenderer } from "../src/render/StaffRenderer";
import { detectChordSymbol } from "../src/render/SheetPageLayout";
import type { SongNote } from "../src/song/types";

describe("StaffRenderer", () => {
  it("initializes and calculates staff dimensions", () => {
    const renderer = new StaffRenderer();
    expect(renderer).toBeDefined();
    expect(typeof renderer.render).toBe("function");
  });

  it("keeps 3-note RH and LH chord fingerings strictly inside canvas bounds without clipping", () => {
    const renderer = new StaffRenderer();
    const drawnTexts: { text: string; x: number; y: number }[] = [];

    const mockCtx = {
      save: () => {},
      restore: () => {},
      clearRect: () => {},
      fillRect: () => {},
      beginPath: () => {},
      closePath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      quadraticCurveTo: () => {},
      stroke: () => {},
      fill: () => {},
      rect: () => {},
      clip: () => {},
      arc: () => {},
      ellipse: () => {},
      fillText: (text: string, x: number, y: number) => {
        if (/^[1-5]$/.test(text)) {
          drawnTexts.push({ text, x, y });
        }
      },
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      font: "",
      textAlign: "left",
    } as unknown as CanvasRenderingContext2D;

    const denseChords: SongNote[] = [
      // RH high chord
      { midiNumber: 66, startTime: 0.5, duration: 0.5, hand: "right", finger: 1 },
      { midiNumber: 69, startTime: 0.5, duration: 0.5, hand: "right", finger: 3 },
      { midiNumber: 73, startTime: 0.5, duration: 0.5, hand: "right", finger: 5 },
      // LH low chord (F#2, C#3, F#3)
      { midiNumber: 42, startTime: 0.5, duration: 0.5, hand: "left", finger: 5 },
      { midiNumber: 49, startTime: 0.5, duration: 0.5, hand: "left", finger: 2 },
      { midiNumber: 54, startTime: 0.5, duration: 0.5, hand: "left", finger: 1 },
    ];

    for (const h of [128, 146, 320]) {
      drawnTexts.length = 0;
      renderer.render(mockCtx, denseChords, 0.5, 900, h);
      expect(drawnTexts.length).toBe(6);
      for (const item of drawnTexts) {
        expect(item.y).toBeGreaterThanOrEqual(8);
        expect(item.y).toBeLessThanOrEqual(h - 3);
      }
    }
  });

  it("detects standard triad, minor, and slash chord symbols cleanly", () => {
    expect(detectChordSymbol([48, 60, 64, 67])).toBe("C");       // C3 + C4 E4 G4
    expect(detectChordSymbol([48, 65, 69, 72])).toBe("F/C");     // C3 + F4 A4 C5
    expect(detectChordSymbol([41, 65, 68, 72], true)).toBe("Fm"); // F2 + F4 Ab4 C5
    expect(detectChordSymbol([48, 60])).toBeNull();              // fewer than 3 pitch classes
  });
});
