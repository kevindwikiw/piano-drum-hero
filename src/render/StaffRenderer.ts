import type { SongNote, TimeSignature } from "../song/types";
import { midiToStaffPosition, type StaffNotePosition } from "./StaffMath";
import {
  computeVisibleAccidentals,
  detectKeySignature,
  spellMidiWithKey,
  type AccidentalGlyph,
  type KeySignature,
} from "./engraving";
import { findFirstNoteIndex, getCachedMaxDuration } from "./noteWindow";
import {
  computeMeasureRests,
  detectChordSymbol,
  drawRestGlyph,
  drawTieArc,
  drawVectorAccidental,
  getMeasureBeats,
  partitionNotesIntoMeasures,
  type MeasureNoteEvent,
} from "./SheetPageLayout";
import { THEMES, type AppTheme } from "./themes";

const engravingCache = new WeakMap<
  SongNote[],
  { bpm: number; key: KeySignature; glyphs: AccidentalGlyph[] }
>();
function getCachedEngraving(notes: SongNote[], bpm: number) {
  const cached = engravingCache.get(notes);
  if (cached && cached.bpm === bpm) return cached;
  const key = detectKeySignature(notes);
  const glyphs = computeVisibleAccidentals(notes, key, bpm);
  const entry = { bpm, key, glyphs };
  engravingCache.set(notes, entry);
  return entry;
}

export interface StaffConfig {
  height: number;
  pixelsPerSecond: number;
}

const staffPosCache = new Map<number, StaffNotePosition>();
function getCachedStaffPos(midiNumber: number, clef: "treble" | "bass"): StaffNotePosition {
  const key = (midiNumber << 1) | (clef === "bass" ? 1 : 0);
  let pos = staffPosCache.get(key);
  if (!pos) {
    pos = midiToStaffPosition(midiNumber, clef);
    staffPosCache.set(key, pos);
  }
  return pos;
}

const NOTE_LETTERS = ["C", "D", "E", "F", "G", "A", "B"];

export type PageHitResult =
  | { type: "measure"; startTime: number; measureIdx: number }
  | { type: "prevPage" }
  | { type: "nextPage" };

export class StaffRenderer {
  private bgCacheCanvas: HTMLCanvasElement | null = null;
  private bgCacheKey = "";
  private rhChordFingers: { midi: number; finger: number; y: number; isTarget: boolean }[] = [];
  private lhChordFingers: { midi: number; finger: number; y: number; isTarget: boolean }[] = [];
  private pageMeasureHits: { x: number; y: number; w: number; h: number; startTime: number; measureIdx: number }[] = [];
  private prevPageHit: { x: number; y: number; w: number; h: number } | null = null;
  private nextPageHit: { x: number; y: number; w: number; h: number } | null = null;
  private pageOverride: number | null = null;
  private lastAutoPage = 0;
  private lastTotalPages = 1;

  public shiftPage(delta: number): void {
    const base = this.pageOverride ?? this.lastAutoPage;
    this.pageOverride = Math.max(0, Math.min(this.lastTotalPages - 1, base + delta));
  }

  public resetPageOverride(): void {
    this.pageOverride = null;
  }

  public hitTestPage(x: number, y: number): PageHitResult | null {
    if (
      this.prevPageHit &&
      x >= this.prevPageHit.x &&
      x <= this.prevPageHit.x + this.prevPageHit.w &&
      y >= this.prevPageHit.y &&
      y <= this.prevPageHit.y + this.prevPageHit.h
    ) {
      return { type: "prevPage" };
    }
    if (
      this.nextPageHit &&
      x >= this.nextPageHit.x &&
      x <= this.nextPageHit.x + this.nextPageHit.w &&
      y >= this.nextPageHit.y &&
      y <= this.nextPageHit.y + this.nextPageHit.h
    ) {
      return { type: "nextPage" };
    }
    for (const m of this.pageMeasureHits) {
      if (x >= m.x && x <= m.x + m.w && y >= m.y && y <= m.y + m.h) {
        return { type: "measure", startTime: m.startTime, measureIdx: m.measureIdx };
      }
    }
    return null;
  }

  private ensureBgCache(
    width: number,
    height: number,
    dpr: number,
    staffMarginLeft: number,
    lineSpacing: number,
    trebleBottomY: number,
    bassBottomY: number,
    isFullMode: boolean,
    theme: AppTheme,
    keyFifths: number = 0,
    beginnerAids: boolean = false
  ): HTMLCanvasElement | null {
    if (typeof document === "undefined") return null;

    const key = `${width}x${height}x${dpr}x${isFullMode ? 1 : 0}x${theme.id}x${keyFifths}x${beginnerAids ? 1 : 0}`;
    if (this.bgCacheCanvas && this.bgCacheKey === key) {
      return this.bgCacheCanvas;
    }

    if (!this.bgCacheCanvas) {
      this.bgCacheCanvas = document.createElement("canvas");
    }
    const cache = this.bgCacheCanvas;
    cache.width = Math.max(1, Math.round(width * dpr));
    cache.height = Math.max(1, Math.round(height * dpr));

    const cctx = cache.getContext("2d");
    if (!cctx) return null;

    cctx.save();
    cctx.scale(dpr, dpr);
    this.drawStaticStaff(
      cctx,
      width,
      height,
      staffMarginLeft,
      lineSpacing,
      trebleBottomY,
      bassBottomY,
      isFullMode,
      theme,
      keyFifths
    );
    cctx.restore();

    this.bgCacheKey = key;
    return cache;
  }

  private drawStaticStaff(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    staffMarginLeft: number,
    lineSpacing: number,
    trebleBottomY: number,
    bassBottomY: number,
    isFullMode: boolean,
    theme: AppTheme,
    keyFifths: number = 0,
    beginnerAids: boolean = false
  ): void {
    ctx.fillStyle = isFullMode ? theme.staffBgFull : theme.staffBgCompact;
    ctx.fillRect(0, 0, width, height);

    if (isFullMode) {
      const topPad = trebleBottomY - 4 * lineSpacing - lineSpacing * 2.2;
      const botPad = bassBottomY + lineSpacing * 2.2;
      ctx.fillStyle = theme.staffBandFill;
      ctx.fillRect(0, topPad, width, botPad - topPad);
    }

    // Bottom divider
    ctx.strokeStyle = theme.staffDivider;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, height - 1);
    ctx.lineTo(width, height - 1);
    ctx.stroke();

    const trebleTopY = trebleBottomY - 4 * lineSpacing;
    const systemBarlineX = isFullMode ? 26 : 16;

    // 1-2. Brace & System Barline (5 staff lines start from systemBarlineX)
    ctx.strokeStyle = theme.staffBraceStroke;
    ctx.lineWidth = isFullMode ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(systemBarlineX, trebleTopY);
    ctx.lineTo(systemBarlineX, bassBottomY);
    ctx.stroke();

    if (isFullMode) {
      ctx.strokeStyle = theme.staffBraceStroke;
      ctx.lineWidth = 2;
      const midY = (trebleTopY + bassBottomY) * 0.5;
      ctx.beginPath();
      ctx.moveTo(systemBarlineX - 6, trebleTopY);
      ctx.quadraticCurveTo(systemBarlineX - 18, (trebleTopY + midY) * 0.5, systemBarlineX - 12, midY);
      ctx.quadraticCurveTo(systemBarlineX - 18, (midY + bassBottomY) * 0.5, systemBarlineX - 6, bassBottomY);
      ctx.stroke();
    }

    // 5 horizontal lines spanning behind Clef, Key Signature, Time Signature, and Notes
    ctx.strokeStyle = isFullMode ? theme.staffLineFull : theme.staffLineCompact;
    ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const ty = trebleBottomY - i * lineSpacing;
      ctx.beginPath();
      ctx.moveTo(systemBarlineX, ty);
      ctx.lineTo(width, ty);
      ctx.stroke();

      const by = bassBottomY - i * lineSpacing;
      ctx.beginPath();
      ctx.moveTo(systemBarlineX, by);
      ctx.lineTo(width, by);
      ctx.stroke();
    }

    // 3. Clef symbols (Treble G4 on step 2, Bass F3 on step 6)
    const clefFontSize = isFullMode ? Math.round(lineSpacing * 2.6) : 13;
    const clefX = systemBarlineX + (isFullMode ? 8 : 5);
    ctx.fillStyle = theme.rhWhiteHex;
    ctx.font = `bold ${clefFontSize}px serif`;
    ctx.fillText("𝄞", clefX, trebleBottomY - lineSpacing * 0.8);

    ctx.fillStyle = theme.lhWhiteHex;
    ctx.font = `bold ${clefFontSize}px serif`;
    ctx.fillText("𝄢", clefX, bassBottomY - lineSpacing * 0.8);

    // 4. Key Signature (♯ or ♭) inside the staff lines after Clefs (scale spacing with lineSpacing)
    const sigCount = Math.min(7, Math.abs(keyFifths));
    const sigStepX = isFullMode ? lineSpacing * 0.85 : 5.5;
    const keyStartX = clefX + (isFullMode ? Math.max(24, Math.round(lineSpacing * 2.0)) : 16);
    if (sigCount > 0) {
      const sharpTreble = [8, 5, 9, 6, 3, 7, 4];
      const sharpBass = [6, 3, 7, 4, 1, 5, 2];
      const flatTreble = [4, 7, 3, 6, 2, 5, 1];
      const flatBass = [2, 5, 1, 4, 0, 3, -1];
      const glyph = keyFifths > 0 ? "♯" : "♭";
      const tOffsets = keyFifths > 0 ? sharpTreble : flatTreble;
      const bOffsets = keyFifths > 0 ? sharpBass : flatBass;
      const accSize = isFullMode ? Math.min(24, lineSpacing * 1.45) : 10;
      for (let k = 0; k < sigCount; k++) {
        const kx = keyStartX + k * sigStepX;
        ctx.fillStyle = theme.rhWhiteHex;
        drawVectorAccidental(ctx, glyph, kx, trebleBottomY - tOffsets[k] * (lineSpacing / 2), accSize);
        ctx.fillStyle = theme.lhWhiteHex;
        drawVectorAccidental(ctx, glyph, kx, bassBottomY - bOffsets[k] * (lineSpacing / 2), accSize);
      }
    }

    // 5. Time Signature (4/4) in Full Mode (ink-box centered on top/bottom halves of staff)
    if (isFullMode && typeof document !== "undefined") {
      const tsX = keyStartX + sigCount * sigStepX + Math.round(lineSpacing * 0.65);
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.font = `700 ${Math.round(lineSpacing * 2.1)}px Georgia, serif`;
      const m = typeof ctx.measureText === "function" ? ctx.measureText("4") : null;
      const inkCenterOffset =
        m && typeof m.actualBoundingBoxAscent === "number" && m.actualBoundingBoxAscent > 0
          ? (m.actualBoundingBoxAscent - (m.actualBoundingBoxDescent ?? 0)) * 0.5
          : lineSpacing * 0.65;

      ctx.fillStyle = theme.rhWhiteHex;
      ctx.fillText("4", tsX, trebleBottomY - lineSpacing * 3 + inkCenterOffset);
      ctx.fillText("4", tsX, trebleBottomY - lineSpacing * 1 + inkCenterOffset);
      ctx.fillStyle = theme.lhWhiteHex;
      ctx.fillText("4", tsX, bassBottomY - lineSpacing * 3 + inkCenterOffset);
      ctx.fillText("4", tsX, bassBottomY - lineSpacing * 1 + inkCenterOffset);
      ctx.textAlign = "left";
    }

    // 6. Beginner Aids: Landmark Notes (G4 line 2 Treble, F3 line 4 Bass, Middle C4 dashed guide)
    if (beginnerAids) {
      ctx.save();
      ctx.font = `700 ${isFullMode ? 10 : 8}px -apple-system, sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";

      const g4Y = trebleBottomY - lineSpacing;
      const f3Y = bassBottomY - lineSpacing * 3;
      const c4Y = (trebleBottomY + (bassBottomY - 4 * lineSpacing)) * 0.5;

      // Subtle dashed Middle C4 reference line between staves
      ctx.strokeStyle = theme.staffBarline;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(staffMarginLeft, c4Y);
      ctx.lineTo(width, c4Y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Highlight G4 & F3 landmark lines clearly
      ctx.strokeStyle = theme.rhGuideRgb ? `rgba(${theme.rhGuideRgb}, 0.42)` : theme.staffLineFull;
      ctx.beginPath();
      ctx.moveTo(staffMarginLeft, g4Y);
      ctx.lineTo(width, g4Y);
      ctx.stroke();

      ctx.strokeStyle = theme.lhGuideRgb ? `rgba(${theme.lhGuideRgb}, 0.42)` : theme.staffLineFull;
      ctx.beginPath();
      ctx.moveTo(staffMarginLeft, f3Y);
      ctx.lineTo(width, f3Y);
      ctx.stroke();

      const labelX = staffMarginLeft + 4;
      ctx.fillStyle = theme.rhWhiteHex;
      ctx.fillText("G4", labelX, g4Y - (isFullMode ? 7 : 5));
      ctx.fillStyle = theme.staffFingerText;
      ctx.fillText("C4", labelX, c4Y - (isFullMode ? 7 : 5));
      ctx.fillStyle = theme.lhWhiteHex;
      ctx.fillText("F3", labelX, f3Y - (isFullMode ? 7 : 5));
      ctx.restore();
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    notes: SongNote[],
    currentTime: number,
    width: number,
    height: number,
    activeTargetMidis?: Set<number>,
    bpm: number = 120,
    theme: AppTheme = THEMES.concert,
    beginnerAids: boolean = false,
    timeSignature: TimeSignature = { numerator: 4, denominator: 4 },
    abLoop: { start: number; end: number } | null = null
  ): void {
    const isFullMode = height > 180;
    if (isFullMode) {
      this.renderPageView(
        ctx,
        notes,
        currentTime,
        width,
        height,
        bpm,
        theme,
        beginnerAids,
        timeSignature,
        abLoop
      );
      return;
    }
    this.pageMeasureHits.length = 0;
    this.prevPageHit = null;
    this.nextPageHit = null;

    ctx.save();

    const beatSec = 60 / Math.max(40, Math.min(260, bpm || 120));
    const engraving = getCachedEngraving(notes, bpm);
    const keyFifths = engraving.key.fifths;
    const lineSpacing = height < 134 ? 6 : 6.5;
    const sigStepX = 5.5;
    const sigPad = keyFifths !== 0 ? Math.min(7, Math.abs(keyFifths)) * sigStepX : 0;
    const staffMarginLeft = 52 + sigPad;

    const staffHeightEach = 4 * lineSpacing;
    const gapBetweenStaves = height < 134 ? 18 : 22;
    const totalGrandHeight = staffHeightEach * 2 + gapBetweenStaves;
    const topY = Math.max(24, Math.round((height - totalGrandHeight) * 0.5));
    const trebleBottomY = topY + staffHeightEach;
    const bassBottomY = trebleBottomY + gapBetweenStaves + staffHeightEach;

    const dpr = typeof ctx.getTransform === "function" ? ctx.getTransform().a || 1 : 1;

    // 1. Pre-baked static staff background (1x drawImage blit)
    const bgCache = this.ensureBgCache(
      width,
      height,
      dpr,
      staffMarginLeft,
      lineSpacing,
      trebleBottomY,
      bassBottomY,
      isFullMode,
      theme,
      keyFifths,
      beginnerAids
    );
    if (bgCache) {
      ctx.drawImage(bgCache, 0, 0, width, height);
    } else {
      ctx.clearRect(0, 0, width, height);
      this.drawStaticStaff(
        ctx,
        width,
        height,
        staffMarginLeft,
        lineSpacing,
        trebleBottomY,
        bassBottomY,
        isFullMode,
        theme,
        keyFifths,
        beginnerAids
      );
    }

    const pixelsPerSecond = isFullMode ? 175 : 140;
    const playheadX = isFullMode ? staffMarginLeft + 90 : staffMarginLeft + 60;

    // Clip scrolling barlines, sustain ribbons, and notes to the staff area
    ctx.save();
    ctx.beginPath();
    ctx.rect(staffMarginLeft, 0, Math.max(0, width - staffMarginLeft), height);
    ctx.clip();

    // 2. Measure barlines anchored to first note (Full Sheet Music mode, or when Beginner Aids is active)
    if ((isFullMode || beginnerAids) && bpm > 0 && notes.length > 0) {
      const anchorTime = notes[0].startTime;
      const beatsPerMeasure = getMeasureBeats(timeSignature);
      const measureSec = beatSec * beatsPerMeasure;
      const minTime = currentTime + (staffMarginLeft - playheadX) / pixelsPerSecond;
      const maxTime = currentTime + (width - playheadX) / pixelsPerSecond;
      const firstBarIdx = Math.ceil((minTime - anchorTime) / measureSec);
      const trebleTopY = trebleBottomY - 4 * lineSpacing;

      ctx.strokeStyle = theme.staffBarline;
      ctx.lineWidth = 1;
      const barPadLeft = (isFullMode ? Math.max(6, lineSpacing * 0.48) : 4.5) + 6;
      for (let t = anchorTime + firstBarIdx * measureSec; t <= maxTime; t += measureSec) {
        if (t < anchorTime - 0.001) continue;
        const bx = playheadX + (t - currentTime) * pixelsPerSecond - barPadLeft;
        ctx.beginPath();
        ctx.moveTo(bx, trebleTopY);
        ctx.lineTo(bx, bassBottomY);
        ctx.stroke();

        // Beginner Aids: Subtle 1-2-3-4 beat subdivision grid inside each measure
        if (beginnerAids) {
          ctx.save();
          ctx.font = `700 ${isFullMode ? 9.5 : 8}px -apple-system, sans-serif`;
          ctx.textAlign = "center";
          ctx.fillStyle = theme.staffFingerText;
          ctx.globalAlpha = 0.72;
          ctx.fillText("1", bx + 6, trebleTopY - (isFullMode ? 7 : 5));
          for (let b = 1; b < Math.round(beatsPerMeasure); b++) {
            const subX = bx + b * beatSec * pixelsPerSecond;
            if (subX > width) break;
            if (subX >= staffMarginLeft) {
              ctx.globalAlpha = 0.28;
              ctx.beginPath();
              ctx.moveTo(subX, trebleTopY);
              ctx.lineTo(subX, bassBottomY);
              ctx.stroke();
              ctx.globalAlpha = 0.65;
              ctx.fillText(String(b + 1), subX + 6, trebleTopY - (isFullMode ? 7 : 5));
            }
          }
          ctx.restore();
        }
      }
    }

    // 3. Playhead cursor line
    const hasActiveTarget = Boolean(activeTargetMidis && activeTargetMidis.size > 0);
    const cursorColor = hasActiveTarget ? theme.staffPlayheadActive : theme.staffPlayheadIdle;

    ctx.strokeStyle = hasActiveTarget ? theme.staffPlayheadHaloActive : theme.staffPlayheadHaloIdle;
    ctx.lineWidth = hasActiveTarget ? 6 : 4;
    ctx.beginPath();
    ctx.moveTo(playheadX, 6);
    ctx.lineTo(playheadX, height - 6);
    ctx.stroke();

    ctx.strokeStyle = cursorColor;
    ctx.lineWidth = hasActiveTarget ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(playheadX, 6);
    ctx.lineTo(playheadX, height - 6);
    ctx.stroke();

    ctx.fillStyle = cursorColor;
    ctx.beginPath();
    ctx.moveTo(playheadX, 6);
    ctx.lineTo(playheadX - 4, 1.5);
    ctx.lineTo(playheadX + 4, 1.5);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(playheadX, height - 6);
    ctx.lineTo(playheadX - 4, height - 2);
    ctx.lineTo(playheadX + 4, height - 2);
    ctx.closePath();
    ctx.fill();

    // 4. Render Musical Notes on Grand Staff (O(log N) binary search windowing)
    const maxDur = getCachedMaxDuration(notes);
    const minStartTime = currentTime - maxDur + (staffMarginLeft - 20 - playheadX) / pixelsPerSecond;
    const startIdx = findFirstNoteIndex(notes, minStartTime);

    const headRx = isFullMode ? Math.max(6, lineSpacing * 0.48) : 4.5;
    const headRy = isFullMode ? Math.max(4.4, lineSpacing * 0.34) : 2.9;
    const stemLen = isFullMode ? Math.min(36, Math.max(22, lineSpacing * 2.6)) : 14;
    const ledgerHalfW = headRx + 3.5;
    const anchorTime = notes[0]?.startTime ?? 0;
    const bassTopY = bassBottomY - 4 * lineSpacing;

    type SliceNote = {
      index: number;
      note: SongNote;
      pos: StaffNotePosition;
      effLineOffset: number;
      noteY: number;
      accGlyph: string;
      noteLabel: string;
      isTarget: boolean;
      isPlayingNow: boolean;
      beats: number;
      isWhole: boolean;
      isHollow: boolean;
      isDotted: boolean;
      flagCount: number;
      offsetX: number;
    };

    type ChordSlice = {
      isLeft: boolean;
      startTime: number;
      baseX: number;
      notes: SliceNote[];
      stemUp: boolean;
      stemX: number;
      stemStartY: number;
      stemTipY: number;
      flagCount: number;
      isWhole: boolean;
      headColor: string;
      minOffsetX: number;
      maxOffsetX: number;
      beamGroupId: number;
    };

    const slices: ChordSlice[] = [];
    const sliceMap = { left: null as ChordSlice | null, right: null as ChordSlice | null };

    for (let i = startIdx; i < notes.length; i++) {
      const note = notes[i];
      const timeDiff = note.startTime - currentTime;
      const baseNoteX = playheadX + timeDiff * pixelsPerSecond;

      if (baseNoteX > width + 20) break;

      const tailEndX = baseNoteX + note.duration * pixelsPerSecond;
      if (tailEndX < staffMarginLeft - 20) continue;

      const isLeft = note.hand === "left";
      const pos = getCachedStaffPos(note.midiNumber, isLeft ? "bass" : "treble");
      const spelled = spellMidiWithKey(note.midiNumber, engraving.key);
      const effLineOffset = pos.clef === "treble" ? spelled.step - 2 : spelled.step + 10;
      const isPlayingNow = currentTime >= note.startTime - 0.06 && currentTime <= note.startTime + note.duration;
      const isTarget = isPlayingNow;

      const noteY =
        pos.clef === "treble"
          ? trebleBottomY - effLineOffset * (lineSpacing / 2)
          : bassBottomY - effLineOffset * (lineSpacing / 2);

      if (baseNoteX < staffMarginLeft - 12) continue;

      const beats = note.duration / beatSec;
      const isWhole = beats >= 3.5;
      const isHalf = !isWhole && beats >= 1.75;
      const isHollow = isWhole || isHalf;
      const isDotted =
        (beats >= 2.75 && beats < 3.5) ||
        (beats >= 1.35 && beats < 1.75);
      // Use 0.62 beat cutoff so slightly detached/staccato MIDI quarter notes (0.65-0.85 beats) stay clean 1/4 notes without stray 1/8 flags
      const flagCount = beats < 0.35 ? 2 : beats < 0.62 ? 1 : 0;

      const accStr = spelled.alter === 1 ? "#" : spelled.alter === -1 ? "b" : "";
      const noteLabel = `${NOTE_LETTERS[spelled.diatonic] ?? "C"}${accStr}${spelled.octave}`;

      const item: SliceNote = {
        index: i,
        note,
        pos,
        effLineOffset,
        noteY,
        accGlyph: engraving.glyphs[i] ?? "",
        noteLabel,
        isTarget,
        isPlayingNow,
        beats,
        isWhole,
        isHollow,
        isDotted,
        flagCount,
        offsetX: 0,
      };

      const prevSlice = isLeft ? sliceMap.left : sliceMap.right;
      if (prevSlice && Math.abs(note.startTime - prevSlice.startTime) <= 0.055) {
        prevSlice.notes.push(item);
      } else {
        const nextSlice: ChordSlice = {
          isLeft,
          startTime: note.startTime,
          baseX: baseNoteX,
          notes: [item],
          stemUp: true,
          stemX: baseNoteX,
          stemStartY: noteY,
          stemTipY: noteY,
          flagCount,
          isWhole,
          headColor: isLeft ? theme.lhWhiteHex : theme.rhWhiteHex,
          minOffsetX: 0,
          maxOffsetX: 0,
          beamGroupId: -1,
        };
        slices.push(nextSlice);
        if (isLeft) sliceMap.left = nextSlice;
        else sliceMap.right = nextSlice;
      }
    }

    // Pass 1: Compute chord geometry, alternating 2nd-interval offsets, and stem endpoints
    for (let s = 0; s < slices.length; s++) {
      const slice = slices[s];
      slice.notes.sort((a, b) => a.effLineOffset - b.effLineOffset);

      let minChordY = Infinity;
      let maxChordY = -Infinity;
      let minStep = Infinity;
      let maxStep = -Infinity;
      let anyTarget = false;
      let allWhole = true;
      let maxFlags = 0;

      for (let k = 0; k < slice.notes.length; k++) {
        const sn = slice.notes[k];
        if (sn.isTarget) anyTarget = true;
        if (!sn.isWhole) allWhole = false;
        if (sn.flagCount > maxFlags) maxFlags = sn.flagCount;
        // Keep LH stem inside Bass Clef even if a note in the slice is >= C4
        if (slice.isLeft && sn.note.midiNumber >= 60 && slice.notes.some((n) => n.note.midiNumber < 60)) {
          continue;
        }
        if (sn.noteY < minChordY) minChordY = sn.noteY;
        if (sn.noteY > maxChordY) maxChordY = sn.noteY;
        if (sn.effLineOffset < minStep) minStep = sn.effLineOffset;
        if (sn.effLineOffset > maxStep) maxStep = sn.effLineOffset;
      }
      if (!Number.isFinite(minChordY)) {
        minChordY = slice.notes[0].noteY;
        maxChordY = slice.notes[slice.notes.length - 1].noteY;
        minStep = slice.notes[0].effLineOffset;
        maxStep = slice.notes[slice.notes.length - 1].effLineOffset;
      }

      const distTop = maxStep - 4;
      const distBottom = 4 - minStep;
      const stemUp = distBottom > distTop;
      slice.stemUp = stemUp;
      slice.isWhole = allWhole;
      slice.flagCount = maxFlags;
      slice.headColor = anyTarget
        ? theme.staffTargetNoteHex
        : slice.isLeft
          ? theme.lhWhiteHex
          : theme.rhWhiteHex;

      // Alternating 2nd-interval collision: keep stem seated between colliding noteheads
      const shiftStep = headRx * 1.7;
      if (stemUp) {
        for (let k = 1; k < slice.notes.length; k++) {
          const prev = slice.notes[k - 1];
          const curr = slice.notes[k];
          if (curr.effLineOffset - prev.effLineOffset === 1 && prev.offsetX === 0) {
            curr.offsetX = shiftStep;
          }
        }
      } else {
        for (let k = slice.notes.length - 2; k >= 0; k--) {
          const upper = slice.notes[k + 1];
          const curr = slice.notes[k];
          if (upper.effLineOffset - curr.effLineOffset === 1 && upper.offsetX === 0) {
            curr.offsetX = -shiftStep;
          }
        }
      }

      let minOff = 0;
      let maxOff = 0;
      for (let k = 0; k < slice.notes.length; k++) {
        if (slice.notes[k].offsetX < minOff) minOff = slice.notes[k].offsetX;
        if (slice.notes[k].offsetX > maxOff) maxOff = slice.notes[k].offsetX;
      }
      slice.minOffsetX = minOff;
      slice.maxOffsetX = maxOff;

      const clampedMinY = slice.isLeft ? Math.max(minChordY, bassTopY - lineSpacing * 0.5) : minChordY;
      const clampedMaxY = !slice.isLeft ? Math.min(maxChordY, trebleBottomY + lineSpacing * 1.5) : maxChordY;
      const midLineY = slice.isLeft ? bassBottomY - 2 * lineSpacing : trebleBottomY - 2 * lineSpacing;
      // Shorten outer stem extension on chords so wide intervals (e.g. 1-octave LH chords) stay compact like printed scores
      const chordSpanSteps = maxStep - minStep;
      const outerStemExt =
        chordSpanSteps >= 5
          ? Math.max(12, lineSpacing * 1.45)
          : chordSpanSteps >= 3
            ? stemLen * 0.82
            : stemLen;
      let stemTipY = stemUp ? clampedMinY - outerStemExt : clampedMaxY + outerStemExt;
      if (stemUp && minStep <= -2 && stemTipY > midLineY) stemTipY = midLineY;
      if (!stemUp && maxStep >= 10 && stemTipY < midLineY) stemTipY = midLineY;
      if (slice.isLeft && stemUp) {
        stemTipY = Math.max(stemTipY, trebleBottomY + lineSpacing * 1.5);
      }

      slice.stemX = Math.round(stemUp ? slice.baseX + headRx - 1 : slice.baseX - headRx + 1) + 0.5;
      slice.stemStartY = stemUp ? clampedMaxY : clampedMinY;
      slice.stemTipY = stemTipY;
    }

    // Pass 2: Group consecutive same-hand, same-beat flagged slices into clean beam groups
    const beamGroups: ChordSlice[][] = [];
    for (const isLeft of [false, true]) {
      let currentGroup: ChordSlice[] = [];
      for (let s = 0; s < slices.length; s++) {
        const slice = slices[s];
        if (slice.isLeft !== isLeft) continue;
        if (slice.isWhole || slice.flagCount <= 0) {
          if (currentGroup.length >= 2) beamGroups.push(currentGroup);
          currentGroup = [];
          continue;
        }
        const prev = currentGroup[currentGroup.length - 1];
        const sameBeat =
          prev !== undefined &&
          Math.floor((slice.startTime - anchorTime + 0.01) / beatSec) ===
            Math.floor((prev.startTime - anchorTime + 0.01) / beatSec);
        const canJoin =
          prev !== undefined &&
          sameBeat &&
          prev.stemUp === slice.stemUp &&
          slice.startTime - prev.startTime > 0.04 &&
          slice.startTime - prev.startTime <= beatSec * 0.65 &&
          Math.abs(slice.stemTipY - prev.stemTipY) <= lineSpacing * 2.2;

        if (canJoin) {
          currentGroup.push(slice);
        } else {
          if (currentGroup.length >= 2) beamGroups.push(currentGroup);
          currentGroup = [slice];
        }
      }
      if (currentGroup.length >= 2) beamGroups.push(currentGroup);
    }

    // Align intermediate stem tips onto the group's beam line (gentle clamped slope)
    for (let g = 0; g < beamGroups.length; g++) {
      const grp = beamGroups[g];
      const first = grp[0];
      const last = grp[grp.length - 1];
      const dx = Math.max(1, last.stemX - first.stemX);
      const maxSlopeDy = Math.min(dx * 0.25, lineSpacing * 1.1);
      const rawDy = last.stemTipY - first.stemTipY;
      const clampedDy = Math.max(-maxSlopeDy, Math.min(maxSlopeDy, rawDy));
      const midTipY = (first.stemTipY + last.stemTipY) * 0.5;
      let startTipY = midTipY - clampedDy * 0.5;
      let endTipY = midTipY + clampedDy * 0.5;

      // Keep beam clear of every notehead in the group by at least stemLen * 0.72
      const minClear = stemLen * 0.72;
      for (let m = 0; m < grp.length; m++) {
        const sl = grp[m];
        const t = (sl.stemX - first.stemX) / dx;
        const lineY = startTipY + (endTipY - startTipY) * t;
        const limitY = sl.stemUp
          ? sl.notes[sl.notes.length - 1].noteY - minClear
          : sl.notes[0].noteY + minClear;
        if (sl.stemUp && lineY > limitY) {
          const shift = lineY - limitY;
          startTipY -= shift;
          endTipY -= shift;
        } else if (!sl.stemUp && lineY < limitY) {
          const shift = limitY - lineY;
          startTipY += shift;
          endTipY += shift;
        }
      }
      if (first.isLeft && first.stemUp) {
        const floorY = trebleBottomY + lineSpacing * 1.5;
        startTipY = Math.max(startTipY, floorY);
        endTipY = Math.max(endTipY, floorY);
      }

      for (let m = 0; m < grp.length; m++) {
        const sl = grp[m];
        const t = (sl.stemX - first.stemX) / dx;
        sl.stemTipY = startTipY + (endTipY - startTipY) * t;
        sl.beamGroupId = g;
      }
    }

    // Pass 3: Render noteheads, ledger lines, dots, staggered accidentals, stems, and beams/flags
    const flushChordFingers = (chordX: number) => {
      if (this.rhChordFingers.length === 0 && this.lhChordFingers.length === 0) return;
      ctx.font = `700 ${isFullMode ? 11 : 8.5}px -apple-system, sans-serif`;
      ctx.textAlign = "center";

      if (this.rhChordFingers.length > 0) {
        // Sort ascending by pitch so lowest finger sits closest to top notehead, highest (e.g. 5) at top
        this.rhChordFingers.sort((a, b) => a.midi - b.midi);
        let minNoteY = Infinity;
        for (let k = 0; k < this.rhChordFingers.length; k++) {
          if (this.rhChordFingers[k].y < minNoteY) minNoteY = this.rhChordFingers[k].y;
        }
        const count = this.rhChordFingers.length;
        const clearStem = rhFingerStemUp && !rhFingerWhole;
        const baseOffset = count > 1
          ? (clearStem ? (isFullMode ? 16 : 11) : (isFullMode ? 12 : 9))
          : (clearStem ? (isFullMode ? stemLen + 4 : stemLen + 2) : (isFullMode ? 13 : 9));
        const idealGap = isFullMode ? 10 : 7.2;
        const topRoom = Math.max(4, minNoteY - baseOffset - 9);
        const gap = count > 1 ? Math.min(idealGap, Math.max(6.8, topRoom / (count - 1))) : idealGap;
        const bottomStackY = Math.max(9 + (count - 1) * gap, minNoteY - baseOffset);
        const fingerX = count > 1 ? chordX - 4 : chordX;

        for (let k = 0; k < count; k++) {
          const item = this.rhChordFingers[k];
          ctx.fillStyle = item.isTarget ? theme.staffFingerTargetText : theme.staffFingerText;
          ctx.fillText(String(item.finger), fingerX, bottomStackY - k * gap);
        }
        this.rhChordFingers.length = 0;
      }

      if (this.lhChordFingers.length > 0) {
        // Sort descending by pitch so thumb (1, highest LH note) sits closest to bottom notehead, pinky (5) at bottom
        this.lhChordFingers.sort((a, b) => b.midi - a.midi);
        let maxNoteY = -Infinity;
        for (let k = 0; k < this.lhChordFingers.length; k++) {
          if (this.lhChordFingers[k].y > maxNoteY) maxNoteY = this.lhChordFingers[k].y;
        }
        const count = this.lhChordFingers.length;
        const clearStem = !lhFingerStemUp && !lhFingerWhole;
        const baseOffset = count > 1
          ? (clearStem ? (isFullMode ? 18 : 12) : (isFullMode ? 14 : 10))
          : (clearStem ? (isFullMode ? stemLen + 7 : stemLen + 5) : (isFullMode ? 15 : 11));
        const idealGap = isFullMode ? 10 : 7.2;
        const botRoom = Math.max(4, height - 4 - (maxNoteY + baseOffset));
        const gap = count > 1 ? Math.min(idealGap, Math.max(6.8, botRoom / (count - 1))) : idealGap;
        const topStackY = Math.min(height - 4 - (count - 1) * gap, maxNoteY + baseOffset);

        for (let k = 0; k < count; k++) {
          const item = this.lhChordFingers[k];
          ctx.fillStyle = item.isTarget ? theme.staffFingerTargetText : theme.staffFingerText;
          ctx.fillText(String(item.finger), chordX, topStackY + k * gap);
        }
        this.lhChordFingers.length = 0;
      }
    };

    this.rhChordFingers.length = 0;
    this.lhChordFingers.length = 0;
    let chordGroupTime = -999;
    let chordGroupX = 0;
    let rhFingerStemUp = true;
    let rhFingerWhole = false;
    let lhFingerStemUp = true;
    let lhFingerWhole = false;
    let previewTimeRight = -1;
    let previewTimeLeft = -1;
    if (beginnerAids) {
      for (let s = 0; s < slices.length; s++) {
        const sl = slices[s];
        if (sl.startTime <= currentTime + 0.05 || sl.startTime > currentTime + 1.2) continue;
        if (sl.notes.some((n) => n.isTarget)) continue;
        if (sl.isLeft && previewTimeLeft < 0) previewTimeLeft = sl.startTime;
        if (!sl.isLeft && previewTimeRight < 0) previewTimeRight = sl.startTime;
        if (previewTimeLeft >= 0 && previewTimeRight >= 0) break;
      }
    }

    for (let s = 0; s < slices.length; s++) {
      const slice = slices[s];
      const dotX = slice.baseX + slice.maxOffsetX + headRx + 4.5;
      const isPreviewSlice =
        beginnerAids &&
        ((slice.isLeft && previewTimeLeft >= 0 && Math.abs(slice.startTime - previewTimeLeft) <= 0.035) ||
          (!slice.isLeft && previewTimeRight >= 0 && Math.abs(slice.startTime - previewTimeRight) <= 0.035));
      let lastLabelY = -Infinity;

      // Track placed accidentals top-to-bottom so close intervals stagger cleanly leftwards
      const placedAccSteps: { step: number; col: number }[] = [];
      const accColSpacing = isFullMode ? 9 : 7;

      for (let k = slice.notes.length - 1; k >= 0; k--) {
        const sn = slice.notes[k];
        const noteX = slice.baseX + sn.offsetX;
        const noteY = sn.noteY;
        const headColor = sn.isTarget
          ? theme.staffTargetNoteHex
          : slice.isLeft
            ? theme.lhWhiteHex
            : theme.rhWhiteHex;

        // Ledger lines
        if (sn.pos.ledgerLines.length > 0) {
          ctx.strokeStyle = theme.staffLedger;
          ctx.lineWidth = 1.2;
          for (const ledgerStep of sn.pos.ledgerLines) {
            const ledgerY =
              Math.round(
                sn.pos.clef === "treble"
                  ? trebleBottomY - (ledgerStep - 2) * (lineSpacing / 2)
                  : bassBottomY - (ledgerStep - -10) * (lineSpacing / 2)
              ) + 0.5;
            ctx.beginPath();
            ctx.moveTo(noteX - ledgerHalfW, ledgerY);
            ctx.lineTo(noteX + ledgerHalfW, ledgerY);
            ctx.stroke();
          }
        }

        // Active target halo (or soft next-note preview ring in Beginner Aids)
        if (sn.isTarget) {
          ctx.fillStyle = theme.staffTargetHalo;
          ctx.beginPath();
          ctx.arc(noteX, noteY, headRx + 4, 0, 2 * Math.PI);
          ctx.fill();
        } else if (isPreviewSlice) {
          ctx.save();
          ctx.globalAlpha = 0.48;
          ctx.strokeStyle = headColor;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(noteX, noteY, headRx + 3.5, 0, 2 * Math.PI);
          ctx.stroke();
          ctx.restore();
        }

        // Oval note head (wider un-tilted hollow oval for whole notes; tilted for half/quarter/8th/16th)
        ctx.beginPath();
        ctx.ellipse(
          noteX,
          noteY,
          sn.isWhole ? headRx * 1.15 : headRx,
          sn.isWhole ? headRy * 1.05 : headRy,
          sn.isWhole ? 0 : -0.3,
          0,
          2 * Math.PI
        );
        if (sn.isHollow) {
          ctx.fillStyle = isFullMode ? theme.staffBgFull : theme.staffBgCompact;
          ctx.fill();
          ctx.strokeStyle = headColor;
          ctx.lineWidth = sn.isWhole ? (isFullMode ? 2.2 : 1.7) : (isFullMode ? 1.8 : 1.4);
          ctx.stroke();
        } else {
          ctx.fillStyle = headColor;
          ctx.fill();
        }

        // Augmentation dot: offset into space above if note sits on a staff line, aligned past rightmost notehead
        if (sn.isDotted) {
          const isOnLine = Math.abs(sn.effLineOffset) % 2 === 0;
          const dotY = isOnLine ? noteY - lineSpacing * 0.35 : noteY;
          ctx.fillStyle = headColor;
          ctx.beginPath();
          ctx.arc(dotX, dotY, isFullMode ? 2.2 : 1.7, 0, Math.PI * 2);
          ctx.fill();
        }

        // Accidental (staggered horizontally when close intervals share a chord)
        if (sn.accGlyph) {
          let col = 0;
          for (let p = 0; p < placedAccSteps.length; p++) {
            if (Math.abs(placedAccSteps[p].step - sn.effLineOffset) < 4 && placedAccSteps[p].col >= col) {
              col = placedAccSteps[p].col + 1;
            }
          }
          placedAccSteps.push({ step: sn.effLineOffset, col });
          const accX = slice.baseX + slice.minOffsetX - headRx - (isFullMode ? Math.max(6, lineSpacing * 0.45) : 5) - col * accColSpacing;
          ctx.fillStyle = headColor;
          drawVectorAccidental(ctx, sn.accGlyph, accX, noteY, isFullMode ? Math.min(23, lineSpacing * 1.4) : 9.5);
        }

        // Beginner Aids: Note name + Key-Signature reminder label beside notehead (works in both Full & Compact modes)
        if (beginnerAids && noteX - playheadX < width * 0.65) {
          const minLabelGap = isFullMode ? Math.max(10, lineSpacing * 0.9) : 8.5;
          if (noteY - lastLabelY >= minLabelGap) {
            lastLabelY = noteY;
            ctx.save();
            ctx.font = `700 ${isFullMode ? 10 : 8}px -apple-system, sans-serif`;
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.globalAlpha = sn.isTarget || isPreviewSlice ? 0.98 : 0.82;
            ctx.fillStyle = headColor;
            const labelX = slice.baseX + slice.maxOffsetX + headRx + (sn.isDotted ? 9 : 4);
            ctx.fillText(sn.noteLabel, labelX, noteY);
            ctx.restore();
          }
        }

        // Fingering number (1-5): show for all visible notes from the start like standard pedagogical scores
        if (sn.note.finger) {
          if (Math.abs(sn.note.startTime - chordGroupTime) > 0.055) {
            flushChordFingers(chordGroupX);
            chordGroupTime = sn.note.startTime;
            chordGroupX = slice.baseX;
          }
          const entry = { midi: sn.note.midiNumber, finger: sn.note.finger, y: noteY, isTarget: sn.isTarget };
          if (slice.isLeft) {
            lhFingerStemUp = slice.stemUp;
            lhFingerWhole = slice.isWhole;
            this.lhChordFingers.push(entry);
          } else {
            rhFingerStemUp = slice.stemUp;
            rhFingerWhole = slice.isWhole;
            this.rhChordFingers.push(entry);
          }
        }
      }

      // Stem + individual flag (only when slice is NOT part of a beam group)
      if (!slice.isWhole) {
        ctx.strokeStyle = slice.headColor;
        ctx.lineWidth = isFullMode ? 1.6 : 1.2;
        ctx.beginPath();
        ctx.moveTo(slice.stemX, slice.stemStartY);
        ctx.lineTo(slice.stemX, slice.stemTipY);
        ctx.stroke();

        if (slice.beamGroupId === -1 && slice.flagCount > 0) {
          ctx.fillStyle = slice.headColor;
          for (let fl = 0; fl < slice.flagCount; fl++) {
            const fy = slice.stemUp ? slice.stemTipY + fl * 5.5 : slice.stemTipY - fl * 5.5;
            const dirY = slice.stemUp ? 1 : -1;
            ctx.beginPath();
            ctx.moveTo(slice.stemX, fy);
            ctx.bezierCurveTo(
              slice.stemX + 3,
              fy + 3 * dirY,
              slice.stemX + 9,
              fy + 6 * dirY,
              slice.stemX + 5.5,
              fy + 12 * dirY
            );
            ctx.bezierCurveTo(
              slice.stemX + 6.5,
              fy + 7.5 * dirY,
              slice.stemX + 2.5,
              fy + 5.5 * dirY,
              slice.stemX,
              fy + 3 * dirY
            );
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    }

    // Pass 4: Draw clean beams connecting each beam group (no stray flags on 1st note)
    for (let g = 0; g < beamGroups.length; g++) {
      const grp = beamGroups[g];
      const first = grp[0];
      const last = grp[grp.length - 1];
      const anyTarget = grp.some((sl) => sl.headColor === theme.staffTargetNoteHex);
      const beamColor = anyTarget
        ? theme.staffTargetNoteHex
        : first.isLeft
          ? theme.lhWhiteHex
          : theme.rhWhiteHex;

      ctx.save();
      ctx.strokeStyle = beamColor;
      ctx.lineWidth = isFullMode ? 3.2 : 2.4;
      ctx.lineCap = "butt";
      ctx.beginPath();
      ctx.moveTo(first.stemX, first.stemTipY);
      ctx.lineTo(last.stemX, last.stemTipY);
      ctx.stroke();

      // Secondary 16th-note beam segments + fractional half-beam stubs (e.g. 16th-8th-16th)
      const dy16 = first.stemUp ? 4.4 : -4.4;
      const slope = (last.stemTipY - first.stemTipY) / Math.max(1, last.stemX - first.stemX);
      for (let m = 0; m < grp.length; m++) {
        const curr = grp[m];
        if (curr.flagCount < 2) continue;
        const next = m + 1 < grp.length ? grp[m + 1] : null;
        const prev = m - 1 >= 0 ? grp[m - 1] : null;
        if (next && next.flagCount >= 2) {
          ctx.beginPath();
          ctx.moveTo(curr.stemX, curr.stemTipY + dy16);
          ctx.lineTo(next.stemX, next.stemTipY + dy16);
          ctx.stroke();
        } else if (!prev || prev.flagCount < 2) {
          // Isolated 16th inside an 8th/16th group: draw short inward half-beam stub
          const stubW = Math.min(9, (next ? next.stemX - curr.stemX : curr.stemX - prev!.stemX) * 0.38);
          const dirX = next ? 1 : -1;
          const endX = curr.stemX + dirX * stubW;
          const endY = curr.stemTipY + dirX * stubW * slope;
          ctx.beginPath();
          ctx.moveTo(curr.stemX, curr.stemTipY + dy16);
          ctx.lineTo(endX, endY + dy16);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    flushChordFingers(chordGroupX);

    ctx.restore();
    ctx.restore();
  }

  /**
   * Multi-System Grand Piano Page View (Pure Sheet Music mode):
   * Wraps measures into 2-3 Grand Staff systems per page with real time signatures,
   * measure numbers, beat-aligned spacing, rests, ties across barlines, and auto page-flip.
   */
  private renderPageView(
    ctx: CanvasRenderingContext2D,
    notes: SongNote[],
    currentTime: number,
    width: number,
    height: number,
    bpm: number,
    theme: AppTheme,
    beginnerAids: boolean,
    timeSignature: TimeSignature,
    abLoop: { start: number; end: number } | null = null
  ): void {
    ctx.save();
    this.pageMeasureHits.length = 0;
    this.prevPageHit = null;
    this.nextPageHit = null;
    ctx.fillStyle = theme.staffBgFull;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = theme.staffDivider;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, height - 1);
    ctx.lineTo(width, height - 1);
    ctx.stroke();

    const beatSec = 60 / Math.max(40, Math.min(260, bpm || 120));
    const beatsPerMeasure = getMeasureBeats(timeSignature);
    const measureSec = beatSec * beatsPerMeasure;
    const numStr = String(timeSignature.numerator || 4);
    const denStr = String(timeSignature.denominator || 4);

    const engraving = getCachedEngraving(notes, bpm);
    const keyFifths = engraving.key.fifths;
    const anchorTime = notes.length > 0 ? notes[0].startTime : 0;
    const measuresMap = partitionNotesIntoMeasures(notes, anchorTime, beatSec, beatsPerMeasure);

    let lastMeasureIdx = 0;
    for (const mKey of measuresMap.keys()) {
      if (mKey > lastMeasureIdx) lastMeasureIdx = mKey;
    }
    const totalMeasures = Math.max(1, lastMeasureIdx + 1);

    const systemsPerPage = height >= 520 ? 3 : height >= 350 ? 2 : 1;
    const measuresPerSystem = width >= 1060 ? 4 : width >= 700 ? 3 : 2;
    const lineSpacing = systemsPerPage >= 3 ? 9 : systemsPerPage === 2 ? 8.5 : 8;
    const staffHeightEach = 4 * lineSpacing;
    const gapBetweenStaves = Math.round(lineSpacing * 4.5);
    const grandHeight = staffHeightEach * 2 + gapBetweenStaves;
    const rowPadding = systemsPerPage >= 3 ? Math.max(24, (height - 36 - systemsPerPage * grandHeight) / (systemsPerPage + 1)) : 28;
    const topMargin = Math.max(22, Math.round((height - (systemsPerPage * grandHeight + (systemsPerPage - 1) * rowPadding)) * 0.5));

    const activeMeasure = Math.min(
      totalMeasures - 1,
      Math.max(0, Math.floor((currentTime - anchorTime + 0.01) / measureSec))
    );
    const activeSystem = Math.floor(activeMeasure / measuresPerSystem);
    const autoPageIdx = Math.floor(activeSystem / systemsPerPage);
    const totalPages = Math.max(1, Math.ceil(Math.ceil(totalMeasures / measuresPerSystem) / systemsPerPage));
    this.lastAutoPage = autoPageIdx;
    this.lastTotalPages = totalPages;
    const pageIdx = this.pageOverride !== null ? Math.min(totalPages - 1, Math.max(0, this.pageOverride)) : autoPageIdx;
    const pageStartSystem = pageIdx * systemsPerPage;

    // Page & Time Signature header badge + < > page nav buttons
    const pageFirstM = pageStartSystem * measuresPerSystem + 1;
    const pageLastM = Math.min(totalMeasures, (pageStartSystem + systemsPerPage) * measuresPerSystem);
    const navRightX = width - 20;
    const nextBtnW = 20;
    const prevBtnW = 20;
    const btnY = 4;
    const btnH = 18;
    if (totalPages > 1) {
      const nextX = navRightX - nextBtnW;
      const prevX = nextX - prevBtnW - 4;
      this.prevPageHit = { x: prevX, y: btnY, w: prevBtnW, h: btnH };
      this.nextPageHit = { x: nextX, y: btnY, w: nextBtnW, h: btnH };

      ctx.save();
      ctx.fillStyle = theme.staffBandFill;
      ctx.strokeStyle = theme.staffBarline;
      ctx.lineWidth = 1;
      ctx.fillRect(prevX, btnY, prevBtnW, btnH);
      ctx.strokeRect(prevX, btnY, prevBtnW, btnH);
      ctx.fillRect(nextX, btnY, nextBtnW, btnH);
      ctx.strokeRect(nextX, btnY, nextBtnW, btnH);

      ctx.font = `700 11px -apple-system, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = pageIdx > 0 ? theme.rhWhiteHex : theme.staffBarline;
      ctx.fillText("‹", prevX + prevBtnW * 0.5, btnY + btnH * 0.5);
      ctx.fillStyle = pageIdx < totalPages - 1 ? theme.rhWhiteHex : theme.staffBarline;
      ctx.fillText("›", nextX + nextBtnW * 0.5, btnY + btnH * 0.5);
      ctx.restore();
    }

    ctx.fillStyle = theme.staffFingerText;
    ctx.font = `600 11px -apple-system, sans-serif`;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(
      `Bars ${pageFirstM}–${pageLastM}  •  ${numStr}/${denStr}  •  Page ${pageIdx + 1}/${totalPages}`,
      totalPages > 1 ? navRightX - 52 : navRightX,
      13
    );
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";

    const headRx = Math.max(4.6, lineSpacing * 0.48);
    const headRy = Math.max(3.2, lineSpacing * 0.34);
    const stemLen = Math.max(18, lineSpacing * 2.5);
    const ledgerHalfW = headRx + 3;

    const sysLeftX = 28;
    const sysRightX = width - 20;
    const sigCount = Math.min(7, Math.abs(keyFifths));
    const sigStepX = lineSpacing * 0.85;
    const clefX = sysLeftX + 7;
    const keyStartX = clefX + Math.max(20, Math.round(lineSpacing * 2.0));
    const headerContentOffset = keyStartX + sigCount * sigStepX + (pageStartSystem === 0 ? Math.round(lineSpacing * 2.4) : 12);

    for (let row = 0; row < systemsPerPage; row++) {
      const sysIdx = pageStartSystem + row;
      const firstMeasureInSys = sysIdx * measuresPerSystem;
      if (firstMeasureInSys >= totalMeasures) break;

      const trebleTopY = topMargin + row * (grandHeight + rowPadding);
      const trebleBottomY = trebleTopY + staffHeightEach;
      const bassTopY = trebleBottomY + gapBetweenStaves;
      const bassBottomY = bassTopY + staffHeightEach;

      // Subtle system band
      ctx.fillStyle = theme.staffBandFill;
      ctx.fillRect(sysLeftX - 10, trebleTopY - lineSpacing * 1.4, sysRightX - sysLeftX + 16, grandHeight + lineSpacing * 2.8);

      // System Barline & Brace
      ctx.strokeStyle = theme.staffBraceStroke;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sysLeftX, trebleTopY);
      ctx.lineTo(sysLeftX, bassBottomY);
      ctx.stroke();

      const midSysY = (trebleTopY + bassBottomY) * 0.5;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sysLeftX - 5, trebleTopY);
      ctx.quadraticCurveTo(sysLeftX - 15, (trebleTopY + midSysY) * 0.5, sysLeftX - 10, midSysY);
      ctx.quadraticCurveTo(sysLeftX - 15, (midSysY + bassBottomY) * 0.5, sysLeftX - 5, bassBottomY);
      ctx.stroke();

      // 5 Treble & 5 Bass lines
      ctx.strokeStyle = theme.staffLineFull;
      ctx.lineWidth = 1;
      for (let i = 0; i < 5; i++) {
        const ty = trebleBottomY - i * lineSpacing;
        ctx.beginPath();
        ctx.moveTo(sysLeftX, ty);
        ctx.lineTo(sysRightX, ty);
        ctx.stroke();

        const by = bassBottomY - i * lineSpacing;
        ctx.beginPath();
        ctx.moveTo(sysLeftX, by);
        ctx.lineTo(sysRightX, by);
        ctx.stroke();
      }

      // Clefs
      const clefFontSize = Math.round(lineSpacing * 2.6);
      ctx.fillStyle = theme.rhWhiteHex;
      ctx.font = `bold ${clefFontSize}px serif`;
      ctx.fillText("𝄞", clefX, trebleBottomY - lineSpacing * 0.8);
      ctx.fillStyle = theme.lhWhiteHex;
      ctx.fillText("𝄢", clefX, bassBottomY - lineSpacing * 0.8);

      // Key Signature
      if (sigCount > 0) {
        const sharpTreble = [8, 5, 9, 6, 3, 7, 4];
        const sharpBass = [6, 3, 7, 4, 1, 5, 2];
        const flatTreble = [4, 7, 3, 6, 2, 5, 1];
        const flatBass = [2, 5, 1, 4, 0, 3, -1];
        const glyph = keyFifths > 0 ? "♯" : "♭";
        const tOffsets = keyFifths > 0 ? sharpTreble : flatTreble;
        const bOffsets = keyFifths > 0 ? sharpBass : flatBass;
        const accSize = Math.min(18, lineSpacing * 1.45);
        for (let k = 0; k < sigCount; k++) {
          const kx = keyStartX + k * sigStepX;
          ctx.fillStyle = theme.rhWhiteHex;
          drawVectorAccidental(ctx, glyph, kx, trebleBottomY - tOffsets[k] * (lineSpacing / 2), accSize);
          ctx.fillStyle = theme.lhWhiteHex;
          drawVectorAccidental(ctx, glyph, kx, bassBottomY - bOffsets[k] * (lineSpacing / 2), accSize);
        }
      }

      // Real Time Signature on System 1 (or first row of page 1)
      const showTs = (sysIdx === 0 || row === 0) && typeof document !== "undefined";
      const contentStartX = showTs
        ? keyStartX + sigCount * sigStepX + Math.round(lineSpacing * 2.4)
        : headerContentOffset;
      if (showTs) {
        const tsX = keyStartX + sigCount * sigStepX + Math.round(lineSpacing * 0.85);
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        ctx.font = `700 ${Math.round(lineSpacing * 2.0)}px Georgia, serif`;
        const m = typeof ctx.measureText === "function" ? ctx.measureText(numStr) : null;
        const inkOffset =
          m && typeof m.actualBoundingBoxAscent === "number" && m.actualBoundingBoxAscent > 0
            ? (m.actualBoundingBoxAscent - (m.actualBoundingBoxDescent ?? 0)) * 0.5
            : lineSpacing * 0.62;
        ctx.fillStyle = theme.rhWhiteHex;
        ctx.fillText(numStr, tsX, trebleBottomY - lineSpacing * 3 + inkOffset);
        ctx.fillText(denStr, tsX, trebleBottomY - lineSpacing * 1 + inkOffset);
        ctx.fillStyle = theme.lhWhiteHex;
        ctx.fillText(numStr, tsX, bassBottomY - lineSpacing * 3 + inkOffset);
        ctx.fillText(denStr, tsX, bassBottomY - lineSpacing * 1 + inkOffset);
        ctx.textAlign = "left";
      }

      // Beginner Aids: Landmarks per system
      if (beginnerAids) {
        ctx.save();
        ctx.font = `700 8.5px -apple-system, sans-serif`;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        const g4Y = trebleBottomY - lineSpacing;
        const f3Y = bassBottomY - lineSpacing * 3;
        const c4Y = (trebleBottomY + bassTopY) * 0.5;
        if (typeof ctx.setLineDash === "function") ctx.setLineDash([4, 5]);
        ctx.strokeStyle = theme.staffBarline;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(contentStartX, c4Y);
        ctx.lineTo(sysRightX, c4Y);
        ctx.stroke();
        if (typeof ctx.setLineDash === "function") ctx.setLineDash([]);
        ctx.fillStyle = theme.rhWhiteHex;
        ctx.fillText("G4", contentStartX + 2, g4Y - 5);
        ctx.fillStyle = theme.staffFingerText;
        ctx.fillText("C4", contentStartX + 2, c4Y - 5);
        ctx.fillStyle = theme.lhWhiteHex;
        ctx.fillText("F3", contentStartX + 2, f3Y - 5);
        ctx.restore();
      }

      const usableSysW = Math.max(120, sysRightX - contentStartX);
      const barW = usableSysW / measuresPerSystem;
      const beatPadL = Math.max(14, headRx * 2.6);
      const beatPadR = Math.max(10, headRx * 1.8);
      const barUsableW = Math.max(30, barW - beatPadL - beatPadR);

      for (let col = 0; col < measuresPerSystem; col++) {
        const mIdx = firstMeasureInSys + col;
        if (mIdx >= totalMeasures) break;

        const barX = contentStartX + col * barW;
        const barRightX = barX + barW;
        const barStartTime = anchorTime + mIdx * measureSec;
        const barEndTime = barStartTime + measureSec;

        // Register clickable measure box
        this.pageMeasureHits.push({
          x: barX,
          y: trebleTopY - 12,
          w: barW,
          h: grandHeight + 24,
          startTime: barStartTime,
          measureIdx: mIdx,
        });

        // A-B Loop highlight
        const inAbLoop = abLoop !== null && barEndTime > abLoop.start + 0.05 && barStartTime < abLoop.end - 0.05;
        if (inAbLoop) {
          ctx.save();
          ctx.fillStyle = theme.staffPlayheadActive;
          ctx.globalAlpha = 0.09;
          ctx.fillRect(barX, trebleTopY - 2, barW, grandHeight + 4);
          ctx.globalAlpha = 0.65;
          ctx.fillRect(barX, trebleTopY - 2, barW, 2);
          ctx.restore();
        }

        // Measure number
        ctx.fillStyle = theme.staffFingerText;
        ctx.font = `600 9.5px -apple-system, sans-serif`;
        ctx.textAlign = "left";
        ctx.fillText(`M${mIdx + 1}`, barX + 3, trebleTopY - 6);

        // Chord Symbol detection on beat 1 (RH + LH combined)
        const bucket = measuresMap.get(mIdx) ?? { left: [], right: [] };
        const beat1Midis: number[] = [];
        for (const ev of bucket.left) {
          if (ev.startBeat < 1.0) beat1Midis.push(ev.note.midiNumber);
        }
        for (const ev of bucket.right) {
          if (ev.startBeat < 1.0) beat1Midis.push(ev.note.midiNumber);
        }
        const chordSym = detectChordSymbol(beat1Midis, keyFifths < 0);
        if (chordSym) {
          ctx.save();
          ctx.fillStyle = theme.rhWhiteHex;
          ctx.font = `700 10px -apple-system, sans-serif`;
          ctx.textAlign = "left";
          ctx.fillText(chordSym, barX + 26, trebleTopY - 6);
          ctx.restore();
        }

        // Active measure subtle tint + moving playhead cursor
        if (mIdx === activeMeasure) {
          ctx.fillStyle = theme.staffTargetHalo;
          ctx.save();
          ctx.globalAlpha = 0.14;
          ctx.fillRect(barX, trebleTopY, barW, grandHeight);
          ctx.restore();

          const frac = Math.max(0, Math.min(1, (currentTime - barStartTime) / measureSec));
          const px = barX + beatPadL + frac * barUsableW;
          ctx.strokeStyle = theme.staffPlayheadActive;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(px, trebleTopY - 8);
          ctx.lineTo(px, bassBottomY + 8);
          ctx.stroke();
        }

        // Beginner Aids: Beat grid 1..N
        if (beginnerAids) {
          ctx.save();
          ctx.strokeStyle = theme.staffBarline;
          ctx.lineWidth = 1;
          ctx.font = `600 8px -apple-system, sans-serif`;
          ctx.textAlign = "center";
          ctx.fillStyle = theme.staffFingerText;
          const totalB = Math.round(beatsPerMeasure);
          for (let b = 0; b < totalB; b++) {
            const subX = barX + beatPadL + (b / beatsPerMeasure) * barUsableW;
            if (b > 0) {
              ctx.globalAlpha = 0.25;
              ctx.beginPath();
              ctx.moveTo(subX, trebleTopY);
              ctx.lineTo(subX, bassBottomY);
              ctx.stroke();
            }
            ctx.globalAlpha = 0.6;
            ctx.fillText(String(b + 1), subX, trebleTopY - 5);
          }
          ctx.restore();
        }

        // Right Barline (double barline at end of song)
        ctx.strokeStyle = theme.staffBarline;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(barRightX, trebleTopY);
        ctx.lineTo(barRightX, bassBottomY);
        ctx.stroke();
        if (mIdx === totalMeasures - 1) {
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(barRightX - 4, trebleTopY);
          ctx.lineTo(barRightX - 4, bassBottomY);
          ctx.stroke();
        }

        // Render both hands inside measure mIdx
        for (const isLeft of [false, true]) {
          const handEvents = isLeft ? bucket.left : bucket.right;
          const staffBotY = isLeft ? bassBottomY : trebleBottomY;
          const handColor = isLeft ? theme.lhWhiteHex : theme.rhWhiteHex;

          // Draw rests for silent beat gaps
          const rests = computeMeasureRests(handEvents, beatsPerMeasure);
          for (const rest of rests) {
            const rx =
              rest.kind === "whole"
                ? barX + barW * 0.5
                : barX + beatPadL + ((rest.startBeat + rest.beats * 0.5) / beatsPerMeasure) * barUsableW;
            drawRestGlyph(ctx, rest.kind, rx, staffBotY, lineSpacing, handColor);
          }

          if (handEvents.length === 0) continue;

          // Group events into chord slices (<= 0.12 beats)
          const sorted = [...handEvents].sort(
            (a, b) => a.startBeat - b.startBeat || a.note.midiNumber - b.note.midiNumber
          );
          type PageSliceNote = {
            ev: MeasureNoteEvent;
            pos: StaffNotePosition;
            effLineOffset: number;
            noteY: number;
            accGlyph: string;
            noteLabel: string;
            isTarget: boolean;
            isWhole: boolean;
            isHollow: boolean;
            isDotted: boolean;
            flagCount: number;
            offsetX: number;
          };
          type PageSlice = {
            startBeat: number;
            baseX: number;
            notes: PageSliceNote[];
            stemUp: boolean;
            stemX: number;
            stemStartY: number;
            stemTipY: number;
            flagCount: number;
            isWhole: boolean;
            headColor: string;
            minOffsetX: number;
            maxOffsetX: number;
            beamGroupId: number;
          };

          const pSlices: PageSlice[] = [];
          for (const ev of sorted) {
            const pos = getCachedStaffPos(ev.note.midiNumber, isLeft ? "bass" : "treble");
            const spelled = spellMidiWithKey(ev.note.midiNumber, engraving.key);
            const effLineOffset = pos.clef === "treble" ? spelled.step - 2 : spelled.step + 10;
            const noteY =
              pos.clef === "treble"
                ? trebleBottomY - effLineOffset * (lineSpacing / 2)
                : bassBottomY - effLineOffset * (lineSpacing / 2);
            const isTarget =
              currentTime >= ev.note.startTime - 0.06 &&
              currentTime <= ev.note.startTime + ev.note.duration;
            const beats = ev.durationBeats;
            const isWhole = beats >= 3.5;
            const isHalf = !isWhole && beats >= 1.75;
            const isHollow = isWhole || isHalf;
            const isDotted = (beats >= 2.75 && beats < 3.5) || (beats >= 1.35 && beats < 1.75);
            const flagCount = beats < 0.35 ? 2 : beats < 0.62 ? 1 : 0;
            const accStr = spelled.alter === 1 ? "#" : spelled.alter === -1 ? "b" : "";
            const noteLabel = `${NOTE_LETTERS[spelled.diatonic] ?? "C"}${accStr}${spelled.octave}`;

            const item: PageSliceNote = {
              ev,
              pos,
              effLineOffset,
              noteY,
              accGlyph: ev.isTiedContinuation ? "" : (engraving.glyphs[ev.noteIndex] ?? ""),
              noteLabel,
              isTarget,
              isWhole,
              isHollow,
              isDotted,
              flagCount,
              offsetX: 0,
            };

            const prev = pSlices[pSlices.length - 1];
            if (prev && Math.abs(ev.startBeat - prev.startBeat) <= 0.12) {
              prev.notes.push(item);
            } else {
              const bx = barX + beatPadL + (ev.startBeat / beatsPerMeasure) * barUsableW;
              pSlices.push({
                startBeat: ev.startBeat,
                baseX: bx,
                notes: [item],
                stemUp: true,
                stemX: bx,
                stemStartY: noteY,
                stemTipY: noteY,
                flagCount,
                isWhole,
                headColor: handColor,
                minOffsetX: 0,
                maxOffsetX: 0,
                beamGroupId: -1,
              });
            }
          }

          // Geometry & stem calculation per slice
          for (const sl of pSlices) {
            sl.notes.sort((a, b) => a.effLineOffset - b.effLineOffset);
            let minY = Infinity;
            let maxY = -Infinity;
            let minStep = Infinity;
            let maxStep = -Infinity;
            let anyTarget = false;
            let allWhole = true;
            let maxFlags = 0;

            for (const sn of sl.notes) {
              if (sn.isTarget) anyTarget = true;
              if (!sn.isWhole) allWhole = false;
              if (sn.flagCount > maxFlags) maxFlags = sn.flagCount;
              if (sn.noteY < minY) minY = sn.noteY;
              if (sn.noteY > maxY) maxY = sn.noteY;
              if (sn.effLineOffset < minStep) minStep = sn.effLineOffset;
              if (sn.effLineOffset > maxStep) maxStep = sn.effLineOffset;
            }
            const distTop = maxStep - 4;
            const distBottom = 4 - minStep;
            const stemUp = distBottom > distTop;
            sl.stemUp = stemUp;
            sl.isWhole = allWhole;
            sl.flagCount = maxFlags;
            sl.headColor = anyTarget ? theme.staffTargetNoteHex : handColor;

            const shiftStep = headRx * 1.7;
            if (stemUp) {
              for (let k = 1; k < sl.notes.length; k++) {
                if (sl.notes[k].effLineOffset - sl.notes[k - 1].effLineOffset === 1 && sl.notes[k - 1].offsetX === 0) {
                  sl.notes[k].offsetX = shiftStep;
                }
              }
            } else {
              for (let k = sl.notes.length - 2; k >= 0; k--) {
                if (sl.notes[k + 1].effLineOffset - sl.notes[k].effLineOffset === 1 && sl.notes[k + 1].offsetX === 0) {
                  sl.notes[k].offsetX = -shiftStep;
                }
              }
            }
            let minOff = 0;
            let maxOff = 0;
            for (const sn of sl.notes) {
              if (sn.offsetX < minOff) minOff = sn.offsetX;
              if (sn.offsetX > maxOff) maxOff = sn.offsetX;
            }
            sl.minOffsetX = minOff;
            sl.maxOffsetX = maxOff;

            const chordSpan = maxStep - minStep;
            const outerExt = chordSpan >= 5 ? Math.max(10, lineSpacing * 1.45) : chordSpan >= 3 ? stemLen * 0.82 : stemLen;
            const clampedMinY = isLeft ? Math.max(minY, bassTopY - lineSpacing * 0.5) : minY;
            const clampedMaxY = !isLeft ? Math.min(maxY, trebleBottomY + lineSpacing * 1.5) : maxY;
            sl.stemX = Math.round(stemUp ? sl.baseX + headRx - 1 : sl.baseX - headRx + 1) + 0.5;
            sl.stemStartY = stemUp ? clampedMaxY : clampedMinY;
            let tipY = stemUp ? clampedMinY - outerExt : clampedMaxY + outerExt;
            if (isLeft && stemUp) tipY = Math.max(tipY, trebleBottomY + lineSpacing * 1.3);
            sl.stemTipY = tipY;
          }

          // Beat beaming inside measure
          const pBeams: PageSlice[][] = [];
          let curGrp: PageSlice[] = [];
          for (const sl of pSlices) {
            if (sl.isWhole || sl.flagCount <= 0) {
              if (curGrp.length >= 2) pBeams.push(curGrp);
              curGrp = [];
              continue;
            }
            const prev = curGrp[curGrp.length - 1];
            const sameBeat = prev !== undefined && Math.floor(sl.startBeat + 0.02) === Math.floor(prev.startBeat + 0.02);
            if (prev && sameBeat && prev.stemUp === sl.stemUp && sl.startBeat - prev.startBeat <= 0.65) {
              curGrp.push(sl);
            } else {
              if (curGrp.length >= 2) pBeams.push(curGrp);
              curGrp = [sl];
            }
          }
          if (curGrp.length >= 2) pBeams.push(curGrp);

          for (let g = 0; g < pBeams.length; g++) {
            const grp = pBeams[g];
            const first = grp[0];
            const last = grp[grp.length - 1];
            const dx = Math.max(1, last.stemX - first.stemX);
            const maxDy = Math.min(dx * 0.25, lineSpacing * 1.0);
            const rawDy = last.stemTipY - first.stemTipY;
            const cDy = Math.max(-maxDy, Math.min(maxDy, rawDy));
            const midY = (first.stemTipY + last.stemTipY) * 0.5;
            let sY = midY - cDy * 0.5;
            let eY = midY + cDy * 0.5;
            const minClear = stemLen * 0.7;
            for (const sl of grp) {
              const t = (sl.stemX - first.stemX) / dx;
              const ly = sY + (eY - sY) * t;
              const lim = sl.stemUp ? sl.notes[sl.notes.length - 1].noteY - minClear : sl.notes[0].noteY + minClear;
              if (sl.stemUp && ly > lim) {
                sY -= ly - lim;
                eY -= ly - lim;
              } else if (!sl.stemUp && ly < lim) {
                sY += lim - ly;
                eY += lim - ly;
              }
            }
            for (const sl of grp) {
              const t = (sl.stemX - first.stemX) / dx;
              sl.stemTipY = sY + (eY - sY) * t;
              sl.beamGroupId = g;
            }
          }

          // Render slices
          for (const sl of pSlices) {
            const dotX = sl.baseX + sl.maxOffsetX + headRx + 3.8;
            const placedAcc: { step: number; col: number }[] = [];
            const fingerStack: { midi: number; finger: number; y: number; isTarget: boolean }[] = [];
            let lastLabelY = -Infinity;

            for (let k = sl.notes.length - 1; k >= 0; k--) {
              const sn = sl.notes[k];
              const nx = sl.baseX + sn.offsetX;
              const ny = sn.noteY;
              const color = sn.isTarget ? theme.staffTargetNoteHex : handColor;

              if (sn.pos.ledgerLines.length > 0) {
                ctx.strokeStyle = theme.staffLedger;
                ctx.lineWidth = 1;
                for (const ls of sn.pos.ledgerLines) {
                  const ly =
                    Math.round(
                      sn.pos.clef === "treble"
                        ? trebleBottomY - (ls - 2) * (lineSpacing / 2)
                        : bassBottomY - (ls + 10) * (lineSpacing / 2)
                    ) + 0.5;
                  ctx.beginPath();
                  ctx.moveTo(nx - ledgerHalfW, ly);
                  ctx.lineTo(nx + ledgerHalfW, ly);
                  ctx.stroke();
                }
              }

              if (sn.isTarget) {
                ctx.fillStyle = theme.staffTargetHalo;
                ctx.beginPath();
                ctx.arc(nx, ny, headRx + 3.5, 0, Math.PI * 2);
                ctx.fill();
              }

              ctx.beginPath();
              ctx.ellipse(
                nx,
                ny,
                sn.isWhole ? headRx * 1.15 : headRx,
                sn.isWhole ? headRy * 1.05 : headRy,
                sn.isWhole ? 0 : -0.3,
                0,
                Math.PI * 2
              );
              if (sn.isHollow) {
                ctx.fillStyle = theme.staffBgFull;
                ctx.fill();
                ctx.strokeStyle = color;
                ctx.lineWidth = sn.isWhole ? 2 : 1.5;
                ctx.stroke();
              } else {
                ctx.fillStyle = color;
                ctx.fill();
              }

              if (sn.isDotted) {
                const onLine = Math.abs(sn.effLineOffset) % 2 === 0;
                ctx.fillStyle = color;
                ctx.beginPath();
                ctx.arc(dotX, onLine ? ny - lineSpacing * 0.35 : ny, 1.8, 0, Math.PI * 2);
                ctx.fill();
              }

              if (sn.accGlyph) {
                let colAcc = 0;
                for (const pa of placedAcc) {
                  if (Math.abs(pa.step - sn.effLineOffset) < 4 && pa.col >= colAcc) colAcc = pa.col + 1;
                }
                placedAcc.push({ step: sn.effLineOffset, col: colAcc });
                const ax = sl.baseX + sl.minOffsetX - headRx - 5 - colAcc * 7.5;
                ctx.fillStyle = color;
                drawVectorAccidental(ctx, sn.accGlyph, ax, ny, Math.min(18, lineSpacing * 1.4));
              }

              // Ties across barlines
              if (sn.ev.tiesOutToNextBar) {
                drawTieArc(ctx, nx + headRx, barRightX - 2, ny, !sl.stemUp, color);
              }
              if (sn.ev.isTiedContinuation) {
                drawTieArc(ctx, barX + 2, nx - headRx, ny, !sl.stemUp, color);
              }

              if (beginnerAids && ny - lastLabelY >= 8.5) {
                lastLabelY = ny;
                ctx.save();
                ctx.font = `700 8.5px -apple-system, sans-serif`;
                ctx.textAlign = "left";
                ctx.textBaseline = "middle";
                ctx.globalAlpha = 0.85;
                ctx.fillStyle = color;
                ctx.fillText(sn.noteLabel, sl.baseX + sl.maxOffsetX + headRx + (sn.isDotted ? 7 : 3), ny);
                ctx.restore();
              }

              if (sn.ev.note.finger && !sn.ev.isTiedContinuation) {
                fingerStack.push({ midi: sn.ev.note.midiNumber, finger: sn.ev.note.finger, y: ny, isTarget: sn.isTarget });
              }
            }

            // Stem + single flag
            if (!sl.isWhole) {
              ctx.strokeStyle = sl.headColor;
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.moveTo(sl.stemX, sl.stemStartY);
              ctx.lineTo(sl.stemX, sl.stemTipY);
              ctx.stroke();

              if (sl.beamGroupId === -1 && sl.flagCount > 0) {
                const dirY = sl.stemUp ? 1 : -1;
                ctx.strokeStyle = sl.headColor;
                ctx.lineWidth = 1.6;
                for (let fl = 0; fl < sl.flagCount; fl++) {
                  const fy = sl.stemTipY + fl * 4.5 * dirY;
                  ctx.beginPath();
                  ctx.moveTo(sl.stemX, fy);
                  ctx.quadraticCurveTo(sl.stemX + 6, fy + 4 * dirY, sl.stemX + 4, fy + 10 * dirY);
                  ctx.stroke();
                }
              }
            }

            // Fingering stack (clamped inside canvas bounds)
            if (fingerStack.length > 0) {
              ctx.font = `700 9.5px -apple-system, sans-serif`;
              ctx.textAlign = "center";
              const count = fingerStack.length;
              if (!isLeft) {
                fingerStack.sort((a, b) => a.midi - b.midi);
                let minY = Infinity;
                for (const fs of fingerStack) if (fs.y < minY) minY = fs.y;
                const clearStem = sl.stemUp && !sl.isWhole;
                const baseOff = count > 1 ? (clearStem ? 13 : 10) : (clearStem ? stemLen + 3 : 11);
                const gap = 8.5;
                const bottomY = Math.max(8 + (count - 1) * gap, minY - baseOff);
                for (let fIdx = 0; fIdx < count; fIdx++) {
                  const fs = fingerStack[fIdx];
                  ctx.fillStyle = fs.isTarget ? theme.staffFingerTargetText : theme.staffFingerText;
                  ctx.fillText(String(fs.finger), sl.baseX, bottomY - fIdx * gap);
                }
              } else {
                fingerStack.sort((a, b) => b.midi - a.midi);
                let maxY = -Infinity;
                for (const fs of fingerStack) if (fs.y > maxY) maxY = fs.y;
                const clearStem = !sl.stemUp && !sl.isWhole;
                const baseOff = count > 1 ? (clearStem ? 14 : 11) : (clearStem ? stemLen + 5 : 12);
                const gap = 8.5;
                const topY = Math.min(height - 3 - (count - 1) * gap, maxY + baseOff);
                for (let fIdx = 0; fIdx < count; fIdx++) {
                  const fs = fingerStack[fIdx];
                  ctx.fillStyle = fs.isTarget ? theme.staffFingerTargetText : theme.staffFingerText;
                  ctx.fillText(String(fs.finger), sl.baseX, topY + fIdx * gap);
                }
              }
            }
          }

          // Render beams for hand in measure mIdx
          for (const grp of pBeams) {
            const first = grp[0];
            const last = grp[grp.length - 1];
            const anyTarget = grp.some((sl) => sl.headColor === theme.staffTargetNoteHex);
            ctx.save();
            ctx.strokeStyle = anyTarget ? theme.staffTargetNoteHex : handColor;
            ctx.lineWidth = 2.8;
            ctx.lineCap = "butt";
            ctx.beginPath();
            ctx.moveTo(first.stemX, first.stemTipY);
            ctx.lineTo(last.stemX, last.stemTipY);
            ctx.stroke();

            const dy16 = first.stemUp ? 4 : -4;
            const slope = (last.stemTipY - first.stemTipY) / Math.max(1, last.stemX - first.stemX);
            for (let m = 0; m < grp.length; m++) {
              const curr = grp[m];
              if (curr.flagCount < 2) continue;
              const next = m + 1 < grp.length ? grp[m + 1] : null;
              const prev = m - 1 >= 0 ? grp[m - 1] : null;
              if (next && next.flagCount >= 2) {
                ctx.beginPath();
                ctx.moveTo(curr.stemX, curr.stemTipY + dy16);
                ctx.lineTo(next.stemX, next.stemTipY + dy16);
                ctx.stroke();
              } else if (!prev || prev.flagCount < 2) {
                const stubW = Math.min(8, (next ? next.stemX - curr.stemX : curr.stemX - prev!.stemX) * 0.38);
                const dirX = next ? 1 : -1;
                ctx.beginPath();
                ctx.moveTo(curr.stemX, curr.stemTipY + dy16);
                ctx.lineTo(curr.stemX + dirX * stubW, curr.stemTipY + dirX * stubW * slope + dy16);
                ctx.stroke();
              }
            }
            ctx.restore();
          }
        }
      }
    }

    ctx.restore();
  }
}
