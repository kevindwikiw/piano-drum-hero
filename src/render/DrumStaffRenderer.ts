import type { SongNote } from "../song/types";
import { getDrumLaneByMidi } from "../drum/drumKit";
import { findFirstNoteIndex, getCachedMaxDuration } from "./noteWindow";
import { THEMES, type AppTheme } from "./themes";

/**
 * Renders standard 5-line Percussion Notation (neutral clef) with 'x' noteheads
 * for cymbals/hi-hat and solid oval noteheads for kick, snare, and toms.
 */
export class DrumStaffRenderer {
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
      ? Math.min(18, Math.max(10, Math.floor(height * 0.055)))
      : 12;
    const staffMarginLeft = isFullMode ? 96 : 70;
    const staffHeight = 4 * lineSpacing;
    const bottomY = Math.round(height * 0.5 + staffHeight * 0.5);
    const topY = bottomY - staffHeight;

    // Background
    ctx.fillStyle = isFullMode ? theme.staffBgFull : theme.staffBgCompact;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = theme.staffDivider;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, height - 1);
    ctx.lineTo(width, height - 1);
    ctx.stroke();

    // Percussion clef (two vertical bars) + DRUM label
    ctx.fillStyle = theme.staffBraceStroke;
    const clefX = isFullMode ? 32 : 24;
    const clefTop = topY + lineSpacing;
    const clefH = lineSpacing * 2;
    ctx.fillRect(clefX, clefTop, 3.5, clefH);
    ctx.fillRect(clefX + 7, clefTop, 3.5, clefH);

    ctx.fillStyle = theme.rhWhiteHex;
    ctx.font = `700 ${isFullMode ? 11 : 9.5}px -apple-system, sans-serif`;
    ctx.fillText("DRUM", isFullMode ? 52 : 40, bottomY - lineSpacing * 1.6);

    // 5 staff lines
    ctx.strokeStyle = isFullMode ? theme.staffLineFull : theme.staffLineCompact;
    ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const y = bottomY - i * lineSpacing;
      ctx.beginPath();
      ctx.moveTo(staffMarginLeft, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    const pixelsPerSecond = isFullMode ? 230 : 200;
    const playheadX = isFullMode ? staffMarginLeft + 90 : staffMarginLeft + 60;

    ctx.save();
    ctx.beginPath();
    ctx.rect(staffMarginLeft, 0, Math.max(0, width - staffMarginLeft), height);
    ctx.clip();

    // Measure barlines
    if (bpm > 0 && notes.length > 0) {
      const anchorTime = notes[0].startTime;
      const measureSec = (60 / bpm) * 4;
      const minTime = currentTime + (staffMarginLeft - playheadX) / pixelsPerSecond;
      const maxTime = currentTime + (width - playheadX) / pixelsPerSecond;
      const firstBarIdx = Math.ceil((minTime - anchorTime) / measureSec);
      ctx.strokeStyle = theme.staffBarline;
      ctx.lineWidth = 1;
      for (let t = anchorTime + firstBarIdx * measureSec; t <= maxTime; t += measureSec) {
        if (t < anchorTime - 0.001) continue;
        const bx = playheadX + (t - currentTime) * pixelsPerSecond;
        ctx.beginPath();
        ctx.moveTo(bx, topY);
        ctx.lineTo(bx, bottomY);
        ctx.stroke();
      }
    }

    // Playhead (matching Piano Staff halo + triangles)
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

    // Notes
    const maxDur = getCachedMaxDuration(notes);
    const minStartTime = currentTime - maxDur + (staffMarginLeft - 20 - playheadX) / pixelsPerSecond;
    const startIdx = findFirstNoteIndex(notes, minStartTime);
    const headRx = isFullMode ? Math.max(6.5, lineSpacing * 0.46) : 6.2;
    const headRy = isFullMode ? Math.max(4.8, lineSpacing * 0.34) : 4.5;

    for (let i = startIdx; i < notes.length; i++) {
      const note = notes[i];
      const timeDiff = note.startTime - currentTime;
      const noteX = playheadX + timeDiff * pixelsPerSecond;
      if (noteX > width + 20) break;
      if (noteX < staffMarginLeft - 12) continue;

      const lane = getDrumLaneByMidi(note.midiNumber);
      if (!lane) continue;

      const noteY = bottomY - lane.staffStep * (lineSpacing / 2);
      const isTarget = Boolean(activeTargetMidis?.has(note.midiNumber) && Math.abs(timeDiff) <= 0.12);
      const color = isTarget ? theme.staffTargetNoteHex : lane.colorHex;

      if (isTarget) {
        ctx.fillStyle = theme.staffTargetHalo;
        ctx.beginPath();
        ctx.arc(noteX, noteY, headRx + 4, 0, Math.PI * 2);
        ctx.fill();
      }

      if (lane.isCymbal) {
        // 'x' notehead for Hi-Hat, Crash, Ride
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        const r = headRx * 0.85;
        ctx.beginPath();
        ctx.moveTo(noteX - r, noteY - r);
        ctx.lineTo(noteX + r, noteY + r);
        ctx.moveTo(noteX + r, noteY - r);
        ctx.lineTo(noteX - r, noteY + r);
        ctx.stroke();
      } else {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(noteX, noteY, headRx, headRy, -0.28, 0, Math.PI * 2);
        ctx.fill();
      }

      // Stem
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      const stemUp = lane.staffStep >= 3;
      const stemX = stemUp ? noteX + headRx - 1 : noteX - headRx + 1;
      ctx.moveTo(stemX, noteY);
      ctx.lineTo(stemX, stemUp ? noteY - lineSpacing * 2.1 : noteY + lineSpacing * 2.1);
      ctx.stroke();
    }

    ctx.restore();
    ctx.restore();
  }
}
