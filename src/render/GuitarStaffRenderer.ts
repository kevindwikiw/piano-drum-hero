import type { SongNote } from "../song/types";
import { GUITAR_STRINGS, mapMidiToGuitarStringFret } from "../guitar/guitarKit";
import { midiToStaffPosition } from "./StaffMath";
import { findFirstNoteIndex, getCachedMaxDuration } from "./noteWindow";
import { THEMES, type AppTheme } from "./themes";

/**
 * Renders standard Guitar Treble Clef Sheet Music (written 1 octave higher: +12 semitones)
 * with fret numbers and chord names above the staff.
 */
export class GuitarStaffRenderer {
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

    ctx.fillStyle = isFullMode ? theme.staffBgFull : theme.staffBgCompact;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = theme.staffDivider;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, height - 1);
    ctx.lineTo(width, height - 1);
    ctx.stroke();

    // Treble Clef (8vb) + GUITAR label
    ctx.fillStyle = theme.rhWhiteHex;
    ctx.font = `bold ${isFullMode ? Math.round(lineSpacing * 2.5) : 18}px serif`;
    ctx.fillText("𝄞", isFullMode ? 24 : 20, bottomY - lineSpacing * 0.7);
    ctx.font = `700 ${isFullMode ? 11 : 9.5}px -apple-system, sans-serif`;
    ctx.fillText("GTR", isFullMode ? 54 : 42, bottomY - lineSpacing * 1.4);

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

    // Notes (standard guitar notation sounds 1 octave lower, so written pitch = midi + 12)
    const maxDur = getCachedMaxDuration(notes);
    const minStartTime = currentTime - maxDur + (staffMarginLeft - 20 - playheadX) / pixelsPerSecond;
    const startIdx = findFirstNoteIndex(notes, minStartTime);
    const headRx = isFullMode ? Math.max(5.5, lineSpacing * 0.42) : 4.8;
    const headRy = isFullMode ? Math.max(4.0, lineSpacing * 0.30) : 3.3;

    let lastChordTime = -999;
    for (let i = startIdx; i < notes.length; i++) {
      const note = notes[i];
      const timeDiff = note.startTime - currentTime;
      const noteX = playheadX + timeDiff * pixelsPerSecond;
      if (noteX > width + 20) break;
      if (noteX < staffMarginLeft - 12) continue;

      const writtenMidi = Math.min(96, note.midiNumber + 12);
      const pos = midiToStaffPosition(writtenMidi, "treble");
      const noteY = bottomY - pos.lineOffset * (lineSpacing / 2);
      const mapped = mapMidiToGuitarStringFret(note.midiNumber, note.stringIndex);
      const isPlayingNow = currentTime >= note.startTime - 0.06 && currentTime <= note.startTime + note.duration;
      const color = isPlayingNow ? theme.staffTargetNoteHex : GUITAR_STRINGS[mapped.stringIndex].colorHex;

      // Chord name once per chord slice above staff
      if (note.chordName && Math.abs(note.startTime - lastChordTime) > 0.03) {
        lastChordTime = note.startTime;
        ctx.fillStyle = theme.staffTargetNoteHex;
        ctx.font = `800 ${isFullMode ? 12 : 10}px -apple-system, sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText(note.chordName, noteX, Math.max(12, topY - 10));
      }

      // Notehead
      ctx.beginPath();
      ctx.ellipse(noteX, noteY, headRx, headRy, -0.3, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();

      if (pos.isAccidental) {
        ctx.fillStyle = color;
        ctx.font = `bold ${isFullMode ? 12 : 9.5}px sans-serif`;
        ctx.textAlign = "left";
        ctx.fillText("♯", noteX - headRx - 8, noteY + 3.5);
      }

      // Stem (draw once per chord slice, or per single note)
      if (!note.chordName || Math.abs(note.startTime - lastChordTime) <= 0.001) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.4;
        const stemUp = pos.lineOffset < 4;
        const stemX = stemUp ? noteX + headRx - 1 : noteX - headRx + 1;
        ctx.beginPath();
        ctx.moveTo(stemX, noteY);
        ctx.lineTo(stemX, stemUp ? noteY - 18 : noteY + 18);
        ctx.stroke();
      }

      // Fret label under single notes (skip cluttered stacking on 5-string chords)
      if (!note.chordName) {
        ctx.fillStyle = theme.staffFingerText;
        ctx.font = `700 ${isFullMode ? 10 : 8.5}px -apple-system, sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText(String(mapped.fret), noteX, Math.min(height - 4, bottomY + 14));
      }
    }

    ctx.restore();
    ctx.restore();
  }
}
