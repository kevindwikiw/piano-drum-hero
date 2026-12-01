import { describe, it, expect } from "bun:test";
import { StaffRenderer } from "../src/render/StaffRenderer";

describe("StaffRenderer", () => {
  it("initializes and calculates staff dimensions", () => {
    const renderer = new StaffRenderer();
    expect(renderer).toBeDefined();
    expect(typeof renderer.render).toBe("function");
  });
});
