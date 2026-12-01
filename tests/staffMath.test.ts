import { describe, it, expect } from "bun:test";
import { midiToStaffPosition } from "../src/render/StaffMath";

describe("Staff Notation Mathematical Mapping", () => {
  it("maps Middle C (60) to Treble ledger line 0 / between clefs", () => {
    const pos = midiToStaffPosition(60);
    expect(pos.isAccidental).toBe(false);
    expect(pos.clef).toBe("treble");
    expect(pos.ledgerLines).toContain(0); // middle C ledger line
  });

  it("maps E4 (64) to bottom line of Treble Clef without ledger lines", () => {
    const pos = midiToStaffPosition(64);
    expect(pos.clef).toBe("treble");
    expect(pos.isAccidental).toBe(false);
    expect(pos.ledgerLines.length).toBe(0);
    expect(pos.step).toBe(2); // E4 is diatonic step 2 from C4
  });

  it("maps C3 (48) to second space of Bass Clef", () => {
    const pos = midiToStaffPosition(48);
    expect(pos.clef).toBe("bass");
    expect(pos.isAccidental).toBe(false);
  });

  it("identifies accidentals (C#4 = 61)", () => {
    const pos = midiToStaffPosition(61);
    expect(pos.isAccidental).toBe(true);
    expect(pos.naturalMidi).toBe(60);
  });
});
