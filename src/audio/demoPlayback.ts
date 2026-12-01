import type { SongNote } from "../song/types";
import { findFirstNoteIndex } from "../render/noteWindow";

/**
 * Zero-allocation helper that collects all notes whose startTime falls in (prevTime, currTime]
 * (or >= 0 when prevTime < 0) so Demo/Listen playback triggers each note once.
 */
export function collectNotesInWindow(
  notes: SongNote[],
  prevTime: number,
  currTime: number,
  out: SongNote[]
): void {
  out.length = 0;
  if (notes.length === 0 || currTime < prevTime) return;

  const startIdx = findFirstNoteIndex(notes, Math.max(0, prevTime));
  for (let i = startIdx; i < notes.length; i++) {
    const n = notes[i];
    if (n.startTime > currTime) break;
    if (n.startTime > prevTime) {
      out.push(n);
    }
  }
}
