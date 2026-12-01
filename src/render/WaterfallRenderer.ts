import type { KeyLayout } from "./types";
import type { SongNote, Hand } from "../song/types";
import { findFirstNoteIndex, getCachedMaxDuration } from "./noteWindow";
import { getAlignedKeyLane } from "./WebGLWaterfallRenderer";
import { THEMES, type AppTheme } from "./themes";

export interface WaterfallConfig {
  pixelsPerSecond: number; // Speed of falling tiles
  hitLineY: number;        // Y position of hit line
}

export interface HitParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  life: number;
}

export function getNoteColor(hand: Hand | undefined, isBlack: boolean, theme?: AppTheme): string {
  if (theme) {
    if (hand === "left") {
      return isBlack ? theme.lhBlackHex : theme.lhWhiteHex;
    }
    return isBlack ? theme.rhBlackHex : theme.rhWhiteHex;
  }
  if (hand === "left") {
    return isBlack ? "#e17055" : "#ff9f43";
  }
  return isBlack ? "#e056fd" : "#00d2d3";
}

export class WaterfallRenderer {
  private particles: HitParticle[] = [];

  public spawnHitSparks(x: number, y: number, hand: Hand = "right", theme: AppTheme = THEMES.concert): void {
    const baseColor = hand === "left" ? theme.lhWhiteHex : theme.rhWhiteHex;
    for (let i = 0; i < 8; i++) {
      const angle = Math.random() * Math.PI - Math.PI; // Upwards fan
      const speed = 40 + Math.random() * 80;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 1.5 + Math.random() * 2,
        color: Math.random() > 0.4 ? baseColor : "#f7efe2",
        alpha: 1,
        life: 0.35, // seconds
      });
    }
  }

  public updateParticles(deltaTime: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= deltaTime;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * deltaTime;
      p.y += p.vy * deltaTime;
      p.alpha = Math.max(0, p.life / 0.35);
    }
  }

  public hasActiveParticles(): boolean {
    return this.particles.length > 0;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    notes: SongNote[],
    currentTime: number,
    layout: KeyLayout,
    config: WaterfallConfig,
    activeTargetMidis?: Set<number>,
    theme: AppTheme = THEMES.concert
  ): void {
    const { pixelsPerSecond, hitLineY } = config;

    ctx.save();

    // 1. Subtle octave C lane markers (snapped to integer pixels to prevent sub-pixel shimmer)
    const [or, og, ob, oa] = theme.octaveLineRgba;
    ctx.fillStyle = `rgba(${Math.round(or * 255)}, ${Math.round(og * 255)}, ${Math.round(ob * 255)}, ${oa})`;
    for (let i = 0; i < layout.whiteKeys.length; i++) {
      const wk = layout.whiteKeys[i];
      if (wk.midi % 12 === 0) {
        ctx.fillRect(Math.round(wk.x), 0, 1, hitLineY);
      }
    }

    // 2. Draw acoustic keybed felt / hit line
    const [hr, hg, hb] = theme.hitLineRgb;
    ctx.fillStyle = `rgba(${Math.round(hr * 255)}, ${Math.round(hg * 255)}, ${Math.round(hb * 255)}, ${theme.hitLineGlowAlpha})`;
    ctx.fillRect(0, hitLineY - 4, layout.totalWidth, 6);
    ctx.fillStyle = theme.feltStripHex;
    ctx.fillRect(0, hitLineY - 2, layout.totalWidth, 2);

    // 3. Draw falling note tiles (white-key tiles first, black-key tiles on top)
    const maxDur = getCachedMaxDuration(notes);
    const minStartTime = currentTime - maxDur - 60 / pixelsPerSecond;
    const startIdx = findFirstNoteIndex(notes, minStartTime);

    for (let pass = 0; pass < 2; pass++) {
      const drawBlackPass = pass === 1;

      for (let i = startIdx; i < notes.length; i++) {
        const note = notes[i];
        const timeDiff = note.startTime - currentTime;
        const noteHeight = Math.max(18, note.duration * pixelsPerSecond);
        const noteY = hitLineY - timeDiff * pixelsPerSecond - noteHeight;

        if (noteY + noteHeight < -60) break;
        if (noteY > hitLineY) continue;

        const keyPos = layout.keyMap.get(note.midiNumber);
        if (!keyPos || keyPos.isBlack !== drawBlackPass) continue;

        const lane = getAlignedKeyLane(keyPos, layout);
        const x = lane.x;
        const width = lane.width;
        const isLeft = note.hand === "left";

        ctx.fillStyle = getNoteColor(note.hand, keyPos.isBlack, theme);
        ctx.fillRect(x, noteY, width, noteHeight);

        // Subtle top sheen
        ctx.fillStyle = "rgba(255, 255, 255, 0.2)";
        ctx.fillRect(x, noteY, width, Math.min(3, noteHeight));

        if (noteHeight > 26 && width > 16) {
          ctx.fillStyle = "rgba(20, 16, 14, 0.72)";
          ctx.font = "700 9px -apple-system, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(isLeft ? "L" : "R", x + width / 2, noteY + 14);
        }
      }
    }

    // 4. Render active hit particles
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }
}
