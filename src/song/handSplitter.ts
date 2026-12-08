import type { Song, Track, SongNote, Hand } from "./types";

const CHORD_SLICE_WINDOW_SEC = 0.055;

/**
 * Dynamically partitions an untagged note list into Left Hand and Right Hand
 * using 1-octave hand span & running hand centroids instead of a rigid C4 split.
 */
function assignDynamicHands(notes: SongNote[]): SongNote[] {
  if (notes.length === 0) return [];
  const indexed = notes.map((note, idx) => ({ note, idx }));
  indexed.sort((a, b) => a.note.startTime - b.note.startTime || a.note.midiNumber - b.note.midiNumber);

  const out: SongNote[] = new Array(notes.length);
  let lhCenter = 48; // C3
  let rhCenter = 67; // G4

  let i = 0;
  while (i < indexed.length) {
    const t0 = indexed[i].note.startTime;
    let j = i + 1;
    while (j < indexed.length && indexed[j].note.startTime - t0 <= CHORD_SLICE_WINDOW_SEC) {
      j++;
    }

    const slice = indexed.slice(i, j);
    if (slice.length === 1) {
      const item = slice[0];
      let hand: Hand;
      if (item.note.hand) {
        hand = item.note.hand;
      } else {
        const m = item.note.midiNumber;
        if (m >= 65) hand = "right";
        else if (m <= 53) hand = "left";
        else {
          const dLeft = Math.abs(m - lhCenter);
          const dRight = Math.abs(m - rhCenter);
          if (Math.abs(dLeft - dRight) < 2) {
            hand = m >= 60 ? "right" : "left";
          } else {
            hand = dRight <= dLeft ? "right" : "left";
          }
        }
      }
      out[item.idx] = { ...item.note, hand };
      if (hand === "left") lhCenter = Math.max(36, Math.min(58, lhCenter * 0.7 + item.note.midiNumber * 0.3));
      else rhCenter = Math.max(60, Math.min(84, rhCenter * 0.7 + item.note.midiNumber * 0.3));
    } else {
      const minM = slice[0].note.midiNumber;
      const maxM = slice[slice.length - 1].note.midiNumber;
      if (maxM - minM <= 12) {
        // Fits in one hand (<= 1 octave)
        const mid = (minM + maxM) * 0.5;
        const groupHand: Hand =
          mid >= 64
            ? "right"
            : mid <= 54
              ? "left"
              : Math.abs(mid - rhCenter) <= Math.abs(mid - lhCenter)
                ? "right"
                : "left";
        for (const item of slice) {
          const hand = item.note.hand ?? groupHand;
          out[item.idx] = { ...item.note, hand };
        }
        if (groupHand === "left") lhCenter = Math.max(36, Math.min(58, lhCenter * 0.7 + mid * 0.3));
        else rhCenter = Math.max(60, Math.min(84, rhCenter * 0.7 + mid * 0.3));
      } else {
        // Multi-hand slice: split at largest pitch gap inside comfortable hand boundary
        let bestSplit = 0;
        let bestGap = -1;
        for (let k = 0; k < slice.length - 1; k++) {
          const gap = slice[k + 1].note.midiNumber - slice[k].note.midiNumber;
          const leftTop = slice[k].note.midiNumber;
          const rightBot = slice[k + 1].note.midiNumber;
          if (leftTop < 65 && rightBot >= 54 && gap > bestGap) {
            bestGap = gap;
            bestSplit = k;
          }
        }
        if (bestGap <= 0) {
          bestSplit = slice.findIndex((s) => s.note.midiNumber >= 60) - 1;
          if (bestSplit < 0) bestSplit = 0;
        }
        let lhSum = 0;
        let lhCnt = 0;
        let rhSum = 0;
        let rhCnt = 0;
        for (let k = 0; k < slice.length; k++) {
          const item = slice[k];
          const autoHand: Hand = k <= bestSplit ? "left" : "right";
          const hand = item.note.hand ?? autoHand;
          out[item.idx] = { ...item.note, hand };
          if (hand === "left") {
            lhSum += item.note.midiNumber;
            lhCnt++;
          } else {
            rhSum += item.note.midiNumber;
            rhCnt++;
          }
        }
        if (lhCnt > 0) lhCenter = Math.max(36, Math.min(58, lhCenter * 0.7 + (lhSum / lhCnt) * 0.3));
        if (rhCnt > 0) rhCenter = Math.max(60, Math.min(84, rhCenter * 0.7 + (rhSum / rhCnt) * 0.3));
      }
    }
    i = j;
  }

  return out;
}

/**
 * Automatically attributes each note in the song to 'right' or 'left' hand.
 * - If the song has >= 2 tracks: assigns Track 0 to Right Hand and Track 1 to Left Hand.
 * - If single track or notes lack hand: uses dynamic hand separation (1-octave span & centroids).
 */
export function partitionSongHands(song: Song): Song {
  const partitionedTracks: Track[] = [];

  if (song.tracks.length === 2) {
    // Standard 2-track piano MIDI: higher-pitch track -> Right Hand, lower-pitch track -> Left Hand
    const avgPitch = (notes: SongNote[]) =>
      notes.length > 0 ? notes.reduce((sum, n) => sum + n.midiNumber, 0) / notes.length : 60;

    const t0Avg = avgPitch(song.tracks[0].notes);
    const t1Avg = avgPitch(song.tracks[1].notes);
    const rhTrackIdx = t0Avg >= t1Avg ? 0 : 1;
    const lhTrackIdx = rhTrackIdx === 0 ? 1 : 0;

    partitionedTracks.push({
      name: song.tracks[rhTrackIdx].name || "Right Hand",
      notes: song.tracks[rhTrackIdx].notes.map((n) => ({ ...n, hand: "right" as Hand })),
    });

    partitionedTracks.push({
      name: song.tracks[lhTrackIdx].name || "Left Hand",
      notes: song.tracks[lhTrackIdx].notes.map((n) => ({ ...n, hand: "left" as Hand })),
    });
  } else if (song.tracks.length >= 3) {
    // Multi-track MIDI (e.g. Melody + Chords + Bass + Pad): assign each track by pitch register or dynamically
    const avgPitch = (notes: SongNote[]) =>
      notes.length > 0 ? notes.reduce((sum, n) => sum + n.midiNumber, 0) / notes.length : 60;
    for (const trk of song.tracks) {
      const avg = avgPitch(trk.notes);
      if (avg < 56) {
        partitionedTracks.push({
          ...trk,
          notes: trk.notes.map((n) => ({ ...n, hand: (n.hand ?? "left") as Hand })),
        });
      } else if (avg >= 63) {
        partitionedTracks.push({
          ...trk,
          notes: trk.notes.map((n) => ({ ...n, hand: (n.hand ?? "right") as Hand })),
        });
      } else {
        partitionedTracks.push({
          ...trk,
          notes: assignDynamicHands(trk.notes),
        });
      }
    }
  } else {
    // Single track dynamic hand separation
    for (const track of song.tracks) {
      partitionedTracks.push({
        ...track,
        notes: assignDynamicHands(track.notes),
      });
    }
  }

  return {
    ...song,
    tracks: partitionedTracks,
  };
}

/**
 * Filters the song's notes by the selected practice hand ('both' | 'right' | 'left').
 */
export function filterSongByHand(song: Song, hand: "both" | "right" | "left"): Song {
  if (hand === "both") return song;

  const filteredTracks = song.tracks.map((track) => ({
    ...track,
    notes: track.notes.filter((note) => (note.hand || (note.midiNumber < 60 ? "left" : "right")) === hand),
  }));

  return {
    ...song,
    tracks: filteredTracks,
  };
}
