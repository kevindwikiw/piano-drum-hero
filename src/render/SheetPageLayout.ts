import type { Hand, SongNote, TimeSignature } from "../song/types";

export interface RestSymbol {
  startBeat: number;
  beats: number;
  kind: "whole" | "half" | "quarter" | "eighth";
}

export interface MeasureNoteEvent {
  note: SongNote;
  noteIndex: number;
  startBeat: number;
  durationBeats: number;
  isTiedContinuation: boolean;
  tiesOutToNextBar: boolean;
}

/**
 * Draws crisp vector sharp (♯), flat (♭), or natural (♮) centered mathematically at (cx, cy).
 */
export function drawVectorAccidental(
  ctx: CanvasRenderingContext2D,
  glyph: string,
  cx: number,
  cy: number,
  size: number
): void {
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle as string;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (glyph === "♯" || glyph === "#") {
    const halfH = size * 0.5;
    const dx = size * 0.11;
    const halfW = size * 0.23;
    const barGap = size * 0.15;
    const slant = size * 0.07;

    ctx.lineWidth = Math.max(1.0, Math.min(1.6, size * 0.065));
    ctx.beginPath();
    ctx.moveTo(cx - dx, cy - halfH + slant * 0.5);
    ctx.lineTo(cx - dx, cy + halfH + slant * 0.5);
    ctx.moveTo(cx + dx, cy - halfH - slant * 0.5);
    ctx.lineTo(cx + dx, cy + halfH - slant * 0.5);
    ctx.stroke();

    ctx.lineWidth = Math.max(1.5, Math.min(2.6, size * 0.11));
    ctx.beginPath();
    ctx.moveTo(cx - halfW, cy - barGap + slant);
    ctx.lineTo(cx + halfW, cy - barGap - slant);
    ctx.moveTo(cx - halfW, cy + barGap + slant);
    ctx.lineTo(cx + halfW, cy + barGap - slant);
    ctx.stroke();
  } else if (glyph === "♭" || glyph === "b") {
    const topY = cy - size * 0.58;
    const botY = cy + size * 0.32;
    const xStem = cx - size * 0.16;
    ctx.lineWidth = Math.max(1.2, size * 0.095);
    ctx.beginPath();
    ctx.moveTo(xStem, topY);
    ctx.lineTo(xStem, botY);
    ctx.moveTo(xStem, cy - size * 0.06);
    ctx.bezierCurveTo(
      cx + size * 0.28,
      cy - size * 0.24,
      cx + size * 0.28,
      cy + size * 0.14,
      xStem,
      botY
    );
    ctx.stroke();
  } else if (glyph === "♮") {
    const halfH = size * 0.5;
    const dx = size * 0.14;
    const barGap = size * 0.15;
    const slant = size * 0.07;

    ctx.lineWidth = Math.max(1.1, size * 0.085);
    ctx.beginPath();
    ctx.moveTo(cx - dx, cy - halfH);
    ctx.lineTo(cx - dx, cy + barGap + slant);
    ctx.moveTo(cx + dx, cy - barGap - slant);
    ctx.lineTo(cx + dx, cy + halfH);
    ctx.stroke();

    ctx.lineWidth = Math.max(1.8, size * 0.15);
    ctx.beginPath();
    ctx.moveTo(cx - dx, cy - barGap + slant);
    ctx.lineTo(cx + dx, cy - barGap - slant);
    ctx.moveTo(cx - dx, cy + barGap + slant);
    ctx.lineTo(cx + dx, cy + barGap - slant);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws standard music rest symbols (whole, half, quarter, eighth) centered on a staff.
 */
export function drawRestGlyph(
  ctx: CanvasRenderingContext2D,
  kind: RestSymbol["kind"],
  cx: number,
  staffBottomY: number,
  lineSpacing: number,
  color: string
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;

  if (kind === "whole") {
    // Hangs down from line 4 (staffBottomY - 3 * lineSpacing)
    const w = lineSpacing * 1.1;
    const h = lineSpacing * 0.45;
    const y = staffBottomY - 3 * lineSpacing;
    ctx.fillRect(cx - w * 0.5, y, w, h);
  } else if (kind === "half") {
    // Sits on top of middle line 3 (staffBottomY - 2 * lineSpacing)
    const w = lineSpacing * 1.1;
    const h = lineSpacing * 0.45;
    const y = staffBottomY - 2 * lineSpacing - h;
    ctx.fillRect(cx - w * 0.5, y, w, h);
  } else if (kind === "quarter") {
    // Classic vertical zig-zag + bottom hook centered around middle line
    const midY = staffBottomY - 2 * lineSpacing;
    const s = lineSpacing * 0.52;
    ctx.lineWidth = Math.max(1.4, lineSpacing * 0.15);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.4, midY - s * 1.4);
    ctx.lineTo(cx + s * 0.55, midY - s * 0.55);
    ctx.lineTo(cx - s * 0.45, midY + s * 0.2);
    ctx.lineTo(cx + s * 0.5, midY + s * 1.0);
    ctx.quadraticCurveTo(cx - s * 0.2, midY + s * 1.3, cx + s * 0.15, midY + s * 1.75);
    ctx.stroke();
  } else {
    // Eighth rest: dot + diagonal stem
    const midY = staffBottomY - 2 * lineSpacing;
    const r = Math.max(1.8, lineSpacing * 0.22);
    ctx.beginPath();
    ctx.arc(cx - r * 1.1, midY - lineSpacing * 0.35, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(1.3, lineSpacing * 0.13);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.7, midY - lineSpacing * 0.25);
    ctx.quadraticCurveTo(cx + r * 1.1, midY - lineSpacing * 0.2, cx + r * 1.3, midY - lineSpacing * 0.55);
    ctx.lineTo(cx - r * 0.5, midY + lineSpacing * 0.9);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws a curved tie arc connecting two horizontal points (x1 -> x2) at y.
 */
export function drawTieArc(
  ctx: CanvasRenderingContext2D,
  x1: number,
  x2: number,
  y: number,
  curveUp: boolean,
  color: string
): void {
  if (x2 <= x1 + 2) return;
  const dir = curveUp ? -1 : 1;
  const arch = Math.min(12, Math.max(5, (x2 - x1) * 0.22));
  const midX = (x1 + x2) * 0.5;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x1, y + dir * 4);
  ctx.quadraticCurveTo(midX, y + dir * (4 + arch), x2, y + dir * 4);
  ctx.stroke();
  ctx.restore();
}

/**
 * Computes beat-aligned rest symbols for silent spans inside a measure for one hand.
 */
export function computeMeasureRests(
  events: { startBeat: number; durationBeats: number }[],
  beatsPerMeasure: number
): RestSymbol[] {
  if (events.length === 0) {
    return [{ startBeat: 0, beats: beatsPerMeasure, kind: "whole" }];
  }

  // Build sorted merged intervals of sounding notes within [0, beatsPerMeasure]
  const intervals = events
    .map((e) => ({
      s: Math.max(0, e.startBeat),
      e: Math.min(beatsPerMeasure, e.startBeat + Math.max(0.25, e.durationBeats)),
    }))
    .filter((iv) => iv.e > iv.s + 0.05)
    .sort((a, b) => a.s - b.s);

  const merged: { s: number; e: number }[] = [];
  for (const iv of intervals) {
    const last = merged[merged.length - 1];
    if (!last || iv.s > last.e + 0.05) {
      merged.push({ ...iv });
    } else if (iv.e > last.e) {
      last.e = iv.e;
    }
  }

  const rests: RestSymbol[] = [];
  const emitGap = (gapStart: number, gapEnd: number) => {
    let cursor = Math.round(gapStart * 2) / 2;
    const end = Math.round(gapEnd * 2) / 2;
    while (end - cursor >= 0.45) {
      const rem = end - cursor;
      // Align half rests to beat 0 or beat 2 in 4/4
      if (rem >= 1.95 && (Math.abs(cursor) < 0.1 || Math.abs(cursor - 2) < 0.1)) {
        rests.push({ startBeat: cursor, beats: 2, kind: "half" });
        cursor += 2;
      } else if (rem >= 0.95) {
        rests.push({ startBeat: cursor, beats: 1, kind: "quarter" });
        cursor += 1;
      } else {
        rests.push({ startBeat: cursor, beats: 0.5, kind: "eighth" });
        cursor += 0.5;
      }
    }
  };

  let cur = 0;
  for (const iv of merged) {
    if (iv.s - cur >= 0.48) {
      emitGap(cur, iv.s);
    }
    if (iv.e > cur) cur = iv.e;
  }
  if (beatsPerMeasure - cur >= 0.48) {
    emitGap(cur, beatsPerMeasure);
  }
  return rests;
}

/**
 * Computes measure duration in seconds from BPM and TimeSignature.
 */
export function getMeasureBeats(ts?: TimeSignature): number {
  const num = ts?.numerator ?? 4;
  const den = ts?.denominator ?? 4;
  // Quarter-note beats per measure (e.g. 4/4 -> 4, 3/4 -> 3, 6/8 -> 3)
  return num * (4 / den);
}

/**
 * Splits a song's notes into per-measure lists (handling ties across barlines)
 * for Multi-System Page View rendering.
 */
export function partitionNotesIntoMeasures(
  notes: SongNote[],
  anchorTime: number,
  beatSec: number,
  beatsPerMeasure: number
): Map<number, { left: MeasureNoteEvent[]; right: MeasureNoteEvent[] }> {
  const measures = new Map<number, { left: MeasureNoteEvent[]; right: MeasureNoteEvent[] }>();
  const ensure = (m: number) => {
    let entry = measures.get(m);
    if (!entry) {
      entry = { left: [], right: [] };
      measures.set(m, entry);
    }
    return entry;
  };

  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    const hand: Hand = n.hand === "left" ? "left" : "right";
    const relStartBeat = Math.max(0, (n.startTime - anchorTime) / beatSec);
    const totalBeats = Math.max(0.2, n.duration / beatSec);
    let mIdx = Math.floor((relStartBeat + 0.04) / beatsPerMeasure);
    let beatInBar = Math.max(0, relStartBeat - mIdx * beatsPerMeasure);
    let remainingBeats = totalBeats;
    let isContinuation = false;

    // Split across up to 4 barlines if held note crosses measure boundary
    let guard = 0;
    while (remainingBeats > 0.08 && guard < 4) {
      const spaceInBar = beatsPerMeasure - beatInBar;
      const crossesBar = remainingBeats > spaceInBar + 0.18;
      const chunkBeats = crossesBar ? spaceInBar : remainingBeats;
      const bucket = ensure(mIdx);
      bucket[hand].push({
        note: n,
        noteIndex: i,
        startBeat: beatInBar,
        durationBeats: chunkBeats,
        isTiedContinuation: isContinuation,
        tiesOutToNextBar: crossesBar,
      });

      if (!crossesBar) break;
      remainingBeats -= spaceInBar;
      mIdx += 1;
      beatInBar = 0;
      isContinuation = true;
      guard++;
    }
  }

  return measures;
}

const SHARP_PITCH_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLAT_PITCH_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

const CHORD_TEMPLATES: { suffix: string; intervals: number[] }[] = [
  { suffix: "maj7", intervals: [0, 4, 7, 11] },
  { suffix: "m7", intervals: [0, 3, 7, 10] },
  { suffix: "7", intervals: [0, 4, 7, 10] },
  { suffix: "", intervals: [0, 4, 7] },
  { suffix: "m", intervals: [0, 3, 7] },
  { suffix: "dim", intervals: [0, 3, 6] },
  { suffix: "sus4", intervals: [0, 5, 7] },
  { suffix: "sus2", intervals: [0, 2, 7] },
];

/**
 * Detects a readable pop/jazz chord symbol (e.g. "C", "F/C", "Fm", "Am7")
 * from a set of sounding MIDI notes. Returns null if < 3 distinct pitch classes
 * or no clean triad/7th match exists.
 */
export function detectChordSymbol(midis: number[], preferFlats: boolean = false): string | null {
  if (midis.length < 3) return null;
  let minMidi = Infinity;
  const pcs = new Set<number>();
  for (const m of midis) {
    if (m < minMidi) minMidi = m;
    pcs.add(((m % 12) + 12) % 12);
  }
  if (pcs.size < 3 || pcs.size > 5) return null;

  const bassPc = ((minMidi % 12) + 12) % 12;
  const names = preferFlats ? FLAT_PITCH_NAMES : SHARP_PITCH_NAMES;

  let bestRoot = -1;
  let bestSuffix = "";
  let bestScore = -1;

  for (const root of pcs) {
    for (const tpl of CHORD_TEMPLATES) {
      let matched = 0;
      for (const iv of tpl.intervals) {
        if (pcs.has((root + iv) % 12)) matched++;
      }
      if (matched !== tpl.intervals.length) continue;
      const extra = pcs.size - matched;
      if (extra > 1) continue;
      // Prefer root in bass, and triads/7ths without extra non-chord tones
      const score = matched * 10 - extra * 6 + (root === bassPc ? 4 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestRoot = root;
        bestSuffix = tpl.suffix;
      }
    }
  }

  if (bestRoot < 0) return null;
  const baseName = `${names[bestRoot]}${bestSuffix}`;
  if (bestRoot !== bassPc) {
    return `${baseName}/${names[bassPc]}`;
  }
  return baseName;
}
