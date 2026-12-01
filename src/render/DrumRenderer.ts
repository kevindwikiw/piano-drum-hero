import { DRUM_LANES, type DrumPadRect } from "../drum/drumKit";
import { THEMES, type AppTheme } from "./themes";

export class DrumRenderer {
  public render(
    ctx: CanvasRenderingContext2D,
    pads: DrumPadRect[],
    width: number,
    height: number,
    activeMidis: Set<number>,
    targetMidis: Set<number>,
    theme: AppTheme = THEMES.concert
  ): void {
    ctx.save();

    // Base drum rack surface
    ctx.fillStyle = theme.stageBgHex;
    ctx.fillRect(0, 0, width, height);

    // Top acoustic divider strip
    ctx.fillStyle = theme.feltStripHex;
    ctx.fillRect(0, 0, width, 3);

    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      const { lane } = pad;
      const isActive = activeMidis.has(lane.midi);
      const isTarget = targetMidis.has(lane.midi);
      const pressY = isActive ? 3 : 0;

      const innerX = pad.x + 4;
      const innerY = 8 + pressY;
      const innerW = Math.max(20, pad.width - 8);
      const innerH = Math.max(24, height - 14 - pressY);

      const [r, g, b] = lane.colorRgb;
      const rgbStr = `${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}`;

      // Pad body
      ctx.fillStyle = isActive
        ? `rgba(${rgbStr}, 0.42)`
        : isTarget
          ? `rgba(${rgbStr}, 0.22)`
          : "rgba(255, 255, 255, 0.04)";
      ctx.strokeStyle = isActive
        ? "#ffffff"
        : isTarget
          ? lane.colorHex
          : "rgba(255, 255, 255, 0.12)";
      ctx.lineWidth = isActive || isTarget ? 2 : 1;

      ctx.beginPath();
      ctx.roundRect(innerX, innerY, innerW, innerH, 12);
      ctx.fill();
      ctx.stroke();

      // Drumhead / cymbal emblem
      const cx = innerX + innerW / 2;
      const cy = innerY + innerH * 0.36;
      const radius = Math.min(innerW * 0.24, innerH * 0.22, 22);

      if (lane.isWideBar) {
        // Kick pedal bar icon
        ctx.fillStyle = isActive ? "#ffffff" : lane.colorHex;
        ctx.beginPath();
        ctx.roundRect(cx - radius * 1.15, cy - 5, radius * 2.3, 10, 5);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = isActive ? lane.colorHex : `rgba(${rgbStr}, 0.25)`;
        ctx.fill();
        ctx.strokeStyle = lane.colorHex;
        ctx.lineWidth = lane.isCymbal ? 1.5 : 2.2;
        ctx.stroke();
        if (lane.isCymbal) {
          ctx.beginPath();
          ctx.arc(cx, cy, radius * 0.25, 0, Math.PI * 2);
          ctx.fillStyle = lane.colorHex;
          ctx.fill();
        }
      }

      // Piece name
      ctx.fillStyle = theme.id === "manuscript" ? "#261f19" : "#f2ebe1";
      ctx.font = "700 11px -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(lane.label, cx, innerY + innerH * 0.68);

      // Keyboard shortcut pill
      const keyW = Math.max(24, lane.keyHint.length * 7 + 12);
      const keyY = innerY + innerH * 0.76;
      ctx.fillStyle = isActive ? lane.colorHex : "rgba(255, 255, 255, 0.1)";
      ctx.beginPath();
      ctx.roundRect(cx - keyW / 2, keyY, keyW, 17, 5);
      ctx.fill();

      ctx.fillStyle = isActive ? "#181411" : theme.keyLabelIdle;
      ctx.font = "700 9.5px -apple-system, sans-serif";
      ctx.fillText(lane.keyHint, cx, keyY + 12);
    }

    ctx.restore();
  }
}
