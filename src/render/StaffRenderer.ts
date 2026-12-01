import type { SongNote } from "../song/types";
import { midiToStaffPosition, type StaffNotePosition } from "./StaffMath";
import { findFirstNoteIndex, getCachedMaxDuration } from "./noteWindow";
import { THEMES, type AppTheme } from "./themes";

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

  private ensureBgCache(
    width: number,
    height: number,
    dpr: number,
    staffMarginLeft: number,
    lineSpacing: number,
    trebleBottomY: number,
    bassBottomY: number,
    isFullMode: boolean,
    theme: AppTheme
  ): HTMLCanvasElement | null {
    if (typeof document === "undefined") return null;

    const key = `${width}x${height}x${dpr}x${isFullMode ? 1 : 0}x${theme.id}`;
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
      theme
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
    theme: AppTheme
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

    // Grand Staff left vertical barline & brace
    ctx.strokeStyle = theme.staffBraceStroke;
    ctx.lineWidth = isFullMode ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(staffMarginLeft, trebleTopY);
    ctx.lineTo(staffMarginLeft, bassBottomY);
    ctx.stroke();

    if (isFullMode) {
      ctx.strokeStyle = theme.staffBraceStroke;
      ctx.lineWidth = 2;
      const midY = (trebleTopY + bassBottomY) * 0.5;
      ctx.beginPath();
      ctx.moveTo(staffMarginLeft - 8, trebleTopY);
      ctx.quadraticCurveTo(staffMarginLeft - 20, (trebleTopY + midY) * 0.5, staffMarginLeft - 14, midY);
      ctx.quadraticCurveTo(staffMarginLeft - 20, (midY + bassBottomY) * 0.5, staffMarginLeft - 8, bassBottomY);
      ctx.stroke();
    }

    // Clef symbols & hand badges
    const clefFontSize = isFullMode ? Math.round(lineSpacing * 2.6) : 13;
    const labelFontSize = isFullMode ? 11 : 10;

    ctx.fillStyle = theme.rhWhiteHex;
    ctx.font = `bold ${clefFontSize}px serif`;
    ctx.fillText("𝄞", isFullMode ? 24 : 20, trebleBottomY - lineSpacing * 0.8);
    ctx.font = `700 ${labelFontSize}px -apple-system, sans-serif`;
    ctx.fillText("RH", isFullMode ? 54 : 38, trebleBottomY - lineSpacing * 1.4);

    ctx.fillStyle = theme.lhWhiteHex;
    ctx.font = `bold ${clefFontSize}px serif`;
    ctx.fillText("𝄢", isFullMode ? 24 : 20, bassBottomY - lineSpacing * 0.8);
    ctx.font = `700 ${labelFontSize}px -apple-system, sans-serif`;
    ctx.fillText("LH", isFullMode ? 54 : 38, bassBottomY - lineSpacing * 1.4);

    // 5 horizontal lines for Treble & Bass clefs
    ctx.strokeStyle = isFullMode ? theme.staffLineFull : theme.staffLineCompact;
    ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const ty = trebleBottomY - i * lineSpacing;
      ctx.beginPath();
      ctx.moveTo(staffMarginLeft, ty);
      ctx.lineTo(width, ty);
      ctx.stroke();

      const by = bassBottomY - i * lineSpacing;
      ctx.beginPath();
      ctx.moveTo(staffMarginLeft, by);
      ctx.lineTo(width, by);
      ctx.stroke();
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
    const lineSpacing = isFullMode
      ? Math.min(18, Math.max(10, Math.floor(height * 0.042)))
      : 7;
    const staffMarginLeft = isFullMode ? 96 : 70;

    let trebleBottomY: number;
    let bassBottomY: number;
    if (isFullMode) {
      const staffHeightEach = 4 * lineSpacing;
      const gapBetweenStaves = Math.max(36, lineSpacing * 3.8);
      const totalGrandHeight = staffHeightEach * 2 + gapBetweenStaves;
      const topY = Math.max(28, (height - totalGrandHeight) * 0.5);
      trebleBottomY = topY + staffHeightEach;
      bassBottomY = trebleBottomY + gapBetweenStaves + staffHeightEach;
    } else {
      trebleBottomY = 46;
      bassBottomY = 98;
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
      theme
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
    ctx.moveTo(playheadX, 4);
    ctx.lineTo(playheadX - 4, 0);
    ctx.lineTo(playheadX + 4, 0);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(playheadX, height - 4);
    ctx.lineTo(playheadX - 4, height);
    ctx.lineTo(playheadX + 4, height);
    ctx.closePath();
    ctx.fill();

    // 4. Render Musical Notes on Grand Staff (O(log N) binary search windowing)
    const maxDur = getCachedMaxDuration(notes);
    const minStartTime = currentTime - maxDur + (staffMarginLeft - 20 - playheadX) / pixelsPerSecond;
    const startIdx = findFirstNoteIndex(notes, minStartTime);

    const headRx = isFullMode ? Math.max(6, lineSpacing * 0.48) : 5.5;
    const headRy = isFullMode ? Math.max(4.5, lineSpacing * 0.35) : 4;
    const stemLen = isFullMode ? Math.max(24, lineSpacing * 2.4) : 18;
    const ledgerHalfW = headRx + 3.5;

    let lastRhFingerX = -999;
    let lastRhFingerY = -999;
    let lastLhFingerX = -999;
    let lastLhFingerY = -999;

    for (let i = startIdx; i < notes.length; i++) {
      const note = notes[i];
      const timeDiff = note.startTime - currentTime;
      const noteX = playheadX + timeDiff * pixelsPerSecond;

      if (noteX > width + 20) break;

      const tailEndX = noteX + note.duration * pixelsPerSecond;
      if (tailEndX < staffMarginLeft - 20) continue;

      const pos = getCachedStaffPos(note.midiNumber, note.hand === "left" ? "bass" : "treble");
      const isPlayingNow = currentTime >= note.startTime - 0.06 && currentTime <= note.startTime + note.duration;
      const isHeadAtPlayhead = Math.abs(timeDiff) <= 0.12;
      const isTarget = Boolean(activeTargetMidis?.has(note.midiNumber) && isHeadAtPlayhead);

      const noteY =
        pos.clef === "treble"
          ? trebleBottomY - pos.lineOffset * (lineSpacing / 2)
          : bassBottomY - pos.lineOffset * (lineSpacing / 2);

      const isLeft = note.hand === "left";
      const headColor = isTarget
        ? theme.staffTargetNoteHex
        : isLeft
          ? theme.lhWhiteHex
          : theme.rhWhiteHex;

      // Duration sustain ribbon in Full Sheet Music mode
      if (isFullMode && note.duration >= 0.35) {
        const ribbonW = Math.max(0, tailEndX - noteX - headRx);
        if (ribbonW > 2) {
          const handRgb = isLeft ? theme.lhGuideRgb : theme.rhGuideRgb;
          ctx.fillStyle = isPlayingNow
            ? theme.staffTargetHalo
            : `rgba(${handRgb}, 0.18)`;
          ctx.fillRect(noteX + headRx * 0.5, noteY - 2, ribbonW, 4);
        }
      }

      if (noteX < staffMarginLeft - 12) continue;

      // Ledger lines
      if (pos.ledgerLines.length > 0) {
        ctx.strokeStyle = theme.staffLedger;
        ctx.lineWidth = 1.2;
        for (const ledgerStep of pos.ledgerLines) {
          const ledgerY =
            pos.clef === "treble"
              ? trebleBottomY - (ledgerStep - 2) * (lineSpacing / 2)
              : bassBottomY - (ledgerStep - -10) * (lineSpacing / 2);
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

      // Tilted oval note head (hollow for half/whole notes >= 0.85s in full mode)
      const isHollow = isFullMode && note.duration >= 0.85;
      ctx.beginPath();
      ctx.ellipse(noteX, noteY, headRx, headRy, -0.3, 0, 2 * Math.PI);
      if (isHollow) {
        ctx.fillStyle = isFullMode ? theme.staffBgFull : theme.staffBgCompact;
        ctx.fill();
        ctx.strokeStyle = headColor;
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        ctx.fillStyle = headColor;
        ctx.fill();
      }

      // Accidental (# sharp)
      if (pos.isAccidental) {
        ctx.fillStyle = headColor;
        ctx.font = `bold ${isFullMode ? 13 : 10}px sans-serif`;
        ctx.fillText("♯", noteX - headRx - 8, noteY + 4);
      }

      // Note stem (skip for whole notes >= 1.7s in full mode)
      if (!(isFullMode && note.duration >= 1.7)) {
        ctx.strokeStyle = headColor;
        ctx.lineWidth = isFullMode ? 1.6 : 1.2;
        const stemUp = pos.lineOffset < 4;
        const stemX = stemUp ? noteX + headRx - 1 : noteX - headRx + 1;
        ctx.beginPath();
        ctx.moveTo(stemX, noteY);
        ctx.lineTo(stemX, stemUp ? noteY - stemLen : noteY + stemLen);
        ctx.stroke();
      }

      // Fingering number (1-5) above Treble notes / below Bass notes (avoid chord label overlap)
      if (note.finger) {
        ctx.fillStyle = isTarget ? theme.staffFingerTargetText : theme.staffFingerText;
        ctx.font = `700 ${isFullMode ? 11 : 9}px -apple-system, sans-serif`;
        ctx.textAlign = "center";
        const minGap = isFullMode ? 12 : 10;
        let fingerY = isLeft ? noteY + (isFullMode ? 20 : 14) : noteY - (isFullMode ? 14 : 10);
        if (isLeft) {
          if (Math.abs(noteX - lastLhFingerX) < 10 && fingerY <= lastLhFingerY + minGap) {
            fingerY = lastLhFingerY + minGap;
          }
          lastLhFingerX = noteX;
          lastLhFingerY = fingerY;
        } else {
          if (Math.abs(noteX - lastRhFingerX) < 10 && fingerY >= lastRhFingerY - minGap) {
            fingerY = lastRhFingerY - minGap;
          }
          lastRhFingerX = noteX;
          lastRhFingerY = fingerY;
        }
        ctx.fillText(String(note.finger), noteX, fingerY);
      }
    }

    ctx.restore();
    ctx.restore();
  }
}
