import type { Song, Track, SongNote, Hand } from "./types";

/**
 * Automatically attributes each note in the song to 'right' or 'left' hand.
 * - If the song has >= 2 tracks: assigns Track 0 to Right Hand and Track 1 to Left Hand.
 * - If single track or notes lack hand: partitions by pitch at Middle C (MIDI 60):
 *   notes < 60 are 'left' hand (bass), notes >= 60 are 'right' hand (treble).
 */
export function partitionSongHands(song: Song): Song {
  const partitionedTracks: Track[] = [];

  if (song.tracks.length >= 2) {
    // Determine which track is treble vs bass by average MIDI pitch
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

    // Append any remaining tracks
    for (let i = 2; i < song.tracks.length; i++) {
      partitionedTracks.push({
        name: song.tracks[i].name,
        notes: song.tracks[i].notes.map((n) => ({
          ...n,
          hand: (n.midiNumber < 60 ? "left" : "right") as Hand,
        })),
      });
    }
  } else {
    // Single track partition by Middle C (60)
    for (const track of song.tracks) {
      const partitionedNotes = track.notes.map((note) => ({
        ...note,
        hand: (note.hand ? note.hand : note.midiNumber < 60 ? "left" : "right") as Hand,
      }));
      partitionedTracks.push({
        ...track,
        notes: partitionedNotes,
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
