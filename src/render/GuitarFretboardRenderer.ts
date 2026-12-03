import {
  GUITAR_STRINGS,
  calculateGuitarLanePositions,
  mapMidiToGuitarStringFret,
} from "../guitar/guitarKit";
import { THEMES, type AppTheme } from "./themes";

const VISIBLE_FRETS = 7; // Open (0) + Frets 1..7 vertically aligned under waterfall lanes
const INLAY_FRETS = new Set([3, 5, 7]);

export function hitTestGuitarFretboard(
  x: number,
  y: number,
  width: number,
  height: number
): number | null {
  const lanes = calculateGuitarLanePositions(width);
  const padTop = 24;
  const padBottom = 10;
  const boardH = Math.max(40, height - padTop - padBottom);
  if (x < 0 || x > width || y < 0 || y > height) return null;

  let stringIndex = -1;
  for (let i = 0; i < lanes.length; i++) {
    const lane = lanes[i];
    if (x >= lane.x - 8 && x <= lane.x + lane.width + 8) {
      stringIndex = lane.stringIndex;
      break;
    }
  }
  if (stringIndex < 0) return null;

  const fret =
    y < padTop
      ? 0
      : Math.min(VISIBLE_FRETS, Math.max(1, Math.floor(((y - padTop) / boardH) * VISIBLE_FRETS) + 1));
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

    const lanes = calculateGuitarLanePositions(width);
    if (lanes.length < 6) {
      ctx.restore();
      return;
    }

    const neckLeft = lanes[0].x;
    const neckRight = lanes[5].x + lanes[5].width;
    const neckW = neckRight - neckLeft;
    const padTop = 24;
    const padBottom = 10;
    const boardH = Math.max(40, height - padTop - padBottom);
    const fretH = boardH / VISIBLE_FRETS;

    // Vertical rosewood guitar neck aligned 1:1 with waterfall lanes
    ctx.fillStyle = "#1c1512";
    ctx.fillRect(neckLeft, padTop, neckW, boardH);

    // Nut (Fret 0 -> 1 divider)
    ctx.fillStyle = "#e8dfd0";
    ctx.fillRect(neckLeft, padTop - 3, neckW, 4);

    // Horizontal fret wires & inlay dots
    ctx.strokeStyle = "rgba(235, 214, 185, 0.24)";
    ctx.lineWidth = 1.5;
    for (let f = 1; f <= VISIBLE_FRETS; f++) {
      const fy = padTop + f * fretH;
      ctx.beginPath();
      ctx.moveTo(neckLeft, fy);
      ctx.lineTo(neckRight, fy);
      ctx.stroke();

      if (INLAY_FRETS.has(f)) {
        const cy = fy - fretH * 0.5;
        ctx.fillStyle = "rgba(235, 214, 185, 0.16)";
        ctx.beginPath();
        ctx.arc(neckLeft + neckW * 0.5, cy, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Fret numbers along left edge of neck
    ctx.fillStyle = "rgba(235, 214, 185, 0.55)";
    ctx.font = "600 10px -apple-system, sans-serif";
    ctx.textAlign = "right";
    for (let f = 1; f <= VISIBLE_FRETS; f++) {
      ctx.fillText(String(f), neckLeft - 8, padTop + (f - 0.5) * fretH + 3.5);
    }

    // 6 Vertical strings aligned 1:1 under waterfall string columns
    for (let i = 0; i < lanes.length; i++) {
      const lane = lanes[i];
      const s = GUITAR_STRINGS[lane.stringIndex];
      const sx = lane.x + lane.width * 0.5;

      // String wire (thicker for E2 bass, thinner for e4 treble)
      ctx.strokeStyle = "rgba(230, 222, 210, 0.58)";
      ctx.lineWidth = 1 + (5 - s.index) * 0.4;
      ctx.beginPath();
      ctx.moveTo(sx, padTop);
      ctx.lineTo(sx, padTop + boardH);
      ctx.stroke();

      // String name above nut
      ctx.fillStyle = s.colorHex;
      ctx.font = "700 11px -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(s.name, sx, padTop - 9);
    }

    // Draw target & active fret markers directly on the aligned string column
    const drawMarker = (midi: number, isActive: boolean) => {
      const mapped = mapMidiToGuitarStringFret(midi, targetStringMap?.get(midi));
      const lane = lanes[mapped.stringIndex];
      if (!lane) return;
      const sx = lane.x + lane.width * 0.5;
      const sy =
        mapped.fret === 0
          ? padTop - 11
          : padTop + (Math.min(VISIBLE_FRETS, mapped.fret) - 0.5) * fretH;
      const s = GUITAR_STRINGS[mapped.stringIndex];

      ctx.beginPath();
      ctx.arc(sx, sy, isActive ? 11 : 10, 0, Math.PI * 2);
      ctx.fillStyle = isActive ? "#ffffff" : s.colorHex;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = isActive ? s.colorHex : "#161311";
      ctx.stroke();

      ctx.fillStyle = "#161311";
      ctx.font = "800 10.5px -apple-system, sans-serif";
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
