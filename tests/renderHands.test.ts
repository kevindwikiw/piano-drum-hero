import { describe, it, expect } from "bun:test";
import { getNoteColor } from "../src/render/WaterfallRenderer";
import { DEFAULT_THEME_ID, THEMES } from "../src/render/themes";

describe("Two-Hand Color Palette & Acoustic Themes", () => {
  it("returns cyan palette for right hand and amber palette for left hand when no theme is passed", () => {
    expect(getNoteColor("right", false)).toBe("#00d2d3");
    expect(getNoteColor("left", false)).toBe("#ff9f43");
  });

  it("handles black keys with distinct hand tones", () => {
    expect(getNoteColor("right", true)).toBe("#e056fd");
    expect(getNoteColor("left", true)).toBe("#e17055");
  });

  it("defaults to Concert Hall warm acoustic palette without neon hues", () => {
    expect(DEFAULT_THEME_ID).toBe("concert");
    const concert = THEMES.concert;
    expect(getNoteColor("right", false, concert)).toBe("#5da897");
    expect(getNoteColor("left", false, concert)).toBe("#d98448");
    expect(getNoteColor("right", true, concert)).toBe("#448778");
    expect(getNoteColor("left", true, concert)).toBe("#b8642f");
    expect(concert.feltStripHex).toBe("#8f242b");
  });

  it("provides distinct Manuscript, Studio, and Neon theme definitions", () => {
    expect(THEMES.manuscript.staffBgFull).toBe("#f7f2e7");
    expect(THEMES.studio.stageBgHex).toBe("#1b1d20");
    expect(THEMES.neon.rhWhiteHex).toBe("#00d2d3");
  });
});
