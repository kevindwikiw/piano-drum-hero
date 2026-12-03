import { GUITAR_STRINGS, mapMidiToGuitarStringFret } from "../guitar/guitarKit";
import type { SongNote } from "../song/types";
import { findFirstNoteIndex, getCachedMaxDuration } from "./noteWindow";
import { THEMES, type AppTheme } from "./themes";

const FRET_COUNT = 12;
const INLAY_FRETS = new Set([3, 5, 7, 9, 12]);

interface GuitarBoardMetrics {
  neckLeft: number;
  neckRight: number;
  neckTop: number;
  neckBottom: number;
  boardW: number;
  boardH: number;
  fretW: number;
  rowH: number;
  soundholeX: number;
  soundholeY: number;
  soundholeR: number;
}

function getBoardMetrics(width: number, height: number): GuitarBoardMetrics {
  const neckLeft = Math.max(54, width * 0.06);
  const bodyZoneW = Math.min(220, width * 0.24);
  const neckRight = Math.max(neckLeft + 240, width - bodyZoneW);
  const neckTop = Math.max(56, height * 0.16);
  const neckBottom = Math.max(neckTop + 140, height - Math.max(40, height * 0.12));
  const boardW = neckRight - neckLeft;
  const boardH = neckBottom - neckTop;
  return {
    neckLeft,
    neckRight,
    neckTop,
    neckBottom,
    boardW,
    boardH,
    fretW: boardW / FRET_COUNT,
    rowH: boardH / GUITAR_STRINGS.length,
    soundholeX: neckRight + bodyZoneW * 0.52,
    soundholeY: (neckTop + neckBottom) * 0.5,
    soundholeR: Math.min(bodyZoneW * 0.36, boardH * 0.34),
  };
}

export function hitTestGuitarFretboard(
  x: number,
  y: number,
  width: number,
  height: number
): number | null {
  const m = getBoardMetrics(width, height);
  if (x < 0 || x > width || y < m.neckTop - 14 || y > m.neckBottom + 14) return null;

  const row = Math.min(5, Math.max(0, Math.floor((y - m.neckTop) / m.rowH)));
  const stringIndex = GUITAR_STRINGS.length - 1 - row;

  const fret =
    x < m.neckLeft || x > m.neckRight
      ? 0
      : Math.min(FRET_COUNT, Math.max(1, Math.floor(((x - m.neckLeft) / m.boardW) * FRET_COUNT) + 1));
  return GUITAR_STRINGS[stringIndex].openMidi + fret;
}

export class GuitarFretboardRenderer {
  private stringVib = new Float32Array(6);
  private soundholePulse = 0;
  private lastRenderMs = 0;

  public triggerStringHit(stringIndex: number): void {
    if (stringIndex >= 0 && stringIndex < 6) {
      this.stringVib[stringIndex] = 1.0;
      this.soundholePulse = Math.min(1, this.soundholePulse + 0.55);
    }
  }

  public hasActiveAnimations(): boolean {
    if (this.soundholePulse > 0.02) return true;
    for (let i = 0; i < 6; i++) {
      if (this.stringVib[i] > 0.02) return true;
    }
    return false;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    notes: SongNote[],
    currentTime: number,
    activeMidis: Set<number>,
    targetMidis: Set<number>,
    theme: AppTheme = THEMES.concert,
    targetStringMap?: Map<number, number>
  ): void {
    ctx.save();
    const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    const dt = this.lastRenderMs === 0 ? 0.016 : Math.min(0.05, Math.max(0.001, (nowMs - this.lastRenderMs) / 1000));
    this.lastRenderMs = nowMs;

    const vibDecay = dt * 3.4;
    for (let i = 0; i < 6; i++) {
      if (this.stringVib[i] > 0) this.stringVib[i] = Math.max(0, this.stringVib[i] - vibDecay);
    }
    if (this.soundholePulse > 0) {
      this.soundholePulse = Math.max(0, this.soundholePulse - dt * 4.0);
    }

    const m = getBoardMetrics(width, height);

    // 1. Theme-adaptive Acoustic/Electric Guitar body & stage background
    ctx.fillStyle = theme.stageBgHex;
    ctx.fillRect(0, 0, width, height);

    const isManuscript = theme.id === "manuscript";
    const isNeon = theme.id === "neon";
    const isStudio = theme.id === "studio";

    const bodyInner = isManuscript ? "#d9c29c" : isNeon ? "#181d36" : isStudio ? "#323842" : "#4a2c18";
    const bodyOuter = isManuscript ? "#bfa376" : isNeon ? "#0e1120" : isStudio ? "#232830" : "#2d1a0e";
    const neckTopC = isManuscript ? "#b58b59" : isNeon ? "#12172b" : isStudio ? "#272c34" : "#241813";
    const neckMidC = isManuscript ? "#c49b68" : isNeon ? "#171d36" : isStudio ? "#2f353e" : "#2e1f18";
    const neckBotC = isManuscript ? "#9e7545" : isNeon ? "#0e1224" : isStudio ? "#1f232a" : "#1e1410";
    const accentRgba = isNeon ? "0, 210, 211" : isManuscript ? "138, 34, 41" : isStudio ? "212, 135, 86" : "212, 168, 83";
    const fretTextColor = isManuscript ? "rgba(38, 31, 25, 0.72)" : "rgba(235, 214, 185, 0.55)";

    const bodyGrad = ctx.createRadialGradient(
      m.soundholeX,
      m.soundholeY,
      m.soundholeR * 0.4,
      m.soundholeX,
      m.soundholeY,
      Math.max(width - m.neckRight, m.boardH) * 0.85
    );
    bodyGrad.addColorStop(0, bodyInner);
    bodyGrad.addColorStop(0.65, bodyOuter);
    bodyGrad.addColorStop(1, theme.stageBgHex);
    ctx.fillStyle = bodyGrad;
    ctx.fillRect(m.neckRight - 10, 0, width - m.neckRight + 10, height);

    // Soundhole + rosette rings + acoustic hit ripple
    ctx.beginPath();
    ctx.arc(m.soundholeX, m.soundholeY, m.soundholeR, 0, Math.PI * 2);
    ctx.fillStyle = isManuscript ? "#2c2118" : "#0b0807";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = `rgba(${accentRgba}, 0.52)`;
    ctx.stroke();

    if (this.soundholePulse > 0.02) {
      ctx.beginPath();
      ctx.arc(m.soundholeX, m.soundholeY, m.soundholeR + (1 - this.soundholePulse) * 26, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${accentRgba}, ${0.55 * this.soundholePulse})`;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    // 2. Rosewood / Maple fretboard neck
    const neckGrad = ctx.createLinearGradient(0, m.neckTop, 0, m.neckBottom);
    neckGrad.addColorStop(0, neckTopC);
    neckGrad.addColorStop(0.5, neckMidC);
    neckGrad.addColorStop(1, neckBotC);
    ctx.fillStyle = neckGrad;
    ctx.fillRect(m.neckLeft, m.neckTop, m.boardW, m.boardH);

    // Ivory nut
    ctx.fillStyle = isManuscript ? "#faf6ee" : "#efe6d6";
    ctx.fillRect(m.neckLeft - 4, m.neckTop, 5, m.boardH);

    // Metallic fret wires + pearl inlays + fret numbers
    for (let f = 1; f <= FRET_COUNT; f++) {
      const fx = m.neckLeft + f * m.fretW;
      ctx.strokeStyle = isManuscript ? "rgba(48, 36, 22, 0.35)" : "rgba(226, 214, 194, 0.34)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(fx, m.neckTop);
      ctx.lineTo(fx, m.neckBottom);
      ctx.stroke();

      const cx = fx - m.fretW * 0.5;
      if (INLAY_FRETS.has(f)) {
        ctx.fillStyle = isManuscript ? "rgba(255, 250, 240, 0.55)" : "rgba(242, 232, 214, 0.22)";
        if (f === 12) {
          ctx.beginPath();
          ctx.arc(cx, m.neckTop + m.boardH * 0.3, 5.5, 0, Math.PI * 2);
          ctx.arc(cx, m.neckTop + m.boardH * 0.7, 5.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(cx, m.neckTop + m.boardH * 0.5, 5.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.fillStyle = fretTextColor;
      ctx.font = "600 11px -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(String(f), cx, m.neckBottom + 18);
    }

    // 3. 6 Strings stretching across fretboard + soundhole (with vibration animation!)
    for (let row = 0; row < GUITAR_STRINGS.length; row++) {
      const s = GUITAR_STRINGS[GUITAR_STRINGS.length - 1 - row];
      const baseY = m.neckTop + (row + 0.5) * m.rowH;
      const vib = this.stringVib[s.index];
      const offsetY = vib > 0.02 ? Math.sin(currentTime * 55 + s.index) * vib * 3.5 : 0;

      // String label badge
      ctx.fillStyle = s.colorHex;
      ctx.font = "700 12px -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(s.name, m.neckLeft * 0.45, baseY + 4);

      ctx.strokeStyle = vib > 0.1 ? s.colorHex : "rgba(232, 224, 212, 0.65)";
      ctx.lineWidth = 1.2 + (5 - s.index) * 0.45;
      ctx.beginPath();
      ctx.moveTo(m.neckLeft, baseY);
      ctx.quadraticCurveTo(m.soundholeX, baseY + offsetY * 2, width - 16, baseY);
      ctx.stroke();
    }

    // 4. Approaching Timing Rings (Guitar/Drum-style visual cue on upcoming notes within 1.2s)
    const maxDur = getCachedMaxDuration(notes);
    const startIdx = findFirstNoteIndex(notes, currentTime - maxDur);
    let activeChordLabel = "";
    for (let i = startIdx; i < notes.length; i++) {
      const note = notes[i];
      const timeDiff = note.startTime - currentTime;
      if (timeDiff > 1.2) break;
      if (timeDiff < -0.15) continue;
      if (note.chordName && Math.abs(timeDiff) <= 0.45) activeChordLabel = note.chordName;

      const mapped = mapMidiToGuitarStringFret(note.midiNumber, note.stringIndex);
      const row = GUITAR_STRINGS.length - 1 - mapped.stringIndex;
      const sy = m.neckTop + (row + 0.5) * m.rowH;
      const sx =
        mapped.fret === 0
          ? m.neckLeft - 14
          : m.neckLeft + (Math.min(FRET_COUNT, mapped.fret) - 0.5) * m.fretW;
      const s = GUITAR_STRINGS[mapped.stringIndex];

      if (timeDiff > 0) {
        const progress = Math.max(0, Math.min(1, timeDiff / 1.2));
        const ringR = 13 + progress * 24;
        ctx.beginPath();
        ctx.arc(sx, sy, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = s.colorHex;
        ctx.globalAlpha = 0.25 + (1 - progress) * 0.65;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    // 5. Chord / Mode Header Pill above Fretboard
    if (activeChordLabel) {
      ctx.fillStyle = "rgba(212, 168, 83, 0.18)";
      ctx.strokeStyle = "rgba(212, 168, 83, 0.55)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(m.neckLeft, 12, 150, 30, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#f2ebe1";
      ctx.font = "800 13px -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`STRUM: ${activeChordLabel}`, m.neckLeft + 75, 31.5);
    }

    // 6. Target & Active Fret Markers
    const drawMarker = (midi: number, isActive: boolean) => {
      const mapped = mapMidiToGuitarStringFret(midi, targetStringMap?.get(midi));
      const row = GUITAR_STRINGS.length - 1 - mapped.stringIndex;
      const sy = m.neckTop + (row + 0.5) * m.rowH;
      const sx =
        mapped.fret === 0
          ? m.neckLeft - 14
          : m.neckLeft + (Math.min(FRET_COUNT, mapped.fret) - 0.5) * m.fretW;
      const s = GUITAR_STRINGS[mapped.stringIndex];

      ctx.beginPath();
      ctx.arc(sx, sy, isActive ? 14 : 12.5, 0, Math.PI * 2);
      ctx.fillStyle = isActive ? "#ffffff" : s.colorHex;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = isActive ? s.colorHex : "#161311";
      ctx.stroke();

      ctx.fillStyle = "#161311";
      ctx.font = "800 11.5px -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(String(mapped.fret), sx, sy + 4);
    };

    for (const midi of targetMidis) {
      if (!activeMidis.has(midi)) drawMarker(midi, false);
    }
    for (const midi of activeMidis) {
      drawMarker(midi, true);
    }

    ctx.restore();
  }
}
