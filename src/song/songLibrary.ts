import type { Song } from "./types";

const STORAGE_KEY = "piano_hero_custom_songs_v1";

export function loadCustomSongs(): Song[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch (err) {
    console.warn("Failed to load custom songs from localStorage:", err);
  }
  return [];
}

export function saveCustomSong(song: Song): void {
  if (typeof localStorage === "undefined") return;
  try {
    const existing = loadCustomSongs();
    const updated = existing.filter((s) => s.id !== song.id);
    updated.unshift(song);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {
    console.warn("Failed to save custom song to localStorage:", err);
  }
}

export function deleteCustomSong(id: string): void {
  if (typeof localStorage === "undefined") return;
  try {
    const existing = loadCustomSongs();
    const updated = existing.filter((s) => s.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {
    console.warn("Failed to delete custom song from localStorage:", err);
  }
}
