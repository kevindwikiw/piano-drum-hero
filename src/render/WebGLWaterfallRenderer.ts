import type { KeyLayout, KeyPosition } from "./types";
import type { Hand, SongNote } from "../song/types";
import { DRUM_LANES, getDrumLaneByMidi, getDrumLaneIndex, type DrumPadRect } from "../drum/drumKit";
import { GUITAR_STRINGS, mapMidiToGuitarStringFret, type GuitarLaneRect } from "../guitar/guitarKit";
import { findFirstNoteIndex, getCachedMaxDuration } from "./noteWindow";
import { THEMES, type AppTheme } from "./themes";

const VERTEX_SHADER_SRC = `#version 300 es
precision highp float;

// Per-vertex unit quad [0..1]
layout(location = 0) in vec2 a_unitPos;

// Per-instance attributes
layout(location = 1) in vec4 a_rect;   // x, y, w, h in CSS pixels
layout(location = 2) in vec4 a_color;  // r, g, b, a
layout(location = 3) in float a_radius; // corner radius in px (0 = flat rect)

uniform vec2 u_resolution;

out vec4 v_color;
out vec2 v_localPos;
out vec2 v_size;
out float v_radius;

void main() {
  vec2 pos = a_rect.xy + a_unitPos * a_rect.zw;
  vec2 clip = (pos / u_resolution) * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  v_color = a_color;
  v_localPos = a_unitPos * a_rect.zw;
  v_size = a_rect.zw;
  v_radius = a_radius;
}
`;

const FRAGMENT_SHADER_SRC = `#version 300 es
precision mediump float;

in vec4 v_color;
in vec2 v_localPos;
in vec2 v_size;
in float v_radius;

out vec4 outColor;

void main() {
  if (v_radius <= 0.0) {
    outColor = v_color;
    return;
  }

  // Signed distance to rounded box for smooth anti-aliased edges (zero shimmer)
  vec2 halfSize = v_size * 0.5;
  vec2 p = v_localPos - halfSize;
  float r = min(v_radius, min(halfSize.x, halfSize.y));
  vec2 q = abs(p) - (halfSize - vec2(r));
  float dist = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;

  float aa = clamp(0.75 - dist, 0.0, 1.0);
  if (aa <= 0.001) discard;

  // Subtle vertical gradient + top specular sheen for tactile depth
  float vNorm = clamp(v_localPos.y / max(1.0, v_size.y), 0.0, 1.0);
  vec3 col = v_color.rgb * (1.12 - 0.24 * vNorm);
  float topSheen = smoothstep(5.0, 0.0, v_localPos.y) * 0.22;
  float innerRim = smoothstep(-2.0, -0.5, dist) * 0.16;
  col = min(vec3(1.0), col + topSheen + innerRim);

  outColor = vec4(col, v_color.a * aa);
}
`;

interface GLParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  r: number;
  g: number;
  b: number;
  life: number;
  maxLife: number;
}

/**
 * Computes the horizontal lane [x, width] for each key:
 * - White keys get uniform full white-key width (matching the piano key body)
 * - Black keys get narrower black-key width and are rendered on top
 */
export function getAlignedKeyLane(key: KeyPosition, _layout: KeyLayout): { x: number; width: number } {
  if (key.isBlack) {
    return { x: key.x + 1.5, width: Math.max(6, key.width - 3) };
  }
  return { x: key.x + 2, width: Math.max(8, key.width - 4) };
}

// 9 floats per instance: rect(4) + color(4) + radius(1)
const FLOATS_PER_INSTANCE = 9;

export class WebGLWaterfallRenderer {
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private quadBuffer: WebGLBuffer | null = null;
  private instanceBuffer: WebGLBuffer | null = null;
  private allocatedBufferBytes = 0;
  private uResolution: WebGLUniformLocation | null = null;

  private maxInstances = 1024;
  private instanceData = new Float32Array(this.maxInstances * FLOATS_PER_INSTANCE);
  private instanceCount = 0;

  private particles: GLParticle[] = [];

  private cachedLayoutRef: KeyLayout | null = null;
  private laneCache = new Map<number, { x: number; width: number }>();

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });
    if (!gl) return;

    this.gl = gl;
    this.initPipeline(gl);

    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.program = null;
    });
  }

  public isSupported(): boolean {
    return this.gl !== null && this.program !== null;
  }

  public hasActiveParticles(): boolean {
    return this.particles.length > 0;
  }

  public spawnHitSparks(x: number, y: number, hand: Hand = "right", theme: AppTheme = THEMES.concert): void {
    const [r, g, b] = hand === "left" ? theme.lhWhiteRgb : theme.rhWhiteRgb;

    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI * (0.15 + Math.random() * 0.7); // upward fan
      const speed = 60 + Math.random() * 110;
      const maxLife = 0.25 + Math.random() * 0.15;
      const warmSpark = Math.random() <= 0.35;
      this.particles.push({
        x,
        y: y - 2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 4 + Math.random() * 4,
        r: warmSpark ? 0.97 : r,
        g: warmSpark ? 0.94 : g,
        b: warmSpark ? 0.88 : b,
        life: maxLife,
        maxLife,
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
      p.vy += 180 * deltaTime; // subtle gravity
    }
  }

  private compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  private initPipeline(gl: WebGL2RenderingContext): void {
    const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return;
    }

    this.program = prog;
    this.uResolution = gl.getUniformLocation(prog, "u_resolution");

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    // Static unit quad (2 triangles)
    const quadVerts = new Float32Array([
      0, 0,
      1, 0,
      0, 1,
      0, 1,
      1, 0,
      1, 1,
    ]);
    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, quadVerts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // Dynamic instance buffer
    const instBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.instanceData.byteLength, gl.DYNAMIC_DRAW);

    const stride = FLOATS_PER_INSTANCE * 4;
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, stride, 0);
    gl.vertexAttribDivisor(1, 1);

    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 4 * 4);
    gl.vertexAttribDivisor(2, 1);

    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 8 * 4);
    gl.vertexAttribDivisor(3, 1);

    gl.bindVertexArray(null);
    this.vao = vao;
    this.quadBuffer = quadBuf;
    this.instanceBuffer = instBuf;
    this.allocatedBufferBytes = this.instanceData.byteLength;

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  public dispose(): void {
    const gl = this.gl;
    if (!gl) return;
    if (this.quadBuffer) gl.deleteBuffer(this.quadBuffer);
    if (this.instanceBuffer) gl.deleteBuffer(this.instanceBuffer);
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.program) gl.deleteProgram(this.program);
    this.quadBuffer = null;
    this.instanceBuffer = null;
    this.vao = null;
    this.program = null;
    this.allocatedBufferBytes = 0;
  }

  private pushQuad(
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    g: number,
    b: number,
    a: number,
    radius: number = 0
  ): void {
    if (this.instanceCount >= this.maxInstances) {
      this.maxInstances *= 2;
      const next = new Float32Array(this.maxInstances * FLOATS_PER_INSTANCE);
      next.set(this.instanceData);
      this.instanceData = next;
    }
    const idx = this.instanceCount * FLOATS_PER_INSTANCE;
    this.instanceData[idx] = x;
    this.instanceData[idx + 1] = y;
    this.instanceData[idx + 2] = w;
    this.instanceData[idx + 3] = h;
    this.instanceData[idx + 4] = r;
    this.instanceData[idx + 5] = g;
    this.instanceData[idx + 6] = b;
    this.instanceData[idx + 7] = a;
    this.instanceData[idx + 8] = radius;
    this.instanceCount++;
  }

  private ensureLaneCache(layout: KeyLayout): void {
    if (this.cachedLayoutRef === layout) return;
    this.cachedLayoutRef = layout;
    this.laneCache.clear();
    for (const [midi, pos] of layout.keyMap.entries()) {
      this.laneCache.set(midi, getAlignedKeyLane(pos, layout));
    }
  }

  public getLaneCenter(midiNumber: number, layout: KeyLayout): number | null {
    this.ensureLaneCache(layout);
    const lane = this.laneCache.get(midiNumber);
    return lane ? lane.x + lane.width / 2 : null;
  }

  public render(
    notes: SongNote[],
    currentTime: number,
    layout: KeyLayout,
    width: number,
    height: number,
    pixelsPerSecond: number,
    activeTargetMidis?: Set<number>,
    theme: AppTheme = THEMES.concert
  ): void {
    const gl = this.gl;
    if (!gl || !this.program || !this.vao || !this.instanceBuffer) return;

    this.ensureLaneCache(layout);
    this.instanceCount = 0;

    // 1. Subtle octave C lane markers + black-key lane shading
    const [or, og, ob, oa] = theme.octaveLineRgba;
    for (let i = 0; i < layout.whiteKeys.length; i++) {
      const wk = layout.whiteKeys[i];
      if (wk.midi % 12 === 0) {
        this.pushQuad(wk.x, 0, 1, height, or, og, ob, oa, 0);
      }
    }
    for (let i = 0; i < layout.blackKeys.length; i++) {
      const bk = layout.blackKeys[i];
      this.pushQuad(bk.x, 0, bk.width, height, 0, 0, 0, theme.blackLaneShadeAlpha, 0);
    }

    // 2. Active target key lane receptor glow at the hit line
    if (activeTargetMidis) {
      const [rr, rg, rb] = theme.receptorRgb;
      for (const midi of activeTargetMidis) {
        const lane = this.laneCache.get(midi);
        if (lane) {
          this.pushQuad(lane.x - 1, height - 10, lane.width + 2, 10, rr, rg, rb, 0.2, 3);
        }
      }
    }

    // 3. Falling note tiles (white-key tiles first, black-key tiles on top)
    const maxDur = getCachedMaxDuration(notes);
    const minStartTime = currentTime - maxDur - 60 / pixelsPerSecond;
    const startIdx = findFirstNoteIndex(notes, minStartTime);

    for (let pass = 0; pass < 2; pass++) {
      const drawBlackPass = pass === 1;

      for (let i = startIdx; i < notes.length; i++) {
        const note = notes[i];
        const timeDiff = note.startTime - currentTime;
        const noteHeight = Math.max(18, note.duration * pixelsPerSecond);
        const noteY = height - timeDiff * pixelsPerSecond - noteHeight;

        if (noteY + noteHeight < -60) break;
        if (noteY > height) continue;

        const keyPos = layout.keyMap.get(note.midiNumber);
        const lane = this.laneCache.get(note.midiNumber);
        if (!keyPos || !lane || keyPos.isBlack !== drawBlackPass) continue;

        const isLeft = note.hand === "left";
        const [r, g, b] = isLeft
          ? (keyPos.isBlack ? theme.lhBlackRgb : theme.lhWhiteRgb)
          : (keyPos.isBlack ? theme.rhBlackRgb : theme.rhWhiteRgb);

        this.pushQuad(lane.x, noteY, lane.width, noteHeight, r, g, b, 1.0, 5.0);
        // Sustained GPU hit-line glow while the tile crosses the felt strip (1 quad, zero-alloc)
        const isCrossingHitLine = timeDiff <= 0.08 && timeDiff >= -note.duration;
        if (isCrossingHitLine && noteY < height - 2) {
          const burst = Math.abs(timeDiff) <= 0.10 ? 1 - Math.abs(timeDiff) / 0.10 : 0;
          const alpha = 0.40 + 0.40 * burst;
          const glowY = Math.max(noteY, Math.min(height - 8, noteY + noteHeight - 8));
          this.pushQuad(
            lane.x - 1,
            glowY,
            lane.width + 2,
            8,
            Math.min(1, r + 0.35),
            Math.min(1, g + 0.35),
            Math.min(1, b + 0.35),
            alpha,
            4.0
          );
        }
      }
    }

    // 4. Hit sparks (GPU rounded particles)
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const alpha = Math.max(0, p.life / p.maxLife);
      this.pushQuad(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size, p.r, p.g, p.b, alpha, p.size * 0.5);
    }

    // 5. Acoustic keybed felt strip / hit line meeting the piano keys
    const [hr, hg, hb] = theme.hitLineRgb;
    this.pushQuad(0, height - 4, width, 4, hr, hg, hb, theme.hitLineGlowAlpha, 0);
    this.pushQuad(0, height - 2, width, 2, hr, hg, hb, 0.95, 0);

    // 6. Single GPU instanced draw call
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(theme.stageBgRgb[0], theme.stageBgRgb[1], theme.stageBgRgb[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (this.instanceCount === 0) return;

    gl.useProgram(this.program);
    gl.uniform2f(this.uResolution, width, height);

    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuffer);

    const byteSize = this.instanceCount * FLOATS_PER_INSTANCE * 4;
    if (byteSize > this.allocatedBufferBytes) {
      this.allocatedBufferBytes = this.instanceData.byteLength;
      gl.bufferData(gl.ARRAY_BUFFER, this.allocatedBufferBytes, gl.DYNAMIC_DRAW);
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.instanceData.subarray(0, this.instanceCount * FLOATS_PER_INSTANCE));

    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.instanceCount);
    gl.bindVertexArray(null);
  }

  /**
   * Guitar Hero / Rock Band-style 7-lane Drum Highway rendered on the same
   * zero-shimmer WebGL2 instanced SDF pipeline. Kick notes render as wide bars!
   */
  public renderDrums(
    notes: SongNote[],
    currentTime: number,
    pads: DrumPadRect[],
    width: number,
    height: number,
    pixelsPerSecond: number,
    activeTargetMidis?: Set<number>,
    theme: AppTheme = THEMES.concert
  ): void {
    const gl = this.gl;
    if (!gl || !this.program || !this.vao || !this.instanceBuffer || pads.length === 0) return;

    this.instanceCount = 0;

    // 1. Subtle 7-lane vertical highway dividers + alternating lane shading
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (i % 2 === 1) {
        this.pushQuad(p.x, 0, p.width, height, 0, 0, 0, theme.blackLaneShadeAlpha * 0.55, 0);
      }
      if (i > 0) {
        this.pushQuad(p.x, 0, 1, height, theme.octaveLineRgba[0], theme.octaveLineRgba[1], theme.octaveLineRgba[2], theme.octaveLineRgba[3], 0);
      }
    }

    // 2. Active target receptor glow at the hit line
    if (activeTargetMidis) {
      const [rr, rg, rb] = theme.receptorRgb;
      for (const midi of activeTargetMidis) {
        const idx = getDrumLaneIndex(midi);
        if (idx >= 0 && pads[idx]) {
          const p = pads[idx];
          this.pushQuad(p.x + 6, height - 10, p.width - 12, 10, rr, rg, rb, 0.25, 4);
        }
      }
    }

    // 3. Falling drum gems & wide Guitar Hero Kick bars (Kick drawn behind lane gems)
    const maxDur = getCachedMaxDuration(notes);
    const minStartTime = currentTime - maxDur - 60 / pixelsPerSecond;
    const startIdx = findFirstNoteIndex(notes, minStartTime);

    for (let pass = 0; pass < 2; pass++) {
      const drawGemsPass = pass === 1;

      for (let i = startIdx; i < notes.length; i++) {
        const note = notes[i];
        const lane = getDrumLaneByMidi(note.midiNumber);
        const laneIdx = getDrumLaneIndex(note.midiNumber);
        if (!lane || laneIdx < 0 || !pads[laneIdx]) continue;
        if (lane.isWideBar === drawGemsPass) continue;

        const timeDiff = note.startTime - currentTime;
        const [r, g, b] = lane.colorRgb;

        if (lane.isWideBar) {
          // Wide horizontal Kick bar spanning across inner highway
          const barH = 11;
          const barY = height - timeDiff * pixelsPerSecond - barH;
          if (barY + barH < -40) break;
          if (barY > height) continue;
          const barX = pads[1]?.x ?? 0;
          const barW = (pads[5] ? pads[5].x + pads[5].width : width) - barX;
          this.pushQuad(barX + 6, barY, Math.max(40, barW - 12), barH, r, g, b, 0.94, 5.5);
        } else {
          const pad = pads[laneIdx];
          const gemH = 20;
          const gemW = Math.min(pad.width - 16, 72);
          const gemX = pad.x + (pad.width - gemW) / 2;
          const gemY = height - timeDiff * pixelsPerSecond - gemH;
          if (gemY + gemH < -40) break;
          if (gemY > height) continue;
          this.pushQuad(gemX, gemY, gemW, gemH, r, g, b, 1.0, 9.0);
        }
      }
    }

    // 4. Hit sparks
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const alpha = Math.max(0, p.life / p.maxLife);
      this.pushQuad(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size, p.r, p.g, p.b, alpha, p.size * 0.5);
    }

    // 5. Hit line
    const [hr, hg, hb] = theme.hitLineRgb;
    this.pushQuad(0, height - 4, width, 4, hr, hg, hb, theme.hitLineGlowAlpha, 0);
    this.pushQuad(0, height - 2, width, 2, hr, hg, hb, 0.95, 0);

    // 6. Draw instanced quads
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(theme.stageBgRgb[0], theme.stageBgRgb[1], theme.stageBgRgb[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (this.instanceCount === 0) return;

    gl.useProgram(this.program);
    gl.uniform2f(this.uResolution, width, height);

    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuffer);

    const byteSize = this.instanceCount * FLOATS_PER_INSTANCE * 4;
    if (byteSize > this.allocatedBufferBytes) {
      this.allocatedBufferBytes = this.instanceData.byteLength;
      gl.bufferData(gl.ARRAY_BUFFER, this.allocatedBufferBytes, gl.DYNAMIC_DRAW);
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.instanceData.subarray(0, this.instanceCount * FLOATS_PER_INSTANCE));

    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.instanceCount);
    gl.bindVertexArray(null);
  }

  /**
   * Real 6-string Guitar Waterfall (E2 A2 D3 G3 B3 e4) falling onto the fretboard.
   */
  public renderGuitar(
    notes: SongNote[],
    currentTime: number,
    lanes: GuitarLaneRect[],
    width: number,
    height: number,
    pixelsPerSecond: number = 220,
    theme: AppTheme = THEMES.concert
  ): void {
    const gl = this.gl;
    if (!gl || !this.program || !this.vao || !this.instanceBuffer) return;
    if (width <= 0 || height <= 0) return;

    this.instanceCount = 0;

    // 1. 6 string guide lines
    for (let i = 0; i < lanes.length; i++) {
      const lane = lanes[i];
      const cx = lane.x + lane.width * 0.5;
      this.pushQuad(cx - 1, 0, 2, height, theme.octaveLineRgba[0], theme.octaveLineRgba[1], theme.octaveLineRgba[2], 0.35, 0);
    }

    // 2. Falling guitar gems (petik) & wide strum bars (genjreng)
    const maxDur = getCachedMaxDuration(notes);
    const minStartTime = currentTime - maxDur - 40 / pixelsPerSecond;
    const startIdx = findFirstNoteIndex(notes, minStartTime);

    let lastStrumTime = -999;
    for (let i = startIdx; i < notes.length; i++) {
      const note = notes[i];
      const mapped = mapMidiToGuitarStringFret(note.midiNumber, note.stringIndex);
      const lane = lanes[mapped.stringIndex];
      if (!lane) continue;

      const timeDiff = note.startTime - currentTime;
      const isStrum = Boolean(note.chordName);
      const gemH = isStrum ? 14 : 22;
      const gemY = height - timeDiff * pixelsPerSecond - gemH;
      if (gemY + gemH < -40) break;
      if (gemY > height) continue;

      const [r, g, b] = GUITAR_STRINGS[mapped.stringIndex].rgb;

      // Draw a subtle horizontal strum connector bar once per chord slice
      if (isStrum && Math.abs(note.startTime - lastStrumTime) > 0.02 && lanes.length === 6) {
        lastStrumTime = note.startTime;
        const barX = lanes[0].x;
        const barW = lanes[5].x + lanes[5].width - barX;
        this.pushQuad(barX, gemY + 3, barW, 8, 0.92, 0.84, 0.68, 0.28, 4.0);
      }

      const gemW = isStrum ? Math.min(lane.width * 0.72, 34) : Math.min(lane.width * 0.56, 26);
      const gemX = lane.x + (lane.width - gemW) * 0.5;
      this.pushQuad(gemX, gemY, gemW, gemH, r, g, b, 1.0, gemH * 0.5);

      if (Math.abs(timeDiff) <= 0.10 && gemY < height - 2) {
        const burst = 1 - Math.abs(timeDiff) / 0.10;
        this.pushQuad(gemX - 2, gemY - 2, gemW + 4, gemH + 4, 1.0, 1.0, 1.0, 0.45 * burst, gemH * 0.5);
      }
    }

    // 3. Hit line
    const [hr, hg, hb] = theme.hitLineRgb;
    this.pushQuad(0, height - 4, width, 4, hr, hg, hb, theme.hitLineGlowAlpha, 0);
    this.pushQuad(0, height - 2, width, 2, hr, hg, hb, 0.95, 0);

    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(theme.stageBgRgb[0], theme.stageBgRgb[1], theme.stageBgRgb[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (this.instanceCount === 0) return;

    gl.useProgram(this.program);
    gl.uniform2f(this.uResolution, width, height);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuffer);

    const byteSize = this.instanceCount * FLOATS_PER_INSTANCE * 4;
    if (byteSize > this.allocatedBufferBytes) {
      this.allocatedBufferBytes = this.instanceData.byteLength;
      gl.bufferData(gl.ARRAY_BUFFER, this.allocatedBufferBytes, gl.DYNAMIC_DRAW);
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.instanceData.subarray(0, this.instanceCount * FLOATS_PER_INSTANCE));
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.instanceCount);
    gl.bindVertexArray(null);
  }

  public spawnDrumSparks(pad: DrumPadRect, y: number): void {
    const cx = pad.x + pad.width / 2;
    const [r, g, b] = pad.lane.colorRgb;
    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI * (0.15 + Math.random() * 0.7);
      const speed = 60 + Math.random() * 110;
      const maxLife = 0.25 + Math.random() * 0.15;
      const warmSpark = Math.random() <= 0.35;
      this.particles.push({
        x: cx,
        y: y - 2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 4 + Math.random() * 4,
        r: warmSpark ? 0.97 : r,
        g: warmSpark ? 0.94 : g,
        b: warmSpark ? 0.88 : b,
        life: maxLife,
        maxLife,
      });
    }
  }
}
