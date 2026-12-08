import type { Song, Track, SongNote } from "../song/types";

interface TempoPoint {
  tick: number;
  tempoMicros: number;
  secondsAtTick: number;
}

export function parseMidiFile(buffer: ArrayBuffer, fileName: string = "Custom Song"): Song {
  const data = new DataView(buffer);
  if (data.byteLength < 14) {
    throw new Error("Invalid MIDI header: file too short");
  }

  // Check 'MThd'
  const magic = String.fromCharCode(
    data.getUint8(0),
    data.getUint8(1),
    data.getUint8(2),
    data.getUint8(3)
  );
  if (magic !== "MThd") {
    throw new Error("Invalid MIDI header: missing MThd magic bytes");
  }

  const numTracks = data.getUint16(10);
  const division = data.getUint16(12);
  const ticksPerBeat = (division & 0x8000) === 0 ? Math.max(1, division) : 480;

  // 1. Pass 1: Parse track chunks and gather all Tempo points
  interface RawTrack {
    name: string;
    startOffset: number;
    endOffset: number;
  }

  const rawTracks: RawTrack[] = [];
  const tempoEvents: { tick: number; tempoMicros: number }[] = [];
  let timeSignature: { numerator: number; denominator: number } | undefined;
  let offset = 14;

  for (let t = 0; t < numTracks && offset + 8 <= data.byteLength; t++) {
    const chunkType = String.fromCharCode(
      data.getUint8(offset),
      data.getUint8(offset + 1),
      data.getUint8(offset + 2),
      data.getUint8(offset + 3)
    );
    const chunkLen = data.getUint32(offset + 4);
    offset += 8;

    if (chunkType !== "MTrk") {
      offset += chunkLen;
      continue;
    }

    const trackStart = offset;
    const trackEnd = Math.min(offset + chunkLen, data.byteLength);
    rawTracks.push({ name: `Track ${rawTracks.length + 1}`, startOffset: trackStart, endOffset: trackEnd });

    let curTick = 0;
    let trkOffset = trackStart;
    let runningStatus = 0;

    while (trkOffset < trackEnd) {
      // Read variable-length delta
      let delta = 0;
      let b = 0;
      do {
        if (trkOffset >= trackEnd) break;
        b = data.getUint8(trkOffset++);
        delta = (delta << 7) | (b & 0x7f);
      } while ((b & 0x80) !== 0 && trkOffset < trackEnd);

      curTick += delta;
      if (trkOffset >= trackEnd) break;

      let status = data.getUint8(trkOffset);
      if ((status & 0x80) === 0) {
        status = runningStatus;
      } else {
        trkOffset++;
        runningStatus = status;
      }

      if (status === 0xff) {
        if (trkOffset >= trackEnd) break;
        const metaType = data.getUint8(trkOffset++);
        let metaLen = 0;
        let mb = 0;
        do {
          if (trkOffset >= trackEnd) break;
          mb = data.getUint8(trkOffset++);
          metaLen = (metaLen << 7) | (mb & 0x7f);
        } while ((mb & 0x80) !== 0 && trkOffset < trackEnd);

        if (metaType === 0x51 && metaLen === 3 && trkOffset + 3 <= trackEnd) {
          const tempo = (data.getUint8(trkOffset) << 16) | (data.getUint8(trkOffset + 1) << 8) | data.getUint8(trkOffset + 2);
          tempoEvents.push({ tick: curTick, tempoMicros: tempo });
        } else if (metaType === 0x58 && metaLen >= 2 && trkOffset + 2 <= trackEnd && !timeSignature) {
          const num = data.getUint8(trkOffset);
          const den = 1 << Math.min(6, data.getUint8(trkOffset + 1));
          if (num > 0 && den > 0) {
            timeSignature = { numerator: num, denominator: den };
          }
        }
        trkOffset += metaLen;
      } else if (status === 0xf0 || status === 0xf7) {
        let sysexLen = 0;
        let sb = 0;
        do {
          if (trkOffset >= trackEnd) break;
          sb = data.getUint8(trkOffset++);
          sysexLen = (sysexLen << 7) | (sb & 0x7f);
        } while ((sb & 0x80) !== 0 && trkOffset < trackEnd);
        trkOffset += sysexLen;
      } else {
        const cmd = status >> 4;
        if (cmd === 0xc || cmd === 0xd) trkOffset += 1;
        else trkOffset += 2;
      }
    }

    offset = trackEnd;
  }

  // Build sorted tempo timeline
  tempoEvents.sort((a, b) => a.tick - b.tick);
  if (tempoEvents.length === 0 || tempoEvents[0].tick !== 0) {
    tempoEvents.unshift({ tick: 0, tempoMicros: 500000 }); // Default 120 BPM
  }

  const tempoTimeline: TempoPoint[] = [];
  let accumulatedSecs = 0;
  for (let i = 0; i < tempoEvents.length; i++) {
    const ev = tempoEvents[i];
    if (i > 0) {
      const prev = tempoTimeline[i - 1];
      const deltaTicks = ev.tick - prev.tick;
      accumulatedSecs += (deltaTicks * (prev.tempoMicros / 1000000)) / ticksPerBeat;
    }
    tempoTimeline.push({
      tick: ev.tick,
      tempoMicros: ev.tempoMicros,
      secondsAtTick: accumulatedSecs,
    });
  }

  function tickToSeconds(tick: number): number {
    let tp = tempoTimeline[0];
    for (let i = tempoTimeline.length - 1; i >= 0; i--) {
      if (tick >= tempoTimeline[i].tick) {
        tp = tempoTimeline[i];
        break;
      }
    }
    const deltaTicks = tick - tp.tick;
    return tp.secondsAtTick + (deltaTicks * (tp.tempoMicros / 1000000)) / ticksPerBeat;
  }

  // 2. Pass 2: Extract notes per track using the tempo timeline
  const parsedTracks: Track[] = [];

  for (const raw of rawTracks) {
    let trkOffset = raw.startOffset;
    let curTick = 0;
    let runningStatus = 0;

    const notes: SongNote[] = [];
    const openNotes = new Map<number, { startTime: number; velocity: number }>();
    let hasDrumChannel = false;

    while (trkOffset < raw.endOffset) {
      let delta = 0;
      let b = 0;
      do {
        if (trkOffset >= raw.endOffset) break;
        b = data.getUint8(trkOffset++);
        delta = (delta << 7) | (b & 0x7f);
      } while ((b & 0x80) !== 0 && trkOffset < raw.endOffset);

      curTick += delta;
      if (trkOffset >= raw.endOffset) break;

      let status = data.getUint8(trkOffset);
      if ((status & 0x80) === 0) {
        status = runningStatus;
      } else {
        trkOffset++;
        runningStatus = status;
      }

      if (status === 0xff) {
        if (trkOffset >= raw.endOffset) break;
        trkOffset++; // skip metaType
        let metaLen = 0;
        let mb = 0;
        do {
          if (trkOffset >= raw.endOffset) break;
          mb = data.getUint8(trkOffset++);
          metaLen = (metaLen << 7) | (mb & 0x7f);
        } while ((mb & 0x80) !== 0 && trkOffset < raw.endOffset);
        trkOffset += metaLen;
      } else if (status === 0xf0 || status === 0xf7) {
        let sysexLen = 0;
        let sb = 0;
        do {
          if (trkOffset >= raw.endOffset) break;
          sb = data.getUint8(trkOffset++);
          sysexLen = (sysexLen << 7) | (sb & 0x7f);
        } while ((sb & 0x80) !== 0 && trkOffset < raw.endOffset);
        trkOffset += sysexLen;
      } else {
        const cmd = status >> 4;
        const channel = status & 0x0f;
        if (channel === 9 && (cmd === 0x9 || cmd === 0x8)) {
          hasDrumChannel = true;
        }

        if (cmd === 0x9 && trkOffset + 2 <= raw.endOffset) {
          const noteNumber = data.getUint8(trkOffset++);
          const velocity = data.getUint8(trkOffset++);
          const curTime = tickToSeconds(curTick);
          const key = (channel << 8) | noteNumber;

          if (velocity > 0) {
            openNotes.set(key, { startTime: curTime, velocity });
          } else {
            const opened = openNotes.get(key);
            if (opened) {
              notes.push({
                midiNumber: noteNumber,
                startTime: opened.startTime,
                duration: Math.max(0.1, curTime - opened.startTime),
                velocity: opened.velocity,
              });
              openNotes.delete(key);
            }
          }
        } else if (cmd === 0x8 && trkOffset + 2 <= raw.endOffset) {
          const noteNumber = data.getUint8(trkOffset++);
          trkOffset++; // skip vel
          const curTime = tickToSeconds(curTick);
          const key = (channel << 8) | noteNumber;
          const opened = openNotes.get(key);
          if (opened) {
            notes.push({
              midiNumber: noteNumber,
              startTime: opened.startTime,
              duration: Math.max(0.1, curTime - opened.startTime),
              velocity: opened.velocity,
            });
            openNotes.delete(key);
          }
        } else if (cmd === 0xc || cmd === 0xd) {
          trkOffset += 1;
        } else {
          trkOffset += 2;
        }
      }
    }

    if (notes.length > 0) {
      parsedTracks.push({
        name: raw.name,
        isDrum: hasDrumChannel || undefined,
        notes: notes.sort((a, b) => a.startTime - b.startTime),
      });
    }
  }

  // Fallback: If no track has notes, keep one empty track
  if (parsedTracks.length === 0) {
    parsedTracks.push({ name: "Empty Track", notes: [] });
  }

  const initialBpm = Math.round(60000000 / tempoTimeline[0].tempoMicros);
  const beatSec = 60 / Math.max(40, Math.min(260, initialBpm || 120));
  const sixteenthSec = beatSec * 0.25;

  // Quantize non-drum MIDI notes onto clean 1/16-beat grid & normalize staccato durations
  for (const trk of parsedTracks) {
    if (trk.isDrum) continue;
    for (const n of trk.notes) {
      const qStart = Math.round(n.startTime / sixteenthSec) * sixteenthSec;
      if (Math.abs(n.startTime - qStart) <= 0.045) {
        n.startTime = qStart;
      }
      const qDur = Math.max(sixteenthSec, Math.round(n.duration / sixteenthSec) * sixteenthSec);
      n.duration = qDur;
    }
  }

  let maxTime = 10;
  for (const trk of parsedTracks) {
    for (const n of trk.notes) {
      if (n.startTime + n.duration > maxTime) {
        maxTime = n.startTime + n.duration;
      }
    }
  }

  return {
    id: `midi-${Date.now()}`,
    title: fileName.replace(/\.[^/.]+$/, ""),
    artist: "Imported MIDI",
    bpm: initialBpm,
    timeSignature: timeSignature ?? { numerator: 4, denominator: 4 },
    duration: maxTime + 2,
    tracks: parsedTracks,
  };
}
