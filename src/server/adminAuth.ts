import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const UNLOCK_TTL_MS = 5 * 60 * 1000;
const SESSION_TTL_MS = 2 * 60 * 60 * 1000;

interface RateEntry {
  count: number;
  resetAt: number;
}

const attempts = new Map<string, RateEntry>();

function getSecret(): string {
  return process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_KEY || "dev-secret-change-me";
}

export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function hashSecret(plain: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(plain, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyHashedSecret(plain: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derivedHex = scryptSync(plain, salt, 64).toString("hex");
  return safeEqual(derivedHex, expectedHex);
}

export function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = attempts.get(ip);
  if (!entry || now > entry.resetAt) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const entry = attempts.get(ip);
  if (!entry || now > entry.resetAt) {
    attempts.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearAttempts(ip: string): void {
  attempts.delete(ip);
}

function signPayload(payload: Record<string, unknown>): string {
  const data = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", getSecret()).update(data).digest("base64url");
  return `${data}.${sig}`;
}

function verifyToken<T extends { exp: number }>(token: string): T | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = createHmac("sha256", getSecret()).update(data).digest("base64url");
  if (!safeEqual(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8")) as T;
    if (typeof parsed.exp !== "number" || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function issueUnlockToken(): string {
  return signPayload({ kind: "unlock", exp: Date.now() + UNLOCK_TTL_MS });
}

export function verifyUnlockToken(token: string): boolean {
  const parsed = verifyToken<{ kind?: string; exp: number }>(token);
  return parsed?.kind === "unlock";
}

export function issueSessionToken(username: string): string {
  return signPayload({ kind: "session", user: username, exp: Date.now() + SESSION_TTL_MS });
}

export function verifySessionToken(token: string): { user: string } | null {
  const parsed = verifyToken<{ kind?: string; user?: string; exp: number }>(token);
  if (parsed?.kind !== "session" || !parsed.user) return null;
  return { user: parsed.user };
}

export function extractSessionToken(req: Request): string {
  const auth = req.headers.get("authorization") ?? "";
  if (auth.startsWith("Bearer ")) return auth.slice(7).trim();
  const cookie = req.headers.get("cookie") ?? "";
  for (const part of cookie.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === "admin_session") return decodeURIComponent(v.join("="));
  }
  return "";
}
