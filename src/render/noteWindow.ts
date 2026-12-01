import type { SongNote } from "../song/types";

const maxDurationCache = new WeakMap<SongNote[], { len: number; maxDur: number }>();

/**
 * Returns the maximum note duration in a SongNote array, cached per array reference & length.
 */
export function getCachedMaxDuration(notes: SongNote[]): number {
  const cached = maxDurationCache.get(notes);
  if (cached && cached.len === notes.length) {
    return cached.maxDur;
  }

  let maxDur = 1;
  for (let i = 0; i < notes.length; i++) {
    if (notes[i].duration > maxDur) maxDur = notes[i].duration;
  }
  maxDurationCache.set(notes, { len: notes.length, maxDur });
  return maxDur;
}

/**
 * Returns the first index in a chronologically sorted SongNote array
 * whose startTime >= minStartTime using binary search O(log N).
 */
export function findFirstNoteIndex(notes: SongNote[], minStartTime: number): number {
  let lo = 0;
  let hi = notes.length;

  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (notes[mid].startTime < minStartTime) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }

  return lo;
}
