export type ThemeId = "concert" | "manuscript" | "studio" | "neon";

export interface AppTheme {
  id: ThemeId;
  label: string;
  metaThemeColor: string;

  // Waterfall stage (WebGL2 + Canvas2D)
  stageBgHex: string;
  stageBgRgb: [number, number, number];
  octaveLineRgba: [number, number, number, number];
  blackLaneShadeAlpha: number;
  receptorRgb: [number, number, number];
  hitLineRgb: [number, number, number]; // Acoustic felt strip or hit bar
  hitLineGlowAlpha: number;

  // Hand note colors (RH & LH)
  rhWhiteHex: string;
  rhWhiteRgb: [number, number, number];
  rhBlackHex: string;
  rhBlackRgb: [number, number, number];
  lhWhiteHex: string;
  lhWhiteRgb: [number, number, number];
  lhBlackHex: string;
  lhBlackRgb: [number, number, number];

  // Piano keyboard materials
  whiteKeyStops: [string, string, string];
  blackKeyStops: [string, string, string];
  whiteKeyActiveRh: string;
  whiteKeyActiveLh: string;
  whiteKeyTargetRh: string;
  whiteKeyTargetLh: string;
  blackKeyActiveRh: string;
  blackKeyActiveLh: string;
  blackKeyTargetRh: string;
  blackKeyTargetLh: string;
  keyLabelIdle: string;
  keyLabelActive: string;
  rhGuideRgb: string;
  lhGuideRgb: string;
  feltStripHex: string;

  // Grand Staff (Sheet Music)
  staffBgCompact: string;
  staffBgFull: string;
  staffBandFill: string;
  staffDivider: string;
  staffBraceStroke: string;
  staffLineCompact: string;
  staffLineFull: string;
  staffBarline: string;
  staffLedger: string;
  staffPlayheadActive: string;
  staffPlayheadIdle: string;
  staffPlayheadHaloActive: string;
  staffPlayheadHaloIdle: string;
  staffTargetNoteHex: string;
  staffTargetHalo: string;
  staffFingerText: string;
  staffFingerTargetText: string;
}

function hexToNormRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const n = parseInt(clean, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export const THEMES: Record<ThemeId, AppTheme> = {
  concert: {
    id: "concert",
    label: "Theme: Concert Hall",
    metaThemeColor: "#1b1613",

    stageBgHex: "#161311",
    stageBgRgb: hexToNormRgb("#161311"),
    octaveLineRgba: [0.95, 0.89, 0.78, 0.055],
    blackLaneShadeAlpha: 0.24,
    receptorRgb: hexToNormRgb("#e6c387"),
    hitLineRgb: hexToNormRgb("#8f242b"), // Classic Steinway red keybed felt
    hitLineGlowAlpha: 0.32,

    // Warm Celadon Jade (RH) & Terracotta Ochre (LH)
    rhWhiteHex: "#5da897",
    rhWhiteRgb: hexToNormRgb("#5da897"),
    rhBlackHex: "#448778",
    rhBlackRgb: hexToNormRgb("#448778"),
    lhWhiteHex: "#d98448",
    lhWhiteRgb: hexToNormRgb("#d98448"),
    lhBlackHex: "#b8642f",
    lhBlackRgb: hexToNormRgb("#b8642f"),

    // Warm Ivory & Satin Ebony keys
    whiteKeyStops: ["#fbf7ee", "#f2eadb", "#ddd2be"],
    blackKeyStops: ["#2e2925", "#1d1917", "#0f0d0c"],
    whiteKeyActiveRh: "#7bc4b4",
    whiteKeyActiveLh: "#e69a63",
    whiteKeyTargetRh: "#dfeee9",
    whiteKeyTargetLh: "#f7e6d4",
    blackKeyActiveRh: "#5da897",
    blackKeyActiveLh: "#d98448",
    blackKeyTargetRh: "#4b8e7f",
    blackKeyTargetLh: "#c26e37",
    keyLabelIdle: "#7d7265",
    keyLabelActive: "#1f1a17",
    rhGuideRgb: "93, 168, 151",
    lhGuideRgb: "217, 132, 72",
    feltStripHex: "#8f242b",

    staffBgCompact: "#1d1815",
    staffBgFull: "#181411",
    staffBandFill: "rgba(245, 232, 210, 0.025)",
    staffDivider: "#332a24",
    staffBraceStroke: "rgba(242, 228, 206, 0.42)",
    staffLineCompact: "rgba(242, 228, 206, 0.20)",
    staffLineFull: "rgba(242, 228, 206, 0.26)",
    staffBarline: "rgba(242, 228, 206, 0.13)",
    staffLedger: "rgba(242, 228, 206, 0.42)",
    staffPlayheadActive: "#d6a65a",
    staffPlayheadIdle: "#a67c46",
    staffPlayheadHaloActive: "rgba(214, 166, 90, 0.22)",
    staffPlayheadHaloIdle: "rgba(166, 124, 70, 0.14)",
    staffTargetNoteHex: "#f0cf8e",
    staffTargetHalo: "rgba(240, 207, 142, 0.24)",
    staffFingerText: "rgba(244, 235, 220, 0.78)",
    staffFingerTargetText: "#fffaf0",
  },

  manuscript: {
    id: "manuscript",
    label: "Theme: Ivory Manuscript",
    metaThemeColor: "#e8dfd0",

    stageBgHex: "#eae2d3",
    stageBgRgb: hexToNormRgb("#eae2d3"),
    octaveLineRgba: [0.22, 0.17, 0.12, 0.08],
    blackLaneShadeAlpha: 0.06,
    receptorRgb: hexToNormRgb("#b57c36"),
    hitLineRgb: hexToNormRgb("#8a2229"),
    hitLineGlowAlpha: 0.22,

    rhWhiteHex: "#3d8577",
    rhWhiteRgb: hexToNormRgb("#3d8577"),
    rhBlackHex: "#2c695d",
    rhBlackRgb: hexToNormRgb("#2c695d"),
    lhWhiteHex: "#c76b34",
    lhWhiteRgb: hexToNormRgb("#c76b34"),
    lhBlackHex: "#9e4f21",
    lhBlackRgb: hexToNormRgb("#9e4f21"),

    whiteKeyStops: ["#fdfbf6", "#f5eee0", "#e2d8c5"],
    blackKeyStops: ["#332e2a", "#211d1a", "#12100e"],
    whiteKeyActiveRh: "#69b0a1",
    whiteKeyActiveLh: "#df8b57",
    whiteKeyTargetRh: "#d7ebe6",
    whiteKeyTargetLh: "#f5e1cf",
    blackKeyActiveRh: "#3d8577",
    blackKeyActiveLh: "#c76b34",
    blackKeyTargetRh: "#2f6e62",
    blackKeyTargetLh: "#a85626",
    keyLabelIdle: "#786d5f",
    keyLabelActive: "#1c1815",
    rhGuideRgb: "61, 133, 119",
    lhGuideRgb: "199, 107, 52",
    feltStripHex: "#8a2229",

    staffBgCompact: "#f5efe3",
    staffBgFull: "#f7f2e7",
    staffBandFill: "rgba(60, 45, 28, 0.028)",
    staffDivider: "#d4c8b4",
    staffBraceStroke: "rgba(42, 33, 24, 0.55)",
    staffLineCompact: "rgba(42, 33, 24, 0.24)",
    staffLineFull: "rgba(42, 33, 24, 0.30)",
    staffBarline: "rgba(42, 33, 24, 0.16)",
    staffLedger: "rgba(42, 33, 24, 0.48)",
    staffPlayheadActive: "#9e3b33",
    staffPlayheadIdle: "#8c6538",
    staffPlayheadHaloActive: "rgba(158, 59, 51, 0.16)",
    staffPlayheadHaloIdle: "rgba(140, 101, 56, 0.12)",
    staffTargetNoteHex: "#9e3b33",
    staffTargetHalo: "rgba(158, 59, 51, 0.18)",
    staffFingerText: "rgba(38, 30, 22, 0.78)",
    staffFingerTargetText: "#1f1812",
  },

  studio: {
    id: "studio",
    label: "Theme: Nordic Studio",
    metaThemeColor: "#202225",

    stageBgHex: "#1b1d20",
    stageBgRgb: hexToNormRgb("#1b1d20"),
    octaveLineRgba: [1, 1, 1, 0.05],
    blackLaneShadeAlpha: 0.2,
    receptorRgb: hexToNormRgb("#d6b88d"),
    hitLineRgb: hexToNormRgb("#9e4238"),
    hitLineGlowAlpha: 0.28,

    rhWhiteHex: "#6294b5",
    rhWhiteRgb: hexToNormRgb("#6294b5"),
    rhBlackHex: "#497694",
    rhBlackRgb: hexToNormRgb("#497694"),
    lhWhiteHex: "#d48756",
    lhWhiteRgb: hexToNormRgb("#d48756"),
    lhBlackHex: "#b36839",
    lhBlackRgb: hexToNormRgb("#b36839"),

    whiteKeyStops: ["#f7f7f5", "#ededeb", "#d8d8d4"],
    blackKeyStops: ["#2e3136", "#1f2125", "#111315"],
    whiteKeyActiveRh: "#7eadcc",
    whiteKeyActiveLh: "#e39d70",
    whiteKeyTargetRh: "#ddeaf2",
    whiteKeyTargetLh: "#f6e6da",
    blackKeyActiveRh: "#6294b5",
    blackKeyActiveLh: "#d48756",
    blackKeyTargetRh: "#4f7e9e",
    blackKeyTargetLh: "#ba6f40",
    keyLabelIdle: "#767b82",
    keyLabelActive: "#181a1d",
    rhGuideRgb: "98, 148, 181",
    lhGuideRgb: "212, 135, 86",
    feltStripHex: "#9e4238",

    staffBgCompact: "#222529",
    staffBgFull: "#1e2024",
    staffBandFill: "rgba(255, 255, 255, 0.02)",
    staffDivider: "#32363c",
    staffBraceStroke: "rgba(235, 237, 240, 0.42)",
    staffLineCompact: "rgba(235, 237, 240, 0.20)",
    staffLineFull: "rgba(235, 237, 240, 0.25)",
    staffBarline: "rgba(235, 237, 240, 0.13)",
    staffLedger: "rgba(235, 237, 240, 0.42)",
    staffPlayheadActive: "#d48756",
    staffPlayheadIdle: "#8c939c",
    staffPlayheadHaloActive: "rgba(212, 135, 86, 0.2)",
    staffPlayheadHaloIdle: "rgba(140, 147, 156, 0.14)",
    staffTargetNoteHex: "#e8c590",
    staffTargetHalo: "rgba(232, 197, 144, 0.22)",
    staffFingerText: "rgba(235, 237, 240, 0.76)",
    staffFingerTargetText: "#ffffff",
  },

  neon: {
    id: "neon",
    label: "Theme: Midnight Neon",
    metaThemeColor: "#08090e",

    stageBgHex: "#0c0e17",
    stageBgRgb: [0.047, 0.055, 0.09],
    octaveLineRgba: [1, 1, 1, 0.06],
    blackLaneShadeAlpha: 0.24,
    receptorRgb: [1.0, 0.92, 0.55],
    hitLineRgb: [1.0, 0.0, 0.5],
    hitLineGlowAlpha: 0.25,

    rhWhiteHex: "#00d2d3",
    rhWhiteRgb: hexToNormRgb("#00d2d3"),
    rhBlackHex: "#e056fd",
    rhBlackRgb: hexToNormRgb("#e056fd"),
    lhWhiteHex: "#ff9f43",
    lhWhiteRgb: hexToNormRgb("#ff9f43"),
    lhBlackHex: "#e17055",
    lhBlackRgb: hexToNormRgb("#e17055"),

    whiteKeyStops: ["#f8f9fa", "#edf2f7", "#d2d6dc"],
    blackKeyStops: ["#2d3436", "#1e272e", "#0d1117"],
    whiteKeyActiveRh: "#00e5e6",
    whiteKeyActiveLh: "#ffb142",
    whiteKeyTargetRh: "#d8fbfb",
    whiteKeyTargetLh: "#fff0c2",
    blackKeyActiveRh: "#ff007f",
    blackKeyActiveLh: "#e17055",
    blackKeyTargetRh: "#a55eea",
    blackKeyTargetLh: "#fdcb6e",
    keyLabelIdle: "#718096",
    keyLabelActive: "#1e272e",
    rhGuideRgb: "0, 210, 211",
    lhGuideRgb: "255, 159, 67",
    feltStripHex: "#ff007f",

    staffBgCompact: "#121624",
    staffBgFull: "#0e121f",
    staffBandFill: "rgba(255, 255, 255, 0.022)",
    staffDivider: "#2f3542",
    staffBraceStroke: "rgba(255, 255, 255, 0.45)",
    staffLineCompact: "rgba(255, 255, 255, 0.22)",
    staffLineFull: "rgba(255, 255, 255, 0.28)",
    staffBarline: "rgba(255, 255, 255, 0.14)",
    staffLedger: "rgba(255, 255, 255, 0.45)",
    staffPlayheadActive: "#00d2d3",
    staffPlayheadIdle: "#ff007f",
    staffPlayheadHaloActive: "rgba(0, 210, 211, 0.25)",
    staffPlayheadHaloIdle: "rgba(255, 0, 127, 0.2)",
    staffTargetNoteHex: "#ffeaa7",
    staffTargetHalo: "rgba(255, 234, 167, 0.28)",
    staffFingerText: "rgba(255, 255, 255, 0.72)",
    staffFingerTargetText: "#ffffff",
  },
};

export const DEFAULT_THEME_ID: ThemeId = "concert";

const THEME_STORAGE_KEY = "piano-hero:theme";

export function loadSavedThemeId(): ThemeId {
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(THEME_STORAGE_KEY);
      if (raw === "concert" || raw === "manuscript" || raw === "studio" || raw === "neon") {
        return raw;
      }
    }
  } catch {
    // ignore storage restrictions
  }
  return DEFAULT_THEME_ID;
}

export function saveThemeId(id: ThemeId): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(THEME_STORAGE_KEY, id);
    }
  } catch {
    // ignore storage restrictions
  }
}
