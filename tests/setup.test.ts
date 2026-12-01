import { describe, it, expect } from "bun:test";

describe("Project Scaffolding", () => {
  it("verifies package configuration exists", async () => {
    const pkg = await Bun.file("package.json").json();
    expect(pkg.name).toBe("piano-hero");
    expect(pkg.scripts.dev).toBeDefined();
    expect(pkg.scripts.build).toBeDefined();
  });
});
