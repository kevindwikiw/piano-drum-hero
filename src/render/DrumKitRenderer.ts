import type { SongNote } from "../song/types";
import { getDrumLaneIndex, type DrumPieceLayout } from "../drum/drumKit";
import { findFirstNoteIndex } from "./noteWindow";
import { THEMES, type AppTheme } from "./themes";

const APPROACH_WINDOW_SEC = 1.35;

export class DrumKitRenderer {
  private lastHitTimeByMidi = new Map<number, number>();
  private bgCacheCanvas: HTMLCanvasElement | null = null;
  private bgCacheKey = "";

  public triggerHit(midiNumber: number): void {
    this.lastHitTimeByMidi.set(midiNumber, performance.now());
  }

  public hasActiveAnimations(): boolean {
    const now = performance.now();
    for (const t of this.lastHitTimeByMidi.values()) {
      if (now - t < 260) return true;
    }
    return false;
  }

  private ensureBgCache(
    pieces: DrumPieceLayout[],
    width: number,
    height: number,
    dpr: number,
    theme: AppTheme
  ): HTMLCanvasElement | null {
    if (typeof document === "undefined") return null;

    const key = `${width}x${height}x${dpr}x${theme.id}`;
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
    this.drawStaticStage(cctx, pieces, width, height, theme);
    cctx.restore();

    this.bgCacheKey = key;
    return cache;
  }

  private drawStaticStage(
    ctx: CanvasRenderingContext2D,
    pieces: DrumPieceLayout[],
    width: number,
    height: number,
    theme: AppTheme
  ): void {
    ctx.fillStyle = theme.stageBgHex;
    ctx.fillRect(0, 0, width, height);

    const kitCenter = pieces.find((p) => p.lane.id === "kick");
    const rugCx = kitCenter ? kitCenter.cx : width * 0.5;
    const rugCy = height * 0.56;
    const rugRx = Math.min(width * 0.44, height * 0.88);
    const rugRy = height * 0.42;

    ctx.fillStyle = theme.id === "manuscript" ? "rgba(60, 45, 28, 0.05)" : "rgba(255, 255, 255, 0.028)";
    ctx.strokeStyle = theme.id === "manuscript" ? "rgba(60, 45, 28, 0.12)" : "rgba(255, 255, 255, 0.06)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(rugCx, rugCy, rugRx, rugRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const byId = new Map(pieces.map((p) => [p.lane.id, p]));
    const kick = byId.get("kick");
    const tom1 = byId.get("tom1");
    const tom2 = byId.get("tom2");
    const crash = byId.get("crash");
    const hihat = byId.get("hihat");
    const snare = byId.get("snare");
    const ride = byId.get("ride");

    ctx.strokeStyle = theme.id === "manuscript" ? "rgba(50, 40, 30, 0.22)" : "rgba(210, 200, 185, 0.16)";
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    if (kick && tom1 && tom2) {
      ctx.beginPath();
      ctx.moveTo(kick.cx, kick.cy);
      ctx.lineTo(tom1.cx, tom1.cy);
      ctx.moveTo(kick.cx, kick.cy);
      ctx.lineTo(tom2.cx, tom2.cy);
      ctx.stroke();
    }
    if (hihat && crash) {
      ctx.beginPath();
      ctx.moveTo(hihat.cx, hihat.cy);
      ctx.lineTo(crash.cx, crash.cy);
      ctx.stroke();
    }
    if (snare && kick) {
      ctx.beginPath();
      ctx.moveTo(snare.cx, snare.cy);
      ctx.lineTo(kick.cx - kick.radius * 0.7, kick.cy);
      ctx.stroke();
    }
    if (ride && tom2) {
      ctx.beginPath();
      ctx.moveTo(tom2.cx, tom2.cy);
      ctx.lineTo(ride.cx, ride.cy);
      ctx.stroke();
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    pieces: DrumPieceLayout[],
    notes: SongNote[],
    currentTime: number,
    width: number,
    height: number,
    activeMidis: Set<number>,
    targetMidis: Set<number>,
    theme: AppTheme = THEMES.concert
  ): void {
    ctx.save();

    // 1. Pre-baked static floor, rug, and hardware rack (1x drawImage blit)
    const dpr = typeof ctx.getTransform === "function" ? ctx.getTransform().a || 1 : 1;
    const bgCache = this.ensureBgCache(pieces, width, height, dpr, theme);
    if (bgCache) {
      ctx.drawImage(bgCache, 0, 0, width, height);
    } else {
      this.drawStaticStage(ctx, pieces, width, height, theme);
    }

    const byId = new Map(pieces.map((p) => [p.lane.id, p]));

    // 3. Draw each drum & cymbal (Kick first so toms/snare sit cleanly in front)
    const drawOrder = ["kick", "tom1", "tom2", "snare", "hihat", "crash", "ride"];
    const now = performance.now();

    for (const id of drawOrder) {
      const p = byId.get(id as DrumPieceLayout["lane"]["id"]);
      if (!p) continue;

      const { lane, cx, cy, radius } = p;
      const isPressed = activeMidis.has(lane.midi);
      const isTarget = targetMidis.has(lane.midi);
      const lastHit = this.lastHitTimeByMidi.get(lane.midi) ?? -10000;
      const elapsed = now - lastHit;

      // Recoil scale (120ms cubic-out) & subtle cymbal wobble (disabled under reduced motion)
      const reducedMotion =
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let scale = isPressed ? 0.94 : 1.0;
      let tiltRad = 0;
      if (!reducedMotion && elapsed >= 0 && elapsed < 140) {
        const t = 1 - elapsed / 140;
        scale = Math.min(scale, 1 - 0.06 * t * t);
      }
      if (!reducedMotion && lane.isCymbal && elapsed >= 0 && elapsed < 260) {
        const decay = 1 - elapsed / 260;
        tiltRad = Math.sin(elapsed * 0.045) * 0.055 * decay;
      }

      const [r, g, b] = lane.colorRgb;
      const rgbStr = `${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}`;

      // Hit ripple ring (200ms ease-out)
      if (elapsed >= 0 && elapsed < 220) {
        const prog = elapsed / 220;
        const rippleR = radius * (1.0 + prog * 0.45);
        ctx.strokeStyle = `rgba(${rgbStr}, ${(1 - prog) * 0.55})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, rippleR, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(cx, cy);
      if (tiltRad !== 0) ctx.rotate(tiltRad);
      ctx.scale(scale, scale);

      // Soft drop shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.36)";
      ctx.beginPath();
      ctx.arc(0, 5, radius + 2, 0, Math.PI * 2);
      ctx.fill();

      if (lane.isCymbal) {
        // Spun bronze cymbal gradient
        const cg = ctx.createRadialGradient(-radius * 0.25, -radius * 0.25, radius * 0.08, 0, 0, radius);
        cg.addColorStop(0, isPressed ? "#fff3d6" : "#ebd094");
        cg.addColorStop(0.55, isPressed ? lane.colorHex : "#b88a44");
        cg.addColorStop(1, "#705121");
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fill();

        // Tonal lathe rings
        ctx.strokeStyle = "rgba(40, 26, 8, 0.24)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.45, 0, Math.PI * 2);
        ctx.stroke();

        // Center bell
        ctx.fillStyle = "#d9b46c";
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#2b2118";
        ctx.beginPath();
        ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Acoustic drum shell rim
        ctx.fillStyle = isTarget ? lane.colorHex : "#463d35";
        ctx.beginPath();
        ctx.arc(0, 0, radius + 3.5, 0, Math.PI * 2);
        ctx.fill();

        // Coated drumhead
        const dg = ctx.createRadialGradient(0, -radius * 0.15, radius * 0.1, 0, 0, radius);
        if (lane.id === "kick") {
          dg.addColorStop(0, isPressed ? lane.colorHex : "#2e2722");
          dg.addColorStop(1, "#181411");
        } else {
          dg.addColorStop(0, isPressed ? lane.colorHex : "#f5efe2");
          dg.addColorStop(1, isPressed ? lane.colorHex : "#dcd2bf");
        }
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.arc(0, 0, radius - 1.5, 0, Math.PI * 2);
        ctx.fill();

        // Kick foot pedal emblem on Bass Drum
        if (lane.id === "kick") {
          ctx.fillStyle = isPressed ? "#ffffff" : lane.colorHex;
          ctx.beginPath();
          ctx.roundRect(-radius * 0.22, radius * 0.12, radius * 0.44, radius * 0.65, 6);
          ctx.fill();
        }
      }

      // Target highlight rim
      if (isTarget || isPressed) {
        ctx.strokeStyle = isPressed ? "#ffffff" : lane.colorHex;
        ctx.lineWidth = isPressed ? 3 : 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, radius + 3.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Piece label + Keyboard shortcut badge
      const isDarkFace = lane.id === "kick" || lane.isCymbal || isPressed;
      ctx.fillStyle = isDarkFace ? "#fffaf0" : "#261f19";
      ctx.font = "700 11px -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(lane.label, 0, lane.id === "kick" ? -radius * 0.34 : -4);

      const pillW = Math.max(22, lane.keyHint.length * 6.5 + 10);
      const pillY = lane.id === "kick" ? -radius * 0.2 : 4;
      ctx.fillStyle = isDarkFace ? "rgba(20, 16, 14, 0.68)" : "rgba(38, 31, 25, 0.12)";
      ctx.beginPath();
      ctx.roundRect(-pillW / 2, pillY, pillW, 16, 5);
      ctx.fill();

      ctx.fillStyle = isDarkFace ? "#f2ebe1" : "#261f19";
      ctx.font = "700 9px -apple-system, sans-serif";
      ctx.fillText(lane.keyHint, 0, pillY + 11);

      ctx.restore();
    }

    // 4. Shrinking Approach Rings for upcoming beats (O(log N) binary search window)
    const startIdx = findFirstNoteIndex(notes, currentTime - 0.08);
    for (let i = startIdx; i < notes.length; i++) {
      const note = notes[i];
      const dt = note.startTime - currentTime;
      if (dt > APPROACH_WINDOW_SEC) break;
      if (dt < -0.06) continue;

      const laneIdx = getDrumLaneIndex(note.midiNumber);
      if (laneIdx < 0 || !pieces[laneIdx]) continue;
      const piece = pieces[laneIdx];

      const progress = Math.max(0, Math.min(1, 1 - dt / APPROACH_WINDOW_SEC));
      const ringRadius = piece.radius * (2.1 - 1.08 * progress);
      const [r, g, b] = piece.lane.colorRgb;
      const rgbStr = `${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}`;
      const isNow = dt <= 0.08;
      const alpha = isNow ? 0.96 : 0.22 + 0.7 * progress;

      ctx.strokeStyle = isNow ? "#ffffff" : `rgba(${rgbStr}, ${alpha.toFixed(2)})`;
      ctx.lineWidth = isNow ? 3.5 : 2.2 + progress * 1.3;
      ctx.beginPath();
      ctx.arc(piece.cx, piece.cy, ringRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }
}
