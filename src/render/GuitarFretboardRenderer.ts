import { GUITAR_STRINGS, mapMidiToGuitarStringFret } from "../guitar/guitarKit";
import { THEMES, type AppTheme } from "./themes";

const FRET_COUNT = 13; // 0 (open) through 12
const INLAY_FRETS = new Set([3, 5, 7, 9, 12]);

export function hitTestGuitarFretboard(
  x: number,
  y: number,
  width: number,
  height: number
): number | null {
  const padLeft = 42;
  const padRight = 14;
  const padY = 12;
  const boardW = Math.max(80, width - padLeft - padRight);
  const boardH = Math.max(60, height - padY * 2);
  if (x < 0 || x > width || y < padY || y > height - padY) return null;

  // Strings rendered top-to-bottom: e4 (index 5) at top -> E2 (index 0) at bottom
  const rowH = boardH / GUITAR_STRINGS.length;
  const row = Math.min(5, Math.max(0, Math.floor((y - padY) / rowH)));
  const stringIndex = GUITAR_STRINGS.length - 1 - row;

  const fret = x < padLeft ? 0 : Math.min(12, Math.max(1, Math.floor(((x - padLeft) / boardW) * 12) + 1));
  return GUITAR_STRINGS[stringIndex].openMidi + fret;
}

export class GuitarFretboardRenderer {
  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    activeMidis: Set<number>,
    targetMidis: Set<number>,
    theme: AppTheme = THEMES.concert,
    targetStringMap?: Map<number, number>
  ): void {
    ctx.save();
    ctx.fillStyle = theme.stageBgHex;
    ctx.fillRect(0, 0, width, height);

    const padLeft = 42;
    const padRight = 14;
    const padY = 12;
    const boardW = Math.max(80, width - padLeft - padRight);
    const boardH = Math.max(60, height - padY * 2);
    const fretW = boardW / 12;
    const rowH = boardH / GUITAR_STRINGS.length;

    // Rosewood/ebony fretboard background
    ctx.fillStyle = "#1c1512";
    ctx.fillRect(padLeft, padY, boardW, boardH);

    // Nut (fret 0 -> 1 divider)
    ctx.fillStyle = "#e8dfd0";
    ctx.fillRect(padLeft - 3, padY, 4, boardH);

    // Fret wires & inlay dots
    ctx.strokeStyle = "rgba(235, 214, 185, 0.24)";
    ctx.lineWidth = 1.5;
    for (let f = 1; f <= 12; f++) {
      const fx = padLeft + f * fretW;
      ctx.beginPath();
      ctx.moveTo(fx, padY);
      ctx.lineTo(fx, padY + boardH);
      ctx.stroke();

      if (INLAY_FRETS.has(f)) {
        const cx = fx - fretW * 0.5;
        ctx.fillStyle = "rgba(235, 214, 185, 0.16)";
        if (f === 12) {
          ctx.beginPath();
          ctx.arc(cx, padY + boardH * 0.3, 4, 0, Math.PI * 2);
          ctx.arc(cx, padY + boardH * 0.7, 4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(cx, padY + boardH * 0.5, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Fret numbers along bottom
    ctx.fillStyle = "rgba(235, 214, 185, 0.45)";
    ctx.font = "600 9.5px -apple-system, sans-serif";
    ctx.textAlign = "center";
    for (let f = 1; f <= 12; f++) {
      ctx.fillText(String(f), padLeft + (f - 0.5) * fretW, height - 2);
    }

    // 6 Strings (e4 at top, E2 at bottom)
    for (let row = 0; row < GUITAR_STRINGS.length; row++) {
      const s = GUITAR_STRINGS[GUITAR_STRINGS.length - 1 - row];
      const sy = padY + (row + 0.5) * rowH;

      // String label on left
      ctx.fillStyle = s.colorHex;
      ctx.font = "700 10.5px -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(s.name, padLeft * 0.45, sy + 3.5);

      // String wire (thicker for bass strings)
      ctx.strokeStyle = "rgba(230, 222, 210, 0.52)";
      ctx.lineWidth = 1 + (5 - s.index) * 0.35;
      ctx.beginPath();
      ctx.moveTo(padLeft, sy);
      ctx.lineTo(padLeft + boardW, sy);
      ctx.stroke();
    }

    // Draw target & active fret markers
    const drawMarker = (midi: number, isActive: boolean) => {
      const mapped = mapMidiToGuitarStringFret(midi, targetStringMap?.get(midi));
      const row = GUITAR_STRINGS.length - 1 - mapped.stringIndex;
      const sy = padY + (row + 0.5) * rowH;
      const sx =
        mapped.fret === 0
          ? padLeft - 11
          : padLeft + (Math.min(FRET_COUNT - 1, mapped.fret) - 0.5) * fretW;
      const s = GUITAR_STRINGS[mapped.stringIndex];

      ctx.beginPath();
      ctx.arc(sx, sy, isActive ? 10 : 9, 0, Math.PI * 2);
      ctx.fillStyle = isActive ? "#ffffff" : s.colorHex;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = isActive ? s.colorHex : "#161311";
      ctx.stroke();

      ctx.fillStyle = "#161311";
      ctx.font = "800 10px -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(String(mapped.fret), sx, sy + 3.5);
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
