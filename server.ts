import { createClient, type Client } from "@libsql/client";
import { join } from "node:path";
import {
  checkRateLimit,
  clearAttempts,
  extractSessionToken,
  issueSessionToken,
  issueUnlockToken,
  recordFailedAttempt,
  safeEqual,
  verifyHashedSecret,
  verifySessionToken,
  verifyUnlockToken,
} from "./src/server/adminAuth";

const DEFAULT_ADMIN_USER = process.env.ADMIN_USER || "u073158";
const DEFAULT_PIN_HASH =
  process.env.ADMIN_PIN_HASH ||
  "9c8e6e969dfa3cc99121bc771032b19c:b1d9c450a62cd724a4dbc859c1bfc84499cec352e0ac64f897034686188d2e6f6f0deace2d0a7910aede6588cb659fccad9043db945126e95fed04d9a0688475";
const DEFAULT_PASS_HASH =
  process.env.ADMIN_PASSWORD_HASH ||
  "483ad305d5741a9f2b579b2f6be634ad:801b89a60b8e85c6fb69c5f11a8091ab26df969f981622e04e69986da65c8e3529dfd6bfe0dbe3aa1c5788383e7b8c554910d26ddec4236089a9355241bb5b5d";

const PORT = Number(process.env.PORT || 8080);
const DIST_DIR = join(import.meta.dir, "dist");
const MAX_SONG_BYTES = 2 * 1024 * 1024; // 2 MB guard per uploaded score

let db: Client | null = null;
let schemaReady = false;

function getDb(): Client | null {
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) return null;
  if (!db) {
    db = createClient({
      url,
      authToken: process.env.TURSO_AUTH_TOKEN,
    });
  }
  return db;
}

async function ensureSchema(client: Client): Promise<void> {
  if (schemaReady) return;
  await client.execute(`
    CREATE TABLE IF NOT EXISTS songs (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      artist TEXT NOT NULL DEFAULT 'Community Upload',
      bpm INTEGER NOT NULL DEFAULT 120,
      duration REAL NOT NULL DEFAULT 0,
      instrument TEXT NOT NULL DEFAULT 'piano',
      tracks_json TEXT NOT NULL,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    )
  `);
  await client.execute(
    `CREATE INDEX IF NOT EXISTS idx_songs_created_at ON songs(created_at DESC)`
  );
  await client.execute(`
    CREATE TABLE IF NOT EXISTS admin_users (
      username TEXT PRIMARY KEY,
      password_hash TEXT NOT NULL,
      pin_hash TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);
  await client.execute({
    sql: `INSERT OR IGNORE INTO admin_users (username, password_hash, pin_hash, updated_at) VALUES (?, ?, ?, ?)`,
    args: [DEFAULT_ADMIN_USER, DEFAULT_PASS_HASH, DEFAULT_PIN_HASH, Date.now()],
  });
  schemaReady = true;
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);

    // 1. Community Songs API (Turso DB)
    if (url.pathname === "/api/songs") {
      const client = getDb();

      if (req.method === "GET") {
        if (!client) return jsonResponse({ songs: [] });
        try {
          await ensureSchema(client);
          // Return lightweight metadata only; tracks_json is lazy-loaded via GET /api/songs/:id
          const res = await client.execute(
            `SELECT id, title, artist, bpm, duration, instrument
             FROM songs ORDER BY created_at DESC LIMIT 100`
          );
          const songs = res.rows.map((r) => ({
            id: String(r.id),
            title: String(r.title),
            artist: String(r.artist),
            bpm: Number(r.bpm),
            duration: Number(r.duration),
            instrument: r.instrument === "drum" ? "drum" : "piano",
            tracks: [],
          }));
          return jsonResponse({ songs });
        } catch (err) {
          console.error("GET /api/songs error:", err);
          return jsonResponse({ error: "Failed to load songs" }, 500);
        }
      }

      if (req.method === "POST") {
        if (!client) return jsonResponse({ error: "Turso DB not configured" }, 503);
        try {
          const raw = await req.text();
          if (raw.length > MAX_SONG_BYTES) {
            return jsonResponse({ error: "Song payload too large (max 2MB)" }, 413);
          }
          const body = JSON.parse(raw);
          if (!body || typeof body.title !== "string" || !Array.isArray(body.tracks)) {
            return jsonResponse({ error: "Invalid song payload" }, 400);
          }

          await ensureSchema(client);
          const id =
            typeof body.id === "string" && body.id.length > 0
              ? body.id
              : `song-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
          const title = body.title.slice(0, 120);
          const artist = typeof body.artist === "string" ? body.artist.slice(0, 120) : "Community Upload";
          const bpm = Math.max(20, Math.min(320, Number(body.bpm) || 120));
          const duration = Math.max(1, Number(body.duration) || 10);
          const instrument = body.instrument === "drum" ? "drum" : "piano";
          const tracksJson = JSON.stringify(body.tracks);

          await client.execute({
            sql: `INSERT OR REPLACE INTO songs (id, title, artist, bpm, duration, instrument, tracks_json)
                  VALUES (?, ?, ?, ?, ?, ?, ?)`,
            args: [id, title, artist, bpm, duration, instrument, tracksJson],
          });

          return jsonResponse({ ok: true, id }, 201);
        } catch (err) {
          console.error("POST /api/songs error:", err);
          return jsonResponse({ error: "Failed to save song" }, 500);
        }
      }

      return jsonResponse({ error: "Method not allowed" }, 405);
    }

    // 1b. Lazy-load full song tracks by ID
    if (url.pathname.startsWith("/api/songs/") && req.method === "GET") {
      const client = getDb();
      if (!client) return jsonResponse({ error: "Turso DB not configured" }, 503);
      const id = decodeURIComponent(url.pathname.slice("/api/songs/".length));
      try {
        await ensureSchema(client);
        const res = await client.execute({
          sql: `SELECT id, title, artist, bpm, duration, instrument, tracks_json FROM songs WHERE id = ? LIMIT 1`,
          args: [id],
        });
        if (res.rows.length === 0) {
          return jsonResponse({ error: "Song not found" }, 404);
        }
        const r = res.rows[0];
        return jsonResponse({
          song: {
            id: String(r.id),
            title: String(r.title),
            artist: String(r.artist),
            bpm: Number(r.bpm),
            duration: Number(r.duration),
            instrument: r.instrument === "drum" ? "drum" : "piano",
            tracks: JSON.parse(String(r.tracks_json)),
          },
        });
      } catch (err) {
        console.error("GET /api/songs/:id error:", err);
        return jsonResponse({ error: "Failed to load song" }, 500);
      }
    }

    if (url.pathname === "/api/admin/unlock" && req.method === "POST") {
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
      const rl = checkRateLimit(ip);
      if (!rl.allowed) {
        return jsonResponse({ error: `Too many attempts. Retry in ${rl.retryAfterSec}s` }, 429);
      }
      const body = (await req.json().catch(() => ({}))) as { key?: string };
      const key = String(body.key ?? "");
      let pinOk = false;
      const client = getDb();
      if (client) {
        await ensureSchema(client);
        const res = await client.execute("SELECT pin_hash FROM admin_users");
        pinOk = res.rows.some((r) => verifyHashedSecret(key, String(r.pin_hash)));
      } else {
        pinOk = verifyHashedSecret(key, DEFAULT_PIN_HASH);
      }
      if (!pinOk) {
        recordFailedAttempt(ip);
        return jsonResponse({ error: "Invalid unlock key" }, 401);
      }
      clearAttempts(ip);
      return jsonResponse({ ok: true, unlockToken: issueUnlockToken() });
    }

    if (url.pathname === "/api/admin/login" && req.method === "POST") {
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
      const rl = checkRateLimit(ip);
      if (!rl.allowed) {
        return jsonResponse({ error: `Too many attempts. Retry in ${rl.retryAfterSec}s` }, 429);
      }
      const body = (await req.json().catch(() => ({}))) as {
        unlockToken?: string;
        username?: string;
        password?: string;
      };
      if (!verifyUnlockToken(String(body.unlockToken ?? ""))) {
        return jsonResponse({ error: "Unlock key expired or invalid" }, 401);
      }
      const username = String(body.username ?? "").trim();
      const password = String(body.password ?? "");
      let loginOk = false;
      const client = getDb();
      if (client) {
        await ensureSchema(client);
        const res = await client.execute({
          sql: "SELECT password_hash FROM admin_users WHERE username = ? LIMIT 1",
          args: [username],
        });
        if (res.rows.length > 0) {
          loginOk = verifyHashedSecret(password, String(res.rows[0].password_hash));
        }
      } else {
        loginOk = safeEqual(username, DEFAULT_ADMIN_USER) && verifyHashedSecret(password, DEFAULT_PASS_HASH);
      }
      if (!loginOk) {
        recordFailedAttempt(ip);
        return jsonResponse({ error: "Invalid username or password" }, 401);
      }
      clearAttempts(ip);
      const token = issueSessionToken(username);
      return new Response(JSON.stringify({ ok: true, user: username, token }), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Set-Cookie": `admin_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=7200`,
        },
      });
    }

    if (url.pathname === "/api/admin/me" && req.method === "GET") {
      const session = verifySessionToken(extractSessionToken(req));
      if (!session) return jsonResponse({ error: "Unauthorized" }, 401);
      return jsonResponse({ ok: true, user: session.user });
    }

    if (url.pathname === "/api/admin/logout" && req.method === "POST") {
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Set-Cookie": "admin_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
        },
      });
    }

    if (url.pathname.startsWith("/api/songs/") && req.method === "PATCH") {
      const session = verifySessionToken(extractSessionToken(req));
      if (!session) {
        return jsonResponse({ error: "Unauthorized" }, 401);
      }
      const id = decodeURIComponent(url.pathname.slice("/api/songs/".length));
      try {
        const body = (await req.json()) as { title?: string; artist?: string; bpm?: number };
        const title = String(body.title ?? "").trim().slice(0, 120);
        const artist = String(body.artist ?? "").trim().slice(0, 120);
        const bpm = Math.max(20, Math.min(300, Number(body.bpm) || 120));
        if (!title) return jsonResponse({ error: "Title required" }, 400);
        const result = await db.execute({
          sql: "UPDATE songs SET title = ?, artist = ?, bpm = ? WHERE id = ?",
          args: [title, artist || "Community MIDI", bpm, id],
        });
        if (result.rowsAffected === 0) {
          return jsonResponse({ error: "Song not found" }, 404);
        }
        return jsonResponse({ ok: true, id, title, artist, bpm });
      } catch (err) {
        console.error("PATCH /api/songs/:id error:", err);
        return jsonResponse({ error: "Failed to update song" }, 500);
      }
    }

    // 2. Static Assets from dist/
    const relPath = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\/+/, "");
    const file = Bun.file(join(DIST_DIR, relPath));
    if (await file.exists()) {
      const headers = new Headers();
      if (relPath.startsWith("static/")) {
        headers.set("Cache-Control", "public, max-age=31536000, immutable");
      }
      return new Response(file, { headers });
    }

    // SPA fallback
    const indexFile = Bun.file(join(DIST_DIR, "index.html"));
    if (await indexFile.exists()) {
      return new Response(indexFile);
    }
    return new Response("Not Found", { status: 404 });
  },
});

console.log(`Piano & Drum Hero server listening on http://0.0.0.0:${PORT}`);
