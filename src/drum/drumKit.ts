export type DrumPieceId =
  | "crash"
  | "hihat"
  | "snare"
  | "kick"
  | "tom1"
  | "tom2"
  | "ride";

export interface DrumLane {
  id: DrumPieceId;
  midi: number;
  label: string;
  shortLabel: string;
  keyHint: string;
  keyCode: string;
  colorHex: string;
  colorRgb: [number, number, number];
  isCymbal: boolean;
  isWideBar: boolean;
  /** Percussion staff step offset from bottom line (E4-style = 0, top line = 8) */
  staffStep: number;
}

export interface DrumPadRect {
  lane: DrumLane;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DrumPieceLayout {
  lane: DrumLane;
  cx: number;
  cy: number;
  radius: number;
}

export const DRUM_LANES: readonly DrumLane[] = [
  {
    id: "crash",
    midi: 49,
    label: "Crash",
    shortLabel: "CR",
    keyHint: "A",
    keyCode: "a",
    colorHex: "#9b6bd6",
    colorRgb: [0.61, 0.42, 0.84], // Violet: Crash Peak
    isCymbal: true,
    isWideBar: false,
    staffStep: 9,
  },
  {
    id: "hihat",
    midi: 42,
    label: "Hi-Hat",
    shortLabel: "HH",
    keyHint: "S",
    keyCode: "s",
    colorHex: "#e5c547",
    colorRgb: [0.90, 0.77, 0.28], // Yellow: Hi-Hat Bright Rhythm
    isCymbal: true,
    isWideBar: false,
    staffStep: 8,
  },
  {
    id: "snare",
    midi: 38,
    label: "Snare",
    shortLabel: "SN",
    keyHint: "D",
    keyCode: "d",
    colorHex: "#e59838",
    colorRgb: [0.90, 0.60, 0.22], // Orange: Snare Warm Pulse
    isCymbal: false,
    isWideBar: false,
    staffStep: 5,
  },
  {
    id: "kick",
    midi: 36,
    label: "Kick",
    shortLabel: "KK",
    keyHint: "SPACE",
    keyCode: " ",
    colorHex: "#e05a47",
    colorRgb: [0.88, 0.35, 0.28], // Red: Kick Bass Anchor
    isCymbal: false,
    isWideBar: true,
    staffStep: 1,
  },
  {
    id: "tom1",
    midi: 48,
    label: "Tom 1",
    shortLabel: "T1",
    keyHint: "J",
    keyCode: "j",
    colorHex: "#4cae73",
    colorRgb: [0.30, 0.68, 0.45], // Green: High Tom Mid Balance
    isCymbal: false,
    isWideBar: false,
    staffStep: 6,
  },
  {
    id: "tom2",
    midi: 45,
    label: "Tom 2",
    shortLabel: "T2",
    keyHint: "K",
    keyCode: "k",
    colorHex: "#4a90d9",
    colorRgb: [0.29, 0.56, 0.85], // Blue: Mid Tom Melodic Calm
    isCymbal: false,
    isWideBar: false,
    staffStep: 3,
  },
  {
    id: "ride",
    midi: 51,
    label: "Ride",
    shortLabel: "RD",
    keyHint: "L",
    keyCode: "l",
    colorHex: "#e5c547",
    colorRgb: [0.90, 0.77, 0.28], // Yellow: Ride Shimmer
    isCymbal: true,
    isWideBar: false,
    staffStep: 7,
  },
];

export const DRUM_KEY_MAP: Record<string, number> = {
  a: 49,
  s: 42,
  d: 38,
  " ": 36,
  j: 48,
  k: 45,
  l: 51,
};

const LANE_BY_MIDI = new Map<number, DrumLane>(DRUM_LANES.map((l) => [l.midi, l]));
const LANE_INDEX_BY_MIDI = new Map<number, number>(DRUM_LANES.map((l, idx) => [l.midi, idx]));

/**
 * Normalizes General MIDI Channel 10 drum numbers to our 7 canonical drum lanes.
 */
export function normalizeDrumMidi(midiNumber: number): number {
  switch (midiNumber) {
    case 35:
    case 36:
      return 36; // Kick
    case 37:
    case 38:
    case 39:
    case 40:
      return 38; // Snare / Rimshot / Clap
    case 42:
    case 44:
    case 46:
      return 42; // Closed / Pedal / Open Hi-Hat
    case 48:
    case 50:
      return 48; // High / High-Mid Tom
    case 41:
    case 43:
    case 45:
    case 47:
      return 45; // Low-Mid / Floor Tom
    case 49:
    case 52:
    case 55:
    case 57:
      return 49; // Crash / China / Splash
    case 51:
    case 53:
    case 59:
      return 51; // Ride / Ride Bell
    default:
      return 38; // Fallback any unknown percussion hit to Snare
  }
}

export function getDrumLaneByMidi(midiNumber: number): DrumLane | undefined {
  return LANE_BY_MIDI.get(midiNumber);
}

export function getDrumLaneIndex(midiNumber: number): number {
  return LANE_INDEX_BY_MIDI.get(midiNumber) ?? -1;
}

export function calculateDrumPadPositions(canvasWidth: number, canvasHeight: number): DrumPadRect[] {
  const padWidth = canvasWidth / DRUM_LANES.length;
  return DRUM_LANES.map((lane, i) => ({
    lane,
    x: i * padWidth,
    y: 0,
    width: padWidth,
    height: canvasHeight,
  }));
}

export function hitTestDrumPad(pads: DrumPadRect[], x: number, y: number): number | null {
  for (let i = 0; i < pads.length; i++) {
    const p = pads[i];
    if (x >= p.x && x <= p.x + p.width && y >= p.y && y <= p.y + p.height) {
      return p.lane.midi;
    }
  }
  return null;
}

const KIT_COORDS: Record<DrumPieceId, { nx: number; ny: number; scale: number }> = {
  crash: { nx: 0.22, ny: 0.25, scale: 1.04 },
  hihat: { nx: 0.17, ny: 0.58, scale: 0.92 },
  snare: { nx: 0.31, ny: 0.72, scale: 1.02 },
  kick: { nx: 0.50, ny: 0.70, scale: 1.24 },
  tom1: { nx: 0.41, ny: 0.35, scale: 0.90 },
  tom2: { nx: 0.59, ny: 0.35, scale: 0.96 },
  ride: { nx: 0.79, ny: 0.34, scale: 1.14 },
};

/**
 * Computes ergonomic 2D acoustic drum kit coordinates (overhead/player perspective).
 */
export function calculateDrumKitLayout(width: number, height: number): DrumPieceLayout[] {
  const baseUnit = Math.min(width * 0.085, height * 0.17, 62);
  // Keep kit centered in a comfortable max aspect ratio on ultra-wide monitors
  const stageW = Math.min(width, height * 2.1);
  const offsetX = (width - stageW) * 0.5;

  return DRUM_LANES.map((lane) => {
    const c = KIT_COORDS[lane.id];
    return {
      lane,
      cx: offsetX + stageW * c.nx,
      cy: height * c.ny,
      radius: Math.max(24, baseUnit * c.scale),
    };
  });
}

export function hitTestDrumKit(pieces: DrumPieceLayout[], x: number, y: number): number | null {
  // Iterate reverse so cymbals/front pieces win if radii touch on compact screens
  for (let i = pieces.length - 1; i >= 0; i--) {
    const p = pieces[i];
    const dx = x - p.cx;
    const dy = y - p.cy;
    const hitR = p.radius * 1.12;
    if (dx * dx + dy * dy <= hitR * hitR) {
      return p.lane.midi;
    }
  }
  return null;
}
