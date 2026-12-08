import { isBlackKey, midiToNoteName } from "../core/notes";
import type { KeyLayout, KeyPosition } from "./types";
import type { Hand } from "../song/types";
import { THEMES, type AppTheme } from "./themes";

export function calculateKeyPositions(
  minMidi: number = 21,
  maxMidi: number = 108,
  canvasWidth: number = 800,
  pianoHeight: number = 120
): KeyLayout {
  // Snap range to boundary white keys so black keys always have adjacent white keys
  while (isBlackKey(minMidi) && minMidi > 21) minMidi--;
  while (isBlackKey(maxMidi) && maxMidi < 108) maxMidi++;

  const whiteKeys: KeyPosition[] = [];
  const blackKeys: KeyPosition[] = [];
  const keyMap = new Map<number, KeyPosition>();

  let whiteKeyCount = 0;
  for (let m = minMidi; m <= maxMidi; m++) {
    if (!isBlackKey(m)) whiteKeyCount++;
  }

  const whiteKeyWidth = canvasWidth / Math.max(1, whiteKeyCount);
  const blackKeyWidth = whiteKeyWidth * 0.65;
  const blackKeyHeight = pianoHeight * 0.62;

  let currentX = 0;
  for (let m = minMidi; m <= maxMidi; m++) {
    if (!isBlackKey(m)) {
      const pos: KeyPosition = {
        midi: m,
        x: currentX,
        y: 0,
        width: whiteKeyWidth,
        height: pianoHeight,
        isBlack: false,
      };
      whiteKeys.push(pos);
      keyMap.set(m, pos);
      currentX += whiteKeyWidth;
    }
  }

  for (let m = minMidi; m <= maxMidi; m++) {
    if (isBlackKey(m)) {
      const prevWhite = keyMap.get(m - 1);
      if (prevWhite) {
        const pos: KeyPosition = {
          midi: m,
          x: prevWhite.x + prevWhite.width - blackKeyWidth / 2,
          y: 0,
          width: blackKeyWidth,
          height: blackKeyHeight,
          isBlack: true,
        };
        blackKeys.push(pos);
        keyMap.set(m, pos);
      }
    }
  }

  return { whiteKeys, blackKeys, keyMap, totalWidth: canvasWidth };
}

export interface HandGuideState {
  anchorMidi: number;
  activeMidi: number | null;
  activeFinger: number;
  activeFingers?: number[];
  /** Exact finger (1..5) -> MIDI pitch map for active single notes or chords */
  fingerToMidi?: Map<number, number>;
}

const DIATONIC_STEPS = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
function toWhiteIndex(m: number): number {
  return Math.floor(m / 12) * 7 + DIATONIC_STEPS[((m % 12) + 12) % 12];
}
function whiteIndexToMidi(idx: number): number {
  const oct = Math.floor(idx / 7);
  const deg = ((idx % 7) + 7) % 7;
  const semitones = [0, 2, 4, 5, 7, 9, 11][deg];
  return oct * 12 + semitones;
}

/**
 * Computes the target horizontal center X for each finger 1..5.
 * Active fingers in `fingerToMidi` snap to their exact key (white or black),
 * while idle fingers stay aligned to the white-key grid relative to `thumbAnchorMidi`
 * so playing a black key never shifts the resting hand off-center by half a key.
 */
export function computeTargetFingerXs(
  layout: KeyLayout,
  hand: Hand,
  anchorMidi: number,
  activeFinger: number,
  thumbAnchorMidi?: number,
  fingerToMidi?: Map<number, number>,
  outXs?: number[]
): number[] | null {
  const anchorKey = layout.keyMap.get(anchorMidi);
  if (!anchorKey) return null;

  const whiteW = layout.whiteKeys[0]?.width || 24;
  const fingerStep = Math.max(12, whiteW);
  const anchorCenterX = anchorKey.x + anchorKey.width / 2;
  const thumbKey = thumbAnchorMidi !== undefined ? layout.keyMap.get(thumbAnchorMidi) : undefined;

  const fingerX = outXs ?? [0, 0, 0, 0, 0, 0];
  const baseMidi = thumbAnchorMidi !== undefined ? thumbAnchorMidi : anchorMidi;
  const baseWhiteIdx = toWhiteIndex(baseMidi);
  const dir = hand === "right" ? 1 : -1;

  // 1. Place all 5 fingers on the anchored white-key baseline (zero closures)
  for (let f = 1; f <= 5; f++) {
    const step =
      thumbAnchorMidi !== undefined
        ? (f - 1) * dir
        : (f - Math.max(1, activeFinger)) * dir;
    const targetWhiteMidi = whiteIndexToMidi(baseWhiteIdx + step);
    const wk = layout.keyMap.get(targetWhiteMidi);
    if (wk) {
      fingerX[f] = wk.x + wk.width / 2;
    } else {
      const originX = thumbKey ? thumbKey.x + thumbKey.width / 2 : anchorCenterX;
      fingerX[f] = originX + step * fingerStep;
    }
  }

  // 2. Pin active fingers from `fingerToMidi` onto their exact keys (white or black)
  let knownCount = 0;
  let firstKnown = -1;
  let lastKnown = -1;
  if (fingerToMidi && fingerToMidi.size > 0) {
    for (let f = 1; f <= 5; f++) {
      const m = fingerToMidi.get(f);
      const k = m !== undefined ? layout.keyMap.get(m) : undefined;
      if (k) {
        fingerX[f] = k.x + k.width / 2;
        if (firstKnown === -1) firstKnown = f;
        lastKnown = f;
        knownCount++;
      }
    }
  }

  // 3. Chord interpolation: when 2+ active fingers are pinned, smoothly space inner idle fingers
  if (knownCount >= 2) {
    for (let f = firstKnown + 1; f < lastKnown; f++) {
      if (fingerToMidi!.has(f)) continue;
      let prevK = firstKnown;
      for (let p = f - 1; p >= firstKnown; p--) {
        if (fingerToMidi!.has(p)) {
          prevK = p;
          break;
        }
      }
      let nextK = lastKnown;
      for (let n = f + 1; n <= lastKnown; n++) {
        if (fingerToMidi!.has(n)) {
          nextK = n;
          break;
        }
      }
      const t = (f - prevK) / (nextK - prevK);
      fingerX[f] = fingerX[prevK] + (fingerX[nextK] - fingerX[prevK]) * t;
    }
  }

  // 4. Prevent idle fingers from stacking on active fingers or adjacent idle fingers
  const minGap = fingerStep * 0.48;
  for (let pass = 0; pass < 2; pass++) {
    for (let f = 2; f <= 5; f++) {
      const prev = f - 1;
      const diff = (fingerX[f] - fingerX[prev]) * dir;
      if (diff < minGap) {
        if (!fingerToMidi?.has(f)) {
          fingerX[f] = fingerX[prev] + minGap * dir;
        } else if (!fingerToMidi?.has(prev)) {
          fingerX[prev] = fingerX[f] - minGap * dir;
        }
      }
    }
  }

  return fingerX;
}

export class PianoRenderer {
  private cachedWhiteGrad: CanvasGradient | null = null;
  private cachedBlackGrad: CanvasGradient | null = null;
  private cachedHeight = 0;
  private cachedThemeId = "";

  private idleCacheCanvas: HTMLCanvasElement | null = null;
  private idleCacheKey = "";

  private smoothedFingerX: { left: number[] | null; right: number[] | null } = {
    left: null,
    right: null,
  };
  private smoothedAnchorMidi: { left: number | null; right: number | null } = {
    left: null,
    right: null,
  };

  private smoothAnchor(hand: "left" | "right", targetMidi: number, dt: number): number {
    const prev = this.smoothedAnchorMidi[hand];
    if (prev === null) {
      this.smoothedAnchorMidi[hand] = targetMidi;
      return targetMidi;
    }
    // Deadband hysteresis: ignore micro-shifts (< 1.1 semitones) on rapid adjacent notes
    const dist = Math.abs(targetMidi - prev);
    if (dist < 1.1) {
      return Math.round(prev);
    }
    // Match active-finger speed (22) on wide leaps (>= 5 semitones) so the whole hand moves together without stretching
    const rate = dist >= 5 ? 22 : 12;
    const alpha = 1 - Math.exp(-rate * Math.max(0.001, dt));
    const next = prev + (targetMidi - prev) * alpha;
    this.smoothedAnchorMidi[hand] = next;
    return Math.round(next);
  }
  private scratchTargetXs: number[] = [0, 0, 0, 0, 0, 0];
  private lastGuideTimeMs = 0;
  private handAnimating = false;

  public hasActiveAnimations(): boolean {
    return this.handAnimating;
  }

  public resetHandAnimation(): void {
    this.smoothedFingerX.left = null;
    this.smoothedFingerX.right = null;
    this.smoothedAnchorMidi.left = null;
    this.smoothedAnchorMidi.right = null;
    this.handAnimating = false;
  }

  private ensureGradients(ctx: CanvasRenderingContext2D, pianoHeight: number, theme: AppTheme): void {
    if (
      this.cachedHeight === pianoHeight &&
      this.cachedThemeId === theme.id &&
      this.cachedWhiteGrad &&
      this.cachedBlackGrad
    ) {
      return;
    }
    this.cachedHeight = pianoHeight;
    this.cachedThemeId = theme.id;

    const wg = ctx.createLinearGradient(0, 0, 0, pianoHeight);
    wg.addColorStop(0, theme.whiteKeyStops[0]);
    wg.addColorStop(0.85, theme.whiteKeyStops[1]);
    wg.addColorStop(1, theme.whiteKeyStops[2]);
    this.cachedWhiteGrad = wg;

    const bg = ctx.createLinearGradient(0, 0, 0, pianoHeight * 0.62);
    bg.addColorStop(0, theme.blackKeyStops[0]);
    bg.addColorStop(0.8, theme.blackKeyStops[1]);
    bg.addColorStop(1, theme.blackKeyStops[2]);
    this.cachedBlackGrad = bg;
  }

  private drawWhiteKey(
    ctx: CanvasRenderingContext2D,
    key: KeyPosition,
    isActive: boolean,
    isTarget: boolean,
    hand: Hand,
    theme: AppTheme
  ): void {
    const pressOffsetY = isActive ? 3 : 0;
    const keyHeight = key.height - pressOffsetY;

    if (pressOffsetY > 0) {
      // Dark wood keybed exposed behind depressed key
      ctx.fillStyle = "#171310";
      ctx.fillRect(key.x, key.y, key.width, pressOffsetY + 1);
    }

    if (isActive) {
      ctx.fillStyle = hand === "left" ? theme.whiteKeyActiveLh : theme.whiteKeyActiveRh;
    } else if (isTarget) {
      ctx.fillStyle = hand === "left" ? theme.whiteKeyTargetLh : theme.whiteKeyTargetRh;
    } else {
      ctx.fillStyle = this.cachedWhiteGrad || theme.whiteKeyStops[0];
    }

    ctx.fillRect(key.x, key.y + pressOffsetY, key.width, keyHeight);

    ctx.strokeStyle = isTarget
      ? (hand === "left" ? theme.lhWhiteHex : theme.rhWhiteHex)
      : "rgba(32, 26, 20, 0.24)";
    ctx.lineWidth = isTarget ? 2 : 1;
    ctx.strokeRect(key.x, key.y + pressOffsetY, key.width, keyHeight);

    ctx.fillStyle = isActive ? "rgba(0,0,0,0.3)" : "rgba(40,30,20,0.16)";
    ctx.fillRect(key.x + 1, key.y + pressOffsetY + keyHeight - 3, key.width - 2, 3);

    if (key.width > 18) {
      ctx.fillStyle = isActive ? theme.keyLabelActive : theme.keyLabelIdle;
      ctx.font = "600 10px -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(midiToNoteName(key.midi), key.x + key.width / 2, pressOffsetY + keyHeight - 8);
    }
  }

  private drawBlackKey(
    ctx: CanvasRenderingContext2D,
    key: KeyPosition,
    isActive: boolean,
    isTarget: boolean,
    hand: Hand,
    theme: AppTheme,
    finger?: number
  ): void {
    const pressOffsetY = isActive ? 2 : 0;
    const keyHeight = key.height - pressOffsetY;

    ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
    ctx.fillRect(key.x - 1, key.y + pressOffsetY + keyHeight, key.width + 2, 4);

    if (isActive) {
      ctx.fillStyle = hand === "left" ? theme.blackKeyActiveLh : theme.blackKeyActiveRh;
    } else if (isTarget) {
      ctx.fillStyle = hand === "left" ? theme.blackKeyTargetLh : theme.blackKeyTargetRh;
    } else {
      ctx.fillStyle = this.cachedBlackGrad || theme.blackKeyStops[1];
    }

    ctx.fillRect(key.x, key.y + pressOffsetY, key.width, keyHeight);

    ctx.fillStyle = "rgba(255, 255, 255, 0.11)";
    ctx.fillRect(key.x + 1, key.y + pressOffsetY + 1, key.width - 2, 3);

    ctx.strokeStyle = isTarget
      ? (hand === "left" ? theme.lhWhiteHex : theme.rhWhiteHex)
      : "rgba(0, 0, 0, 0.82)";
    ctx.lineWidth = isTarget ? 1.8 : 1;
    ctx.strokeRect(key.x, key.y + pressOffsetY, key.width, keyHeight);

    if (finger && (isTarget || isActive) && key.width > 10) {
      const cx = key.x + key.width / 2;
      const cy = pressOffsetY + keyHeight - 12;
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 10px -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(String(finger), cx, cy);
    }
  }

  private drawKeybedFelt(ctx: CanvasRenderingContext2D, totalWidth: number, theme: AppTheme): void {
    // Authentic grand piano wool felt strip along the top edge of the keys
    ctx.fillStyle = theme.feltStripHex;
    ctx.fillRect(0, 0, totalWidth, 3);
    ctx.fillStyle = "rgba(0, 0, 0, 0.32)";
    ctx.fillRect(0, 3, totalWidth, 1.5);
  }

  private ensureIdleCache(
    layout: KeyLayout,
    pianoHeight: number,
    dpr: number,
    theme: AppTheme
  ): HTMLCanvasElement | null {
    if (typeof document === "undefined") return null;

    const firstMidi = layout.whiteKeys[0]?.midi ?? 0;
    const key = `${layout.totalWidth}x${pianoHeight}x${firstMidi}x${layout.whiteKeys.length}x${dpr}x${theme.id}`;
    if (this.idleCacheCanvas && this.idleCacheKey === key) {
      return this.idleCacheCanvas;
    }

    if (!this.idleCacheCanvas) {
      this.idleCacheCanvas = document.createElement("canvas");
    }
    const cache = this.idleCacheCanvas;
    cache.width = Math.max(1, Math.round(layout.totalWidth * dpr));
    cache.height = Math.max(1, Math.round(pianoHeight * dpr));

    const cctx = cache.getContext("2d");
    if (!cctx) return null;

    cctx.save();
    cctx.scale(dpr, dpr);
    this.ensureGradients(cctx, pianoHeight, theme);

    for (const k of layout.whiteKeys) {
      this.drawWhiteKey(cctx, k, false, false, "right", theme);
    }
    for (const k of layout.blackKeys) {
      this.drawBlackKey(cctx, k, false, false, "right", theme);
    }
    cctx.restore();

    this.idleCacheKey = key;
    return cache;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    layout: KeyLayout,
    startY: number,
    activeMidis: Set<number>,
    targetMidis: Map<number, Hand> | Set<number>,
    targetFingers?: Map<number, number>,
    targetAnchors?: Map<number, number>,
    persistentHands?: { left: HandGuideState | null; right: HandGuideState | null },
    theme: AppTheme = THEMES.concert
  ): void {
    ctx.save();
    ctx.translate(0, startY);

    const sampleWhite = layout.whiteKeys[0];
    const pianoHeight = sampleWhite ? sampleWhite.height : 120;
    const dpr = typeof ctx.getTransform === "function" ? ctx.getTransform().a || 1 : 1;

    const isTarget = (midi: number) =>
      targetMidis instanceof Map ? targetMidis.has(midi) : targetMidis.has(midi);
    const getHand = (midi: number): Hand =>
      targetMidis instanceof Map ? targetMidis.get(midi) || "right" : "right";

    const idleCache = this.ensureIdleCache(layout, pianoHeight, dpr, theme);

    if (idleCache) {
      ctx.drawImage(idleCache, 0, 0, layout.totalWidth, pianoHeight);

      let drewWhiteOverlay = false;
      for (const key of layout.whiteKeys) {
        const target = isTarget(key.midi);
        const isActive = activeMidis.has(key.midi);
        if (isActive || target) {
          this.ensureGradients(ctx, pianoHeight, theme);
          this.drawWhiteKey(ctx, key, isActive, target, getHand(key.midi), theme);
          drewWhiteOverlay = true;
        }
      }

      for (const key of layout.blackKeys) {
        const target = isTarget(key.midi);
        const isActive = activeMidis.has(key.midi);
        const adjActiveOrTarget =
          drewWhiteOverlay &&
          (activeMidis.has(key.midi - 1) ||
            isTarget(key.midi - 1) ||
            activeMidis.has(key.midi + 1) ||
            isTarget(key.midi + 1));

        if (isActive || target || adjActiveOrTarget) {
          this.ensureGradients(ctx, pianoHeight, theme);
          this.drawBlackKey(ctx, key, isActive, target, getHand(key.midi), theme, targetFingers?.get(key.midi));
        }
      }
    } else {
      if (sampleWhite) {
        this.ensureGradients(ctx, pianoHeight, theme);
      }
      for (const key of layout.whiteKeys) {
        this.drawWhiteKey(ctx, key, activeMidis.has(key.midi), isTarget(key.midi), getHand(key.midi), theme);
      }
      for (const key of layout.blackKeys) {
        this.drawBlackKey(
          ctx,
          key,
          activeMidis.has(key.midi),
          isTarget(key.midi),
          getHand(key.midi),
          theme,
          targetFingers?.get(key.midi)
        );
      }
    }

    // Stationary felt strip stays over depressed keys just like a real acoustic grand piano
    this.drawKeybedFelt(ctx, layout.totalWidth, theme);

    // Persistent 5-finger Left/Right Hand guide overlay (never blinks off between notes)
    const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    const guideDt = this.lastGuideTimeMs === 0 ? 0.016 : Math.min(0.05, Math.max(0.001, (nowMs - this.lastGuideTimeMs) / 1000));
    this.lastGuideTimeMs = nowMs;
    this.handAnimating = false;

    if (persistentHands) {
      if (persistentHands.left) {
        const anchorLeft = this.smoothAnchor("left", persistentHands.left.anchorMidi, guideDt);
        this.drawHandGuide(
          ctx,
          layout,
          pianoHeight,
          "left",
          persistentHands.left.activeMidi ?? anchorLeft,
          persistentHands.left.activeMidi !== null ? persistentHands.left.activeFinger : 0,
          theme,
          anchorLeft,
          persistentHands.left.activeFingers,
          persistentHands.left.fingerToMidi,
          guideDt
        );
      } else {
        this.smoothedFingerX.left = null;
        this.smoothedAnchorMidi.left = null;
      }
      if (persistentHands.right) {
        const anchorRight = this.smoothAnchor("right", persistentHands.right.anchorMidi, guideDt);
        this.drawHandGuide(
          ctx,
          layout,
          pianoHeight,
          "right",
          persistentHands.right.activeMidi ?? anchorRight,
          persistentHands.right.activeMidi !== null ? persistentHands.right.activeFinger : 0,
          theme,
          anchorRight,
          persistentHands.right.activeFingers,
          persistentHands.right.fingerToMidi,
          guideDt
        );
      } else {
        this.smoothedFingerX.right = null;
        this.smoothedAnchorMidi.right = null;
      }
    } else if (targetFingers && targetFingers.size > 0) {
      let rhMidi: number | null = null;
      let lhMidi: number | null = null;
      for (const midi of targetFingers.keys()) {
        const h = getHand(midi);
        if (h === "left" && lhMidi === null) lhMidi = midi;
        else if (h === "right" && rhMidi === null) rhMidi = midi;
      }
      if (lhMidi !== null) {
        this.drawHandGuide(
          ctx,
          layout,
          pianoHeight,
          "left",
          lhMidi,
          targetFingers.get(lhMidi)!,
          theme,
          targetAnchors?.get(lhMidi)
        );
      }
      if (rhMidi !== null) {
        this.drawHandGuide(
          ctx,
          layout,
          pianoHeight,
          "right",
          rhMidi,
          targetFingers.get(rhMidi)!,
          theme,
          targetAnchors?.get(rhMidi)
        );
      }
    }

    ctx.restore();
  }

  private drawHandGuide(
    ctx: CanvasRenderingContext2D,
    layout: KeyLayout,
    pianoHeight: number,
    hand: Hand,
    anchorMidi: number,
    activeFinger: number,
    theme: AppTheme,
    thumbAnchorMidi?: number,
    activeFingers?: number[],
    fingerToMidi?: Map<number, number>,
    guideDt: number = 0.016
  ): void {
    const targetXs = computeTargetFingerXs(
      layout,
      hand,
      anchorMidi,
      activeFinger,
      thumbAnchorMidi,
      fingerToMidi,
      this.scratchTargetXs
    );
    if (!targetXs) return;

    // Smooth exponential ease-out glide when hand shifts across keys (snap under reduced motion)
    const reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let drawXs = targetXs;
    const prev = this.smoothedFingerX[hand];
    if (reducedMotion || !prev || prev.length !== 6) {
      if (!prev || prev.length !== 6) {
        this.smoothedFingerX[hand] = [...targetXs];
      } else {
        for (let f = 1; f <= 5; f++) prev[f] = targetXs[f];
      }
    } else {
      const alpha = 1 - Math.exp(-22 * guideDt);
      let stillMoving = false;
      for (let f = 1; f <= 5; f++) {
        const diff = targetXs[f] - prev[f];
        if (Math.abs(diff) > 0.35) {
          prev[f] += diff * alpha;
          stillMoving = true;
        } else {
          prev[f] = targetXs[f];
        }
      }
      if (stillMoving) {
        this.handAnimating = true;
      }
      // Keep idle fingers spaced apart without blocking active fingers from crossing (thumb-under / finger-over)
      const dir = hand === "right" ? 1 : -1;
      const whiteW = layout.whiteKeys[0]?.width || 24;
      const animMinGap = Math.max(12, whiteW) * 0.48;
      for (let f = 2; f <= 5; f++) {
        const isCurrActive = activeFingers?.includes(f) || f === activeFinger || fingerToMidi?.has(f);
        const isPrevActive = activeFingers?.includes(f - 1) || (f - 1) === activeFinger || fingerToMidi?.has(f - 1);
        if (isCurrActive || isPrevActive) continue;
        if ((prev[f] - prev[f - 1]) * dir < animMinGap) {
          prev[f] = prev[f - 1] + animMinGap * dir;
        }
      }
      drawXs = prev;
    }

    const getFingerX = (f: number): number => drawXs[f];

    const isLeft = hand === "left";
    const baseRgb = isLeft ? theme.lhGuideRgb : theme.rhGuideRgb;
    const baseY = pianoHeight - 16;

    const f1X = getFingerX(1);
    const f5X = getFingerX(5);
    const palmLeft = Math.min(f1X, f5X);
    const palmRight = Math.max(f1X, f5X);
    const palmW = Math.max(24, palmRight - palmLeft);

    ctx.save();
    ctx.fillStyle = `rgba(${baseRgb}, 0.14)`;
    ctx.strokeStyle = `rgba(${baseRgb}, 0.42)`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(palmLeft - 6, baseY - 8, palmW + 12, 20, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = `rgba(${baseRgb}, 0.95)`;
    ctx.font = "700 9px -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(isLeft ? "LH" : "RH", (palmLeft + palmRight) / 2, baseY + 10);

    const fingerLengths = [16, 24, 27, 24, 18];
    const whiteW = layout.whiteKeys[0]?.width || 24;
    // Draw idle fingers first, then active fingers on top so thumb-under / cross-over passes cleanly
    for (const activePass of [false, true]) {
      for (let f = 1; f <= 5; f++) {
        const isActive = activeFingers && activeFingers.length > 0
          ? activeFingers.includes(f)
          : f === activeFinger;
        if (isActive !== activePass) continue;

        const fx = getFingerX(f);
        const len = fingerLengths[f - 1];
        const fy = baseY - len;
        const fw = Math.min(isActive ? 14 : 11, Math.max(8, whiteW * (isActive ? 0.56 : 0.44)));

        ctx.fillStyle = isActive ? `rgba(${baseRgb}, 0.96)` : `rgba(${baseRgb}, 0.24)`;
        ctx.strokeStyle = isActive ? "#ffffff" : `rgba(${baseRgb}, 0.62)`;
        ctx.lineWidth = isActive ? 1.5 : 1;

        ctx.beginPath();
        ctx.roundRect(fx - fw / 2, fy, fw, len, fw / 2);
        ctx.fill();
        ctx.stroke();

        // High-contrast ink on both active badge and resting ivory keys
        ctx.fillStyle = isActive
          ? (theme.id === "neon" ? "#0b0d14" : "#ffffff")
          : "#2b231c";
        ctx.font = `${isActive ? "800" : "700"} ${isActive ? 10 : 8.5}px -apple-system, sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText(String(f), fx, fy + (isActive ? 11 : 9.5));
      }
    }

    ctx.restore();
  }
}
