import type { SongNote } from "../song/types";
import { midiToStaffPosition, type StaffNotePosition } from "./StaffMath";
import {
  computeVisibleAccidentals,
  detectKeySignature,
  spellMidiWithKey,
  type AccidentalGlyph,
  type KeySignature,
} from "./engraving";
import { findFirstNoteIndex, getCachedMaxDuration } from "./noteWindow";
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

export class StaffRenderer {
  private bgCacheCanvas: HTMLCanvasElement | null = null;
  private bgCacheKey = "";
  private rhChordFingers: { midi: number; finger: number; y: number; isTarget: boolean }[] = [];
  private lhChordFingers: { midi: number; finger: number; y: number; isTarget: boolean }[] = [];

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
    keyFifths: number = 0
  ): HTMLCanvasElement | null {
    if (typeof document === "undefined") return null;

    const key = `${width}x${height}x${dpr}x${isFullMode ? 1 : 0}x${theme.id}x${keyFifths}`;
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
    keyFifths: number = 0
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

    // 4. Key Signature (♯ or ♭) inside the staff lines after Clefs
    const sigCount = Math.min(7, Math.abs(keyFifths));
    const sigStepX = isFullMode ? lineSpacing * 0.85 : 5.5;
    const keyStartX = clefX + (isFullMode ? 24 : 16);
    if (sigCount > 0) {
      const sharpTreble = [8, 5, 9, 6, 3, 7, 4];
      const sharpBass = [6, 3, 7, 4, 1, 5, 2];
      const flatTreble = [4, 7, 3, 6, 2, 5, 1];
      const flatBass = [2, 5, 1, 4, 0, 3, -1];
      const glyph = keyFifths > 0 ? "♯" : "♭";
      const tOffsets = keyFifths > 0 ? sharpTreble : flatTreble;
      const bOffsets = keyFifths > 0 ? sharpBass : flatBass;
      ctx.font = `bold ${isFullMode ? Math.round(lineSpacing * 1.15) : 9.5}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let k = 0; k < sigCount; k++) {
        const kx = keyStartX + k * sigStepX;
        ctx.fillStyle = theme.rhWhiteHex;
        ctx.fillText(glyph, kx, trebleBottomY - tOffsets[k] * (lineSpacing / 2));
        ctx.fillStyle = theme.lhWhiteHex;
        ctx.fillText(glyph, kx, bassBottomY - bOffsets[k] * (lineSpacing / 2));
      }
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    }

    // 5. Time Signature (4/4) in Full Mode
    if (isFullMode && typeof document !== "undefined") {
      const tsX = keyStartX + sigCount * sigStepX + 8;
      ctx.fillStyle = theme.rhWhiteHex;
      ctx.textAlign = "center";
      ctx.font = `700 ${Math.round(lineSpacing * 1.8)}px Georgia, serif`;
      ctx.fillText("4", tsX, trebleBottomY - lineSpacing * 2.5);
      ctx.fillText("4", tsX, trebleBottomY - lineSpacing * 0.5);
      ctx.fillStyle = theme.lhWhiteHex;
      ctx.fillText("4", tsX, bassBottomY - lineSpacing * 2.5);
      ctx.fillText("4", tsX, bassBottomY - lineSpacing * 0.5);
      ctx.textAlign = "left";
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
    theme: AppTheme = THEMES.concert
  ): void {
    ctx.save();

    const isFullMode = height > 180;
    const beatSec = 60 / Math.max(40, Math.min(260, bpm || 120));
    const engraving = getCachedEngraving(notes, bpm);
    const keyFifths = engraving.key.fifths;
    const lineSpacing = isFullMode
      ? Math.min(18, Math.max(10, Math.floor(height * 0.042)))
      : height < 134
        ? 6
        : 6.5;
    const sigStepX = isFullMode ? lineSpacing * 0.85 : 5.5;
    const sigPad = keyFifths !== 0 ? Math.min(7, Math.abs(keyFifths)) * sigStepX : 0;
    const staffMarginLeft = (isFullMode ? 88 : 52) + sigPad;

    let trebleBottomY: number;
    let bassBottomY: number;
    if (isFullMode) {
      const staffHeightEach = 4 * lineSpacing;
      const gapBetweenStaves = Math.max(48, lineSpacing * 6.0);
      const totalGrandHeight = staffHeightEach * 2 + gapBetweenStaves;
      const topY = Math.max(34, (height - totalGrandHeight) * 0.5);
      trebleBottomY = topY + staffHeightEach;
      bassBottomY = trebleBottomY + gapBetweenStaves + staffHeightEach;
    } else {
      const staffHeightEach = 4 * lineSpacing;
      const gapBetweenStaves = height < 134 ? 18 : 22;
      const totalGrandHeight = staffHeightEach * 2 + gapBetweenStaves;
      const topY = Math.max(24, Math.round((height - totalGrandHeight) * 0.5));
      trebleBottomY = topY + staffHeightEach;
      bassBottomY = trebleBottomY + gapBetweenStaves + staffHeightEach;
    }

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
      keyFifths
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
        theme
      );
    }

    const pixelsPerSecond = isFullMode ? 175 : 140;
    const playheadX = isFullMode ? staffMarginLeft + 90 : staffMarginLeft + 60;

    // Clip scrolling barlines, sustain ribbons, and notes to the staff area
    ctx.save();
    ctx.beginPath();
    ctx.rect(staffMarginLeft, 0, Math.max(0, width - staffMarginLeft), height);
    ctx.clip();

    // 2. Measure barlines anchored to first note in Full Sheet Music mode
    if (isFullMode && bpm > 0 && notes.length > 0) {
      const anchorTime = notes[0].startTime;
      const measureSec = (60 / bpm) * 4;
      const minTime = currentTime + (staffMarginLeft - playheadX) / pixelsPerSecond;
      const maxTime = currentTime + (width - playheadX) / pixelsPerSecond;
      const firstBarIdx = Math.ceil((minTime - anchorTime) / measureSec);
      const trebleTopY = trebleBottomY - 4 * lineSpacing;

      ctx.strokeStyle = theme.staffBarline;
      ctx.lineWidth = 1;
      for (let t = anchorTime + firstBarIdx * measureSec; t <= maxTime; t += measureSec) {
        if (t < anchorTime - 0.001) continue;
        const bx = playheadX + (t - currentTime) * pixelsPerSecond;
        ctx.beginPath();
        ctx.moveTo(bx, trebleTopY);
        ctx.lineTo(bx, bassBottomY);
        ctx.stroke();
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
    type BeamInfo = { x: number; tipY: number; stemUp: boolean; time: number; flags: number } | null;
    let prevBeamRight = null as BeamInfo;
    let prevBeamLeft = null as BeamInfo;
    let lastStemTimeRight = -Infinity;
    let lastStemTimeLeft = -Infinity;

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
        const baseOffset = count > 1 ? (isFullMode ? 13 : 9) : (isFullMode ? stemLen + 5 : stemLen + 3);
        const idealGap = isFullMode ? 10 : 7.2;
        const topRoom = Math.max(4, minNoteY - baseOffset - 9);
        const gap = count > 1 ? Math.min(idealGap, Math.max(6.8, topRoom / (count - 1))) : idealGap;
        const bottomStackY = Math.max(9 + (count - 1) * gap, minNoteY - baseOffset);
        const fingerX = count > 1 ? chordX - 4 : chordX - 2;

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
        const baseOffset = count > 1 ? (isFullMode ? 17 : 11) : (isFullMode ? stemLen + 8 : stemLen + 6);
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

    let prevNoteTimeRight = -Infinity;
    let prevLineRight = -999;
    let prevNoteTimeLeft = -Infinity;
    let prevLineLeft = -999;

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

      // Notehead Collision (2nd interval): offset colliding notehead to the right of the stem
      let noteX = baseNoteX;
      if (isLeft) {
        if (Math.abs(note.startTime - prevNoteTimeLeft) <= 0.035 && Math.abs(effLineOffset - prevLineLeft) === 1) {
          noteX = baseNoteX + headRx * 1.7;
        }
        prevNoteTimeLeft = note.startTime;
        prevLineLeft = effLineOffset;
      } else {
        if (Math.abs(note.startTime - prevNoteTimeRight) <= 0.035 && Math.abs(effLineOffset - prevLineRight) === 1) {
          noteX = baseNoteX + headRx * 1.7;
        }
        prevNoteTimeRight = note.startTime;
        prevLineRight = effLineOffset;
      }

      const isPlayingNow = currentTime >= note.startTime - 0.06 && currentTime <= note.startTime + note.duration;
      const isTarget = isPlayingNow;

      const noteY =
        pos.clef === "treble"
          ? trebleBottomY - effLineOffset * (lineSpacing / 2)
          : bassBottomY - effLineOffset * (lineSpacing / 2);
      const headColor = isTarget
        ? theme.staffTargetNoteHex
        : isLeft
          ? theme.lhWhiteHex
          : theme.rhWhiteHex;

      // Duration sustain ribbon only for long held notes (>= 1.5s) in Full Sheet Music mode
      if (isFullMode && note.duration >= 1.5) {
        const ribbonW = Math.max(0, tailEndX - noteX - headRx);
        if (ribbonW > 4) {
          const handRgb = isLeft ? theme.lhGuideRgb : theme.rhGuideRgb;
          ctx.fillStyle = isPlayingNow
            ? theme.staffTargetHalo
            : `rgba(${handRgb}, 0.14)`;
          ctx.fillRect(noteX + headRx * 0.5, noteY - 1.5, ribbonW, 3);
        }
      }

      if (noteX < staffMarginLeft - 12) continue;

      // Ledger lines
      if (pos.ledgerLines.length > 0) {
        ctx.strokeStyle = theme.staffLedger;
        ctx.lineWidth = 1.2;
        for (const ledgerStep of pos.ledgerLines) {
          const ledgerY =
            Math.round(
              pos.clef === "treble"
                ? trebleBottomY - (ledgerStep - 2) * (lineSpacing / 2)
                : bassBottomY - (ledgerStep - -10) * (lineSpacing / 2)
            ) + 0.5;
          ctx.beginPath();
          ctx.moveTo(noteX - ledgerHalfW, ledgerY);
          ctx.lineTo(noteX + ledgerHalfW, ledgerY);
          ctx.stroke();
        }
      }

      // Active target halo
      if (isTarget) {
        ctx.fillStyle = theme.staffTargetHalo;
        ctx.beginPath();
        ctx.arc(noteX, noteY, headRx + 4, 0, 2 * Math.PI);
        ctx.fill();
      }

      // Standard rhythmic classification relative to song BPM
      const beats = note.duration / beatSec;
      const isWhole = beats >= 3.5;
      const isHalf = !isWhole && beats >= 1.75;
      const isHollow = isWhole || isHalf;
      const isDotted =
        (beats >= 2.75 && beats < 3.5) ||
        (beats >= 1.35 && beats < 1.75) ||
        (beats >= 0.65 && beats < 0.75);
      const flagCount = beats < 0.375 ? 2 : beats < 0.75 ? 1 : 0;

      // Tilted oval note head (hollow for half/whole notes)
      ctx.beginPath();
      ctx.ellipse(noteX, noteY, headRx, headRy, -0.3, 0, 2 * Math.PI);
      if (isHollow) {
        ctx.fillStyle = isFullMode ? theme.staffBgFull : theme.staffBgCompact;
        ctx.fill();
        ctx.strokeStyle = headColor;
        ctx.lineWidth = isFullMode ? 1.8 : 1.4;
        ctx.stroke();
      } else {
        ctx.fillStyle = headColor;
        ctx.fill();
      }

      // Augmentation dot (dotted half, dotted quarter, dotted eighth)
      if (isDotted) {
        ctx.fillStyle = headColor;
        ctx.beginPath();
        ctx.arc(noteX + headRx + 4.5, noteY - 1, isFullMode ? 2.2 : 1.7, 0, Math.PI * 2);
        ctx.fill();
      }

      // Accidental (bar-level state-tracked: ♯, ♭, or ♮ only when deviating from Key Signature)
      const accGlyph = engraving.glyphs[i] ?? "";
      if (accGlyph) {
        ctx.fillStyle = headColor;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `bold ${isFullMode ? 13 : 10}px sans-serif`;
        ctx.fillText(accGlyph, noteX - headRx - 6, noteY);
        ctx.textAlign = "left";
      }

      // Note stem + beaming / 8th-16th flags: draw ONCE per chord slice per hand
      const lastStemTime = isLeft ? lastStemTimeLeft : lastStemTimeRight;
      const isNewChordSlice = Math.abs(note.startTime - lastStemTime) > 0.035;
      if (!isWhole && isNewChordSlice) {
        if (isLeft) lastStemTimeLeft = note.startTime;
        else lastStemTimeRight = note.startTime;

        ctx.strokeStyle = headColor;
        ctx.lineWidth = isFullMode ? 1.6 : 1.2;
        let minChordY = noteY;
        let maxChordY = noteY;
        let minStep = effLineOffset;
        let maxStep = effLineOffset;
        for (let j = i + 1; j < notes.length && Math.abs(notes[j].startTime - note.startTime) <= 0.035; j++) {
          const nj = notes[j];
          if ((nj.hand === "left" || (!nj.hand && nj.midiNumber < 60)) !== isLeft) continue;
          if (isLeft && nj.midiNumber >= 60) continue; // Keep LH stem inside Bass Clef even if MIDI hand-tag includes >= C4
          const pj = getCachedStaffPos(nj.midiNumber, isLeft ? "bass" : "treble");
          const sj = spellMidiWithKey(nj.midiNumber, engraving.key);
          const stepJ = pj.clef === "treble" ? sj.step - 2 : sj.step + 10;
          const yj =
            pj.clef === "treble"
              ? trebleBottomY - stepJ * (lineSpacing / 2)
              : bassBottomY - stepJ * (lineSpacing / 2);
          if (yj < minChordY) minChordY = yj;
          if (yj > maxChordY) maxChordY = yj;
          if (stepJ < minStep) minStep = stepJ;
          if (stepJ > maxStep) maxStep = stepJ;
        }
        // Section 5: stem direction by furthest note from middle line (staffStep = 4)
        const distTop = maxStep - 4;
        const distBottom = 4 - minStep;
        const stemUp = distBottom > distTop;
        const stemX = Math.round(stemUp ? noteX + headRx - 1 : noteX - headRx + 1) + 0.5;
        const bassTopY = bassBottomY - 4 * lineSpacing;
        const clampedMinY = isLeft ? Math.max(minChordY, bassTopY - lineSpacing * 0.5) : minChordY;
        const clampedMaxY = !isLeft ? Math.min(maxChordY, trebleBottomY + lineSpacing * 1.5) : maxChordY;
        const stemStartY = stemUp ? clampedMaxY : clampedMinY;
        const midLineY = isLeft ? bassBottomY - 2 * lineSpacing : trebleBottomY - 2 * lineSpacing;
        let stemTipY = stemUp ? clampedMinY - stemLen : clampedMaxY + stemLen;
        if (stemUp && minStep <= -2 && stemTipY > midLineY) stemTipY = midLineY;
        if (!stemUp && maxStep >= 10 && stemTipY < midLineY) stemTipY = midLineY;
        if (isLeft && stemUp) {
          stemTipY = Math.max(stemTipY, trebleBottomY + lineSpacing * 1.5);
        }
        ctx.beginPath();
        ctx.moveTo(stemX, stemStartY);
        ctx.lineTo(stemX, stemTipY);
        ctx.stroke();

        const prevBeam: BeamInfo = isLeft ? (prevBeamLeft as BeamInfo) : (prevBeamRight as BeamInfo);
        const anchorTime = notes[0]?.startTime ?? 0;
        const sameBeat =
          prevBeam !== null &&
          Math.floor((note.startTime - anchorTime + 0.01) / beatSec) ===
            Math.floor((prevBeam.time - anchorTime + 0.01) / beatSec);
        const canBeam =
          flagCount > 0 &&
          prevBeam !== null &&
          sameBeat &&
          prevBeam.stemUp === stemUp &&
          note.startTime - prevBeam.time > 0.04 &&
          note.startTime - prevBeam.time <= beatSec * 0.65 &&
          Math.abs(stemTipY - prevBeam.tipY) <= 12;

        if (canBeam && prevBeam) {
          ctx.save();
          ctx.strokeStyle = headColor;
          ctx.lineWidth = isFullMode ? 3.2 : 2.4;
          ctx.beginPath();
          ctx.moveTo(prevBeam.x, prevBeam.tipY);
          ctx.lineTo(stemX, stemTipY);
          ctx.stroke();
          if (flagCount >= 2 && prevBeam.flags >= 2) {
            const dy = stemUp ? 4.2 : -4.2;
            ctx.beginPath();
            ctx.moveTo(prevBeam.x, prevBeam.tipY + dy);
            ctx.lineTo(stemX, stemTipY + dy);
            ctx.stroke();
          }
          ctx.restore();
        } else {
          ctx.fillStyle = headColor;
          for (let fl = 0; fl < flagCount; fl++) {
            const fy = stemUp ? stemTipY + fl * 5.5 : stemTipY - fl * 5.5;
            const dirY = stemUp ? 1 : -1;
            ctx.beginPath();
            ctx.moveTo(stemX, fy);
            ctx.bezierCurveTo(stemX + 3, fy + 3 * dirY, stemX + 9, fy + 6 * dirY, stemX + 5.5, fy + 12 * dirY);
            ctx.bezierCurveTo(stemX + 6.5, fy + 7.5 * dirY, stemX + 2.5, fy + 5.5 * dirY, stemX, fy + 3 * dirY);
            ctx.closePath();
            ctx.fill();
          }
        }

        const nextBeam: BeamInfo =
          flagCount > 0
            ? { x: stemX, tipY: stemTipY, stemUp, time: note.startTime, flags: flagCount }
            : null;
        if (isLeft) prevBeamLeft = nextBeam;
        else prevBeamRight = nextBeam;
      } else if (isWhole) {
        if (isLeft) prevBeamLeft = null;
        else prevBeamRight = null;
      }

      // Fingering number (1-5): show only for the active/playhead slice so upcoming bars stay clean in both modes
      const showFinger = isTarget || Math.abs(note.startTime - currentTime) <= 0.35;
      if (note.finger && showFinger) {
        if (Math.abs(note.startTime - chordGroupTime) > 0.035) {
          flushChordFingers(chordGroupX);
          chordGroupTime = note.startTime;
          chordGroupX = noteX;
        }
        const entry = { midi: note.midiNumber, finger: note.finger, y: noteY, isTarget };
        if (isLeft) {
          this.lhChordFingers.push(entry);
        } else {
          this.rhChordFingers.push(entry);
        }
      }
    }
    flushChordFingers(chordGroupX);

    ctx.restore();
    ctx.restore();
  }
}
