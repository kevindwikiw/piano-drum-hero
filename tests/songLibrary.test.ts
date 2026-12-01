import { describe, it, expect, beforeEach } from "bun:test";
import { saveCustomSong, loadCustomSongs, deleteCustomSong } from "../src/song/songLibrary";
import type { Song } from "../src/song/types";

// Polyfill localStorage in test environment if needed
if (typeof globalThis.localStorage === "undefined") {
  const store = new Map<string, string>();
  globalThis.localStorage = {
    getItem: (k: string) => store.get(k) || null,
    setItem: (k: string, v: string) => store.set(k, String(v)),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
  } as unknown as Storage;
}

describe("Song Library Persistence", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("saves and loads custom songs from storage", () => {
    const custom: Song = {
      id: "custom-1",
      title: "My Custom Song",
      artist: "User",
      bpm: 120,
      duration: 10,
      tracks: [{ name: "T1", notes: [{ midiNumber: 60, startTime: 0, duration: 1 }] }],
    };

    saveCustomSong(custom);
    const loaded = loadCustomSongs();
    expect(loaded.length).toBe(1);
    expect(loaded[0].id).toBe("custom-1");
    expect(loaded[0].title).toBe("My Custom Song");
  });

  it("deletes a custom song cleanly", () => {
    const custom: Song = {
      id: "del-1",
      title: "To Delete",
      artist: "User",
      bpm: 120,
      duration: 5,
      tracks: [],
    };
    saveCustomSong(custom);
    deleteCustomSong("del-1");
    expect(loadCustomSongs().length).toBe(0);
  });
});
