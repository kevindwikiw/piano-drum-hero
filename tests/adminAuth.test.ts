import { describe, expect, it } from "bun:test";
import {
  checkRateLimit,
  clearAttempts,
  extractSessionToken,
  issueSessionToken,
  issueUnlockToken,
  recordFailedAttempt,
  safeEqual,
  verifySessionToken,
  verifyUnlockToken,
} from "../src/server/adminAuth";

describe("adminAuth", () => {
  it("safeEqual compares strings in constant time", () => {
    expect(safeEqual("secret123", "secret123")).toBe(true);
    expect(safeEqual("secret123", "secret124")).toBe(false);
    expect(safeEqual("short", "longer")).toBe(false);
  });

  it("issues and verifies unlock tokens", () => {
    const token = issueUnlockToken();
    expect(verifyUnlockToken(token)).toBe(true);
    expect(verifyUnlockToken(`${token}tampered`)).toBe(false);
    expect(verifySessionToken(token)).toBeNull();
  });

  it("issues and verifies session tokens", () => {
    const token = issueSessionToken("kevin");
    expect(verifySessionToken(token)).toEqual({ user: "kevin" });
    expect(verifyUnlockToken(token)).toBe(false);
    expect(verifySessionToken("invalid.token")).toBeNull();
  });

  it("extracts session token from Bearer header or cookie", () => {
    const req1 = new Request("http://localhost/api/admin/me", {
      headers: { Authorization: "Bearer abc.def" },
    });
    expect(extractSessionToken(req1)).toBe("abc.def");

    const req2 = new Request("http://localhost/api/admin/me", {
      headers: { Cookie: "foo=bar; admin_session=xyz.123" },
    });
    expect(extractSessionToken(req2)).toBe("xyz.123");
  });

  it("rate limits after 5 failed attempts and clears on success", () => {
    const ip = "10.0.0.99";
    clearAttempts(ip);
    for (let i = 0; i < 5; i++) {
      expect(checkRateLimit(ip).allowed).toBe(true);
      recordFailedAttempt(ip);
    }
    const blocked = checkRateLimit(ip);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);

    clearAttempts(ip);
    expect(checkRateLimit(ip).allowed).toBe(true);
  });
});
