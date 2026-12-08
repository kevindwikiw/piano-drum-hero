import { STARTER_SONGS } from "./song/starterSongs";
import { STARTER_DRUM_SONGS } from "./drum/starterDrumSongs";
import { STARTER_GUITAR_SONGS } from "./guitar/starterGuitarSongs";
import {
  calculateGuitarLanePositions,
  mapMidiToGuitarStringFret,
  type GuitarLaneRect,
} from "./guitar/guitarKit";
import { AcousticGuitarSynth } from "./audio/guitarSynth";
import { GuitarFretboardRenderer, hitTestGuitarFretboard } from "./render/GuitarFretboardRenderer";
import { GuitarStaffRenderer } from "./render/GuitarStaffRenderer";
import {
  DRUM_KEY_MAP,
  calculateDrumKitLayout,
  getDrumLaneByMidi,
  hitTestDrumKit,
  normalizeDrumMidi,
  type DrumPieceLayout,
} from "./drum/drumKit";
import { DrumSynth } from "./audio/drumSynth";
import { PianoSynth } from "./audio/pianoSynth";
import { collectNotesInWindow } from "./audio/demoPlayback";
import { partitionSongHands } from "./song/handSplitter";
import { assignSongFingering, getUpcomingHandGuide, type FingeringStyle } from "./song/fingering";
import { computeSongDifficultyRating, getEffectiveTier } from "./song/difficulty";
import { loadCustomSongs, saveCustomSong } from "./song/songLibrary";
import { GameEngine, type HandPracticeMode } from "./game/GameEngine";
import { calculateKeyPositions, PianoRenderer, type HandGuideState } from "./render/PianoRenderer";
import { DrumKitRenderer } from "./render/DrumKitRenderer";
import { WaterfallRenderer } from "./render/WaterfallRenderer";
import { WebGLWaterfallRenderer } from "./render/WebGLWaterfallRenderer";
import { StaffRenderer } from "./render/StaffRenderer";
import { DrumStaffRenderer } from "./render/DrumStaffRenderer";
import { THEMES, loadSavedThemeId, saveThemeId, type ThemeId } from "./render/themes";
import { findFirstNoteIndex, getCachedMaxDuration } from "./render/noteWindow";
import { MicrophoneInputProvider } from "./input/MicrophoneInputProvider";
import { WebMidiInputProvider } from "./input/WebMidiInputProvider";
import { MockInputProvider } from "./input/MockInputProvider";
import { parseMidiFile } from "./ui/midiLoader";
import { parseMusicXml } from "./ui/musicXmlLoader";
import { midiToNoteName } from "./core/notes";

// Elements (GPU WebGL2 for Waterfall, VSync-locked Canvas 2D for Piano & Staff)
const canvas = document.getElementById("game-canvas") as HTMLCanvasElement;
const glWaterfall = new WebGLWaterfallRenderer(canvas);
const ctx = glWaterfall.isSupported()
  ? null
  : (canvas.getContext("2d", { alpha: false }) || canvas.getContext("2d"));
const pianoCanvas = document.getElementById("piano-canvas") as HTMLCanvasElement;
const pianoCtx = (pianoCanvas.getContext("2d", { alpha: false }) || pianoCanvas.getContext("2d"))!;
const drumCanvas = document.getElementById("drum-canvas") as HTMLCanvasElement;
const drumCtx = (drumCanvas.getContext("2d", { alpha: false }) || drumCanvas.getContext("2d"))!;
const guitarCanvas = document.getElementById("guitar-canvas") as HTMLCanvasElement;
const guitarCtx = (guitarCanvas.getContext("2d", { alpha: false }) || guitarCanvas.getContext("2d"))!;
const staffCanvas = document.getElementById("staff-canvas") as HTMLCanvasElement;
const staffCtx = (staffCanvas.getContext("2d", { alpha: false }) || staffCanvas.getContext("2d"))!;
const staffContainer = document.getElementById("staff-container") as HTMLElement;
const selectInstrument = document.getElementById("select-instrument") as HTMLSelectElement;
const selectSong = document.getElementById("select-song") as HTMLSelectElement;
const launcherOverlay = document.getElementById("launcher-overlay") as HTMLDivElement;
const btnOpenLauncher = document.getElementById("btn-open-launcher") as HTMLButtonElement;
const btnCloseLauncher = document.getElementById("btn-close-launcher") as HTMLButtonElement;
const launcherInstruments = document.getElementById("launcher-instruments") as HTMLDivElement;
const launcherSearch = document.getElementById("launcher-search") as HTMLInputElement;
const launcherTiers = document.getElementById("launcher-tiers") as HTMLDivElement;
const launcherSongs = document.getElementById("launcher-songs") as HTMLDivElement;
const adminOverlay = document.getElementById("admin-overlay") as HTMLDivElement | null;
const btnAdminBack = document.getElementById("btn-admin-back") as HTMLButtonElement | null;
const adminLoginBox = document.getElementById("admin-login-box") as HTMLDivElement | null;
const adminUnlockStep = document.getElementById("admin-unlock-step") as HTMLDivElement | null;
const adminUserStep = document.getElementById("admin-user-step") as HTMLDivElement | null;
const adminPinDots = document.getElementById("admin-pin-dots") as HTMLDivElement | null;
const btnPinClear = document.getElementById("btn-pin-clear") as HTMLButtonElement | null;
const btnPinBack = document.getElementById("btn-pin-back") as HTMLButtonElement | null;
const adminUserInput = document.getElementById("admin-user-input") as HTMLInputElement | null;
const adminPassInput = document.getElementById("admin-pass-input") as HTMLInputElement | null;
const btnAdminLogin = document.getElementById("btn-admin-login") as HTMLButtonElement | null;
const adminAuthError = document.getElementById("admin-auth-error") as HTMLDivElement | null;
const adminSessionBar = document.getElementById("admin-session-bar") as HTMLDivElement | null;
const adminUserBadge = document.getElementById("admin-user-badge") as HTMLSpanElement | null;
const btnAdminLogout = document.getElementById("btn-admin-logout") as HTMLButtonElement | null;
const adminList = document.getElementById("admin-list") as HTMLDivElement | null;
const rowHand = document.getElementById("row-hand") as HTMLElement | null;
const rowFingering = document.getElementById("row-fingering") as HTMLElement | null;
const rowGuitarTone = document.getElementById("row-guitar-tone") as HTMLElement | null;
const rowView = document.getElementById("row-view") as HTMLElement | null;
const hudTitle = document.querySelector(".hud-title") as HTMLElement | null;
const selectMode = document.getElementById("select-mode") as HTMLSelectElement;
const selectHand = document.getElementById("select-hand") as HTMLSelectElement;
const selectFingering = document.getElementById("select-fingering") as HTMLSelectElement | null;
const selectGuitarTone = document.getElementById("select-guitar-tone") as HTMLSelectElement | null;
const btnMicTest = document.getElementById("btn-mic-test") as HTMLButtonElement | null;
const micTestStatus = document.getElementById("mic-test-status") as HTMLSpanElement | null;
const selectView = document.getElementById("select-view") as HTMLSelectElement;
const selectReadingAid = document.getElementById("select-reading-aid") as HTMLSelectElement | null;
const selectTheme = document.getElementById("select-theme") as HTMLSelectElement;
const metaThemeColor = document.getElementById("meta-theme-color") as HTMLMetaElement | null;
const selectInput = document.getElementById("select-input") as HTMLSelectElement;
const btnUpload = document.getElementById("btn-upload") as HTMLButtonElement;
const fileInput = document.getElementById("file-input") as HTMLInputElement;
const btnTogglePlay = document.getElementById("btn-toggle-play") as HTMLButtonElement;
const btnDemo = document.getElementById("btn-demo") as HTMLButtonElement | null;
const btnRestart = document.getElementById("btn-restart") as HTMLButtonElement;
const btnSettings = document.getElementById("btn-settings") as HTMLButtonElement | null;
const settingsPopover = document.getElementById("settings-popover") as HTMLElement | null;
const hudScore = document.getElementById("hud-score") as HTMLElement;
const hudCombo = document.getElementById("hud-combo") as HTMLElement;
const hudTime = document.getElementById("hud-time") as HTMLElement | null;
const hudTarget = document.getElementById("hud-target") as HTMLElement;
const statusToast = document.getElementById("status-toast") as HTMLElement;
const dropzone = document.getElementById("dropzone") as HTMLElement;
const countdownOverlay = document.getElementById("countdown-overlay") as HTMLElement;
const countdownPill = document.getElementById("countdown-pill") as HTMLElement;
const countdownNum = document.getElementById("countdown-num") as HTMLElement;
const countdownSub = document.getElementById("countdown-sub") as HTMLElement;
const endOverlay = document.getElementById("end-overlay") as HTMLElement;
const endSongName = document.getElementById("end-song-name") as HTMLElement;
const endScore = document.getElementById("end-score") as HTMLElement;
const endCombo = document.getElementById("end-combo") as HTMLElement;
const endHits = document.getElementById("end-hits") as HTMLElement;
const btnEndClose = document.getElementById("btn-end-close") as HTMLButtonElement;
const btnEndReplay = document.getElementById("btn-end-replay") as HTMLButtonElement;
const timelineSlider = document.getElementById("timeline-slider") as HTMLInputElement;
const timelineCur = document.getElementById("timeline-cur") as HTMLElement;
const timelineTotal = document.getElementById("timeline-total") as HTMLElement;
const selectSpeed = document.getElementById("select-speed") as HTMLSelectElement | null;
const btnMetronome = document.getElementById("btn-metronome") as HTMLButtonElement | null;
const btnAbLoop = document.getElementById("btn-ab-loop") as HTMLButtonElement | null;

const FINGERING_STORAGE_KEY = "piano-hero:fingering";
function loadSavedFingeringStyle(): FingeringStyle {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(FINGERING_STORAGE_KEY) : null;
    if (raw === "standard" || raw === "anchored" || raw === "relaxed" || raw === "off") return raw;
  } catch {
    // ignore
  }
  return "standard";
}

let currentFingeringStyle: FingeringStyle = loadSavedFingeringStyle();
if (selectFingering) {
  selectFingering.value = currentFingeringStyle;
}

const READING_AID_STORAGE_KEY = "piano-hero:reading-aid";
function loadSavedBeginnerAids(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(READING_AID_STORAGE_KEY) === "beginner";
  } catch {
    return false;
  }
}
let beginnerAidsEnabled = loadSavedBeginnerAids();
if (selectReadingAid) {
  selectReadingAid.value = beginnerAidsEnabled ? "beginner" : "standard";
}

let metronomeEnabled = false;
let lastMetronomeBeat = -1;
let abLoopStart: number | null = null;
let abLoopEnd: number | null = null;

function syncAbLoopUI() {
  if (abLoopStart !== null && abLoopEnd !== null && abLoopEnd > abLoopStart + 0.1) {
    engine.setAbLoop({ start: abLoopStart, end: abLoopEnd });
    if (btnAbLoop) {
      btnAbLoop.textContent = "Clear A–B";
      btnAbLoop.classList.add("active");
    }
  } else if (abLoopStart !== null) {
    engine.setAbLoop(null);
    if (btnAbLoop) {
      btnAbLoop.textContent = "Set B";
      btnAbLoop.classList.add("active");
    }
  } else {
    engine.setAbLoop(null);
    if (btnAbLoop) {
      btnAbLoop.textContent = "Loop A–B";
      btnAbLoop.classList.remove("active");
    }
  }
  forceRender = true;
}

if (selectSpeed) {
  selectSpeed.addEventListener("change", () => {
    const rate = parseFloat(selectSpeed.value) || 1;
    engine.setPlaybackRate(rate);
    showToast(`Speed: ${rate}x`);
  });
}

if (btnMetronome) {
  btnMetronome.addEventListener("click", () => {
    metronomeEnabled = !metronomeEnabled;
    lastMetronomeBeat = -1;
    btnMetronome.classList.toggle("active", metronomeEnabled);
    btnMetronome.setAttribute("aria-pressed", String(metronomeEnabled));
    showToast(metronomeEnabled ? "Metronome: ON" : "Metronome: OFF");
  });
}

if (btnAbLoop) {
  btnAbLoop.addEventListener("click", () => {
    const t = engine.getCurrentTime();
    if (abLoopStart === null) {
      abLoopStart = t;
      abLoopEnd = null;
      showToast("Loop Point A set — click again for B");
    } else if (abLoopEnd === null) {
      if (t > abLoopStart + 0.3) {
        abLoopEnd = t;
        showToast("A–B Loop active");
      } else {
        // Default 4-beat loop if clicked at same spot
        const beatSec = 60 / (currentSong.bpm || 120);
        abLoopEnd = abLoopStart + beatSec * 4;
        showToast("1-bar A–B Loop active");
      }
    } else {
      abLoopStart = null;
      abLoopEnd = null;
      showToast("A–B Loop cleared");
    }
    syncAbLoopUI();
  });
}

if (staffCanvas) {
  staffCanvas.addEventListener("click", (e) => {
    if (currentInstrument !== "piano" || viewMode !== "staff") return;
    const rect = staffCanvas.getBoundingClientRect();
    const hit = staffRenderer.hitTestPage(e.clientX - rect.left, e.clientY - rect.top);
    if (!hit) return;
    if (hit.type === "prevPage") {
      staffRenderer.shiftPage(-1);
      forceRender = true;
    } else if (hit.type === "nextPage") {
      staffRenderer.shiftPage(1);
      forceRender = true;
    } else if (hit.type === "measure") {
      staffRenderer.resetPageOverride();
      engine.seekTo(hit.startTime);
      syncTransportUI(hit.startTime);
      forceRender = true;
      showToast(`Jumped to M${hit.measureIdx + 1}`);
    }
  });
}

// Helper to create playable song with hand partitioning & ergonomic fingering (1-5) for Piano,
// or normalized 7-lane General MIDI percussion tracks for Drum.
function createPlayableSong(baseSong: import("./song/types").Song) {
  if (currentInstrument === "guitar" || baseSong.instrument === "guitar") {
    return { ...baseSong, instrument: "guitar" as const };
  }
  if (currentInstrument === "drum" || baseSong.instrument === "drum") {
    const drumTracks = baseSong.tracks.filter((t) => t.isDrum);
    const sourceTracks = drumTracks.length > 0 ? drumTracks : baseSong.tracks;
    return {
      ...baseSong,
      instrument: "drum" as const,
      tracks: sourceTracks.map((t) => ({
        ...t,
        isDrum: true,
        notes: t.notes.map((n) => ({
          ...n,
          midiNumber: normalizeDrumMidi(n.midiNumber),
          hand: "right" as const,
        })),
      })),
    };
  }
  return assignSongFingering(partitionSongHands(baseSong), currentFingeringStyle);
}

// State
let currentInstrument: "piano" | "drum" | "guitar" = "piano";
let customSongs = loadCustomSongs();
let songs = [...STARTER_SONGS, ...customSongs];
let currentSong = createPlayableSong(songs[0]);
const engine = new GameEngine(currentSong, { mode: "wait", handMode: "both" });

function getSongsForInstrument(inst: "piano" | "drum" | "guitar"): import("./song/types").Song[] {
  if (inst === "guitar") {
    const customGuitars = customSongs.filter((s) => s.instrument === "guitar");
    return [...STARTER_GUITAR_SONGS, ...customGuitars];
  }
  if (inst === "drum") {
    const customDrums = customSongs.filter((s) => s.instrument === "drum" || s.tracks.some((t) => t.isDrum));
    return [...STARTER_DRUM_SONGS, ...customDrums];
  }
  const customPianos = customSongs.filter((s) => s.instrument !== "drum" && s.instrument !== "guitar");
  return [...STARTER_SONGS, ...customPianos];
}

const micProvider = new MicrophoneInputProvider();
let micTesting = false;
if (btnMicTest && micTestStatus) {
  btnMicTest.addEventListener("click", async () => {
    if (micTesting) {
      micProvider.stop();
      micTesting = false;
      btnMicTest.textContent = "Test Mic";
      micTestStatus.textContent = "Tap Test & play a note";
      return;
    }
    micTesting = true;
    btnMicTest.textContent = "Stop";
    micTestStatus.textContent = "Listening... play C4 / A4";
    try {
      micProvider.setExpectedNotes([]);
      await micProvider.start((ev) => {
        if (ev.type === "noteOn" && micTestStatus) {
          micTestStatus.textContent = `Heard: ${ev.note} ✓`;
          micTestStatus.style.color = "#4ade80";
        }
      });
    } catch {
      micTesting = false;
      btnMicTest.textContent = "Test Mic";
      micTestStatus.textContent = "Mic denied / unavailable";
      micTestStatus.style.color = "#f87171";
    }
  });
}
const midiProvider = new WebMidiInputProvider();
const mockProvider = new MockInputProvider();
let activeProvider: import("./input/types").InputProvider = micProvider;

const pianoRenderer = new PianoRenderer();
const drumKitRenderer = new DrumKitRenderer();
const drumSynth = new DrumSynth();
const pianoSynth = new PianoSynth();
const guitarRenderer = new GuitarFretboardRenderer();
const guitarStaffRenderer = new GuitarStaffRenderer();
const guitarSynth = new AcousticGuitarSynth();
const savedGuitarTone = (localStorage.getItem("guitarTone") || "acoustic") as import("./audio/guitarSynth").GuitarTone;
guitarSynth.setTone(savedGuitarTone);
if (rowGuitarTone) {
  rowGuitarTone.style.display = "none";
}
if (selectGuitarTone) {
  selectGuitarTone.value = savedGuitarTone;
  selectGuitarTone.addEventListener("change", () => {
    const tone = selectGuitarTone.value as import("./audio/guitarSynth").GuitarTone;
    guitarSynth.setTone(tone);
    localStorage.setItem("guitarTone", tone);
  });
}
let cachedGuitarLanes: GuitarLaneRect[] = [];
let cachedGuitarLanesW = 0;
const waterfallRenderer = new WaterfallRenderer();
const staffRenderer = new StaffRenderer();
const drumStaffRenderer = new DrumStaffRenderer();

let cachedDrumPieces: DrumPieceLayout[] = [];
let cachedDrumKitKey = "";

const activeKeys = new Set<number>();
let isPlaying = false;
let isDemoPlaying = false;
let demoPrevTime = -0.001;
const reusableDemoNotes: import("./song/types").SongNote[] = [];
let isCountingDown = false;
let countdownTimers: number[] = [];
let hasShownEndOverlay = false;
let lastTimestamp = 0;
let cachedLayout: ReturnType<typeof calculateKeyPositions> | null = null;
let cachedLayoutKey = "";
let cachedMinMidi = 48;
let cachedMaxMidi = 84;
let lastRenderedTime = -1;
let lastRenderedActiveKeyCount = -1;
let lastPianoHash = -1;
let forceRender = true;
type ViewMode = "both" | "waterfall" | "staff";
let viewMode: ViewMode = "both";
let currentTheme = THEMES[loadSavedThemeId()];

function applyTheme(id: ThemeId) {
  currentTheme = THEMES[id] ?? THEMES.concert;
  document.documentElement.dataset.theme = currentTheme.id;
  if (metaThemeColor) {
    metaThemeColor.content = currentTheme.metaThemeColor;
  }
  if (selectTheme && selectTheme.value !== currentTheme.id) {
    selectTheme.value = currentTheme.id;
  }
  lastPianoHash = -1;
  forceRender = true;
}
applyTheme(currentTheme.id);
const reusableExpectedMidis: number[] = [];
const reusableHitTargetMidis = new Set<number>();
const reusableTargets: import("./song/types").SongNote[] = [];
let lastHudScore = "";
let lastHudCombo = "";
let lastHudTime = "";
let lastHudTarget = "";
let cachedSongDuration = 0;
let isScrubbing = false;
let lastTimelineSynced = -1;

function syncTimelineUI(timeSec: number) {
  const dur = Math.max(1, cachedSongDuration);
  const clamped = Math.max(0, Math.min(dur, timeSec));
  const pct = (clamped / dur) * 100;
  timelineSlider.value = clamped.toFixed(2);
  timelineSlider.style.setProperty("--progress", `${pct.toFixed(2)}%`);
  timelineCur.textContent = formatTime(clamped);
}

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}
const reusableTargetMidis = new Set<number>();
const reusableTargetHands = new Map<number, import("./song/types").Hand>();
const reusableTargetFingers = new Map<number, number>();
const reusableTargetAnchors = new Map<number, number>();
const reusableTargetStrings = new Map<number, number>();
const reusableRhFingers: number[] = [];
const reusableLhFingers: number[] = [];
const reusableRhFingerToMidi = new Map<number, number>();
const reusableLhFingerToMidi = new Map<number, number>();
const persistentHandGuides: { left: HandGuideState | null; right: HandGuideState | null } = {
  left: null,
  right: null,
};

function updateSongMidiRange() {
  forceRender = true;
  hasShownEndOverlay = false;
  closeEndOverlay();
  pianoRenderer.resetHandAnimation();
  persistentHandGuides.left = null;
  persistentHandGuides.right = null;
  const songNotes = engine.getNotes();
  if (songNotes.length === 0) {
    cachedMinMidi = 48;
    cachedMaxMidi = 84;
    cachedSongDuration = currentSong.duration || 0;
    return;
  }
  let min = 108;
  let max = 21;
  let maxEnd = currentSong.duration || 0;
  for (let i = 0; i < songNotes.length; i++) {
    const n = songNotes[i];
    const m = n.midiNumber;
    if (m < min) min = m;
    if (m > max) max = m;
    const end = n.startTime + n.duration;
    if (end > maxEnd) maxEnd = end;
  }
  cachedMinMidi = Math.max(21, min - 3);
  cachedMaxMidi = Math.min(108, max + 3);
  cachedSongDuration = maxEnd;
  timelineSlider.max = String(Math.max(1, cachedSongDuration));
  timelineTotal.textContent = formatTime(cachedSongDuration);
  syncTimelineUI(0);
}
updateSongMidiRange();

// Load shared community songs from Turso DB (/api/songs) in the background
async function loadCommunitySongs() {
  try {
    const res = await fetch("/api/songs");
    if (!res.ok) return;
    const data = (await res.json()) as { songs?: import("./song/types").Song[] };
    if (!Array.isArray(data.songs) || data.songs.length === 0) return;

    const starterById = new Map<string, import("./song/types").Song>();
    for (const s of [...STARTER_SONGS, ...STARTER_DRUM_SONGS, ...STARTER_GUITAR_SONGS]) {
      starterById.set(s.id, s);
    }
    const customById = new Map(customSongs.map((s) => [s.id, s]));
    let changed = false;
    for (const remote of data.songs) {
      const starter = starterById.get(remote.id);
      if (starter) {
        if (starter.title !== remote.title || starter.artist !== remote.artist || starter.bpm !== remote.bpm) {
          starter.title = remote.title;
          starter.artist = remote.artist;
          starter.bpm = remote.bpm;
          changed = true;
        }
        continue;
      }
      const existing = customById.get(remote.id);
      if (existing) {
        if (existing.title !== remote.title || existing.artist !== remote.artist || existing.bpm !== remote.bpm) {
          existing.title = remote.title;
          existing.artist = remote.artist;
          existing.bpm = remote.bpm;
          changed = true;
        }
      } else {
        customSongs.push(remote);
        customById.set(remote.id, remote);
        changed = true;
      }
    }
    if (changed) {
      songs = getSongsForInstrument(currentInstrument);
      const prevVal = selectSong.value;
      populateSongSelector();
      selectSong.value = prevVal;
      updateSongButtonLabel();
    }
  } catch {
    // Offline or local dev without server.ts — localStorage still works seamlessly
  }
}
void loadCommunitySongs();
function populateSongSelector() {
  selectSong.innerHTML = "";
  const groups = new Map<string, { label: string; items: { song: import("./song/types").Song; idx: number }[] }>();

  songs.forEach((song, idx) => {
    const key = song.tier ? `tier-${song.tier}` : "custom";
    const label = song.tierLabel ?? (song.tier ? `Tier ${song.tier}` : "Custom & Community");
    let group = groups.get(key);
    if (!group) {
      group = { label, items: [] };
      groups.set(key, group);
    }
    group.items.push({ song, idx });
  });

  for (const group of groups.values()) {
    const optgroup = document.createElement("optgroup");
    optgroup.label = group.label;
    for (const { song, idx } of group.items) {
      const opt = document.createElement("option");
      opt.value = idx.toString();
      const lv = computeSongDifficultyRating(song);
      opt.textContent = `[Lv.${lv}] ${song.title} (${song.artist})`;
      optgroup.appendChild(opt);
    }
    selectSong.appendChild(optgroup);
  }
}
populateSongSelector();

// Keyboard map fallback for testing on computer keys (White keys: A, S, D, F, G, H, J, K -> C4 to C5)
const KEYBOARD_MAP: Record<string, number> = {
  a: 60, // C4
  w: 61, // C#4
  s: 62, // D4
  e: 63, // D#4
  d: 64, // E4
  f: 65, // F4
  t: 66, // F#4
  g: 67, // G4
  y: 68, // G#4
  h: 69, // A4
  u: 70, // A#4
  j: 71, // B4
  k: 72, // C5
};

// Multi-touch / Pointer input directly on #piano-canvas (supports iPad touchscreen & mouse)
const pointerToMidi = new Map<number, number>();

function hitTestInstrumentInput(clientX: number, clientY: number): number | null {
  if (currentInstrument === "drum") {
    const rect = drumCanvas.getBoundingClientRect();
    return hitTestDrumKit(cachedDrumPieces, clientX - rect.left, clientY - rect.top);
  }

  if (!cachedLayout) return null;
  const rect = pianoCanvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  // Check black keys first since they sit visually on top of white keys
  for (let i = 0; i < cachedLayout.blackKeys.length; i++) {
    const k = cachedLayout.blackKeys[i];
    if (x >= k.x && x <= k.x + k.width && y >= k.y && y <= k.y + k.height) {
      return k.midi;
    }
  }
  for (let i = 0; i < cachedLayout.whiteKeys.length; i++) {
    const k = cachedLayout.whiteKeys[i];
    if (x >= k.x && x <= k.x + k.width && y >= k.y && y <= k.y + k.height) {
      return k.midi;
    }
  }
  return null;
}

function releasePointerKey(pointerId: number) {
  const oldMidi = pointerToMidi.get(pointerId);
  if (oldMidi === undefined) return;
  pointerToMidi.delete(pointerId);

  // Only delete from activeKeys if no other finger is holding the same key
  let stillHeld = false;
  for (const m of pointerToMidi.values()) {
    if (m === oldMidi) {
      stillHeld = true;
      break;
    }
  }
  if (!stillHeld) {
    activeKeys.delete(oldMidi);
    if (currentInstrument === "piano") pianoSynth.noteOff(oldMidi);
    forceRender = true;
  }
}

function bindInstrumentPointerEvents(targetCanvas: HTMLCanvasElement) {
  targetCanvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    try {
      targetCanvas.setPointerCapture(e.pointerId);
    } catch {
      // iOS/iPadOS Safari can throw InvalidStateError/NotFoundError on touch pointerId
    }
    const midi = hitTestInstrumentInput(e.clientX, e.clientY);
    if (midi !== null) {
      pointerToMidi.set(e.pointerId, midi);
      if (!activeKeys.has(midi)) {
        activeKeys.add(midi);
        forceRender = true;
        if (currentInstrument === "drum") {
          drumSynth.trigger(midi, 105);
          drumKitRenderer.triggerHit(midi);
        } else {
          pianoSynth.noteOn(midi, 96);
        }
        handleNoteStrike(midi);
      }
    }
  });

  targetCanvas.addEventListener("pointermove", (e) => {
    if (!pointerToMidi.has(e.pointerId)) return;
    const nextMidi = hitTestInstrumentInput(e.clientX, e.clientY);
    const prevMidi = pointerToMidi.get(e.pointerId);
    if (nextMidi !== prevMidi) {
      releasePointerKey(e.pointerId);
      if (nextMidi !== null) {
        pointerToMidi.set(e.pointerId, nextMidi);
        if (!activeKeys.has(nextMidi)) {
          activeKeys.add(nextMidi);
          forceRender = true;
          if (currentInstrument === "drum") {
            drumSynth.trigger(nextMidi, 105);
            drumKitRenderer.triggerHit(nextMidi);
          } else {
            pianoSynth.noteOn(nextMidi, 96);
          }
          handleNoteStrike(nextMidi);
        }
      }
    }
  });

  targetCanvas.addEventListener("pointerup", (e) => releasePointerKey(e.pointerId));
  targetCanvas.addEventListener("pointercancel", (e) => releasePointerKey(e.pointerId));
}

bindInstrumentPointerEvents(pianoCanvas);
bindInstrumentPointerEvents(drumCanvas);

guitarCanvas.addEventListener("pointerdown", (e) => {
  const rect = guitarCanvas.getBoundingClientRect();
  const midi = hitTestGuitarFretboard(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height);
  if (midi !== null) {
    activeKeys.add(midi);
    forceRender = true;
    guitarSynth.playNote(midi, 0.55, 96);
    handleNoteStrike(midi);
    window.setTimeout(() => {
      activeKeys.delete(midi);
      forceRender = true;
    }, 220);
  }
});

window.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if (currentInstrument === "drum") {
    const drumMidi = DRUM_KEY_MAP[key];
    if (drumMidi) {
      if (key === " ") e.preventDefault();
      if (!activeKeys.has(drumMidi)) {
        activeKeys.add(drumMidi);
        forceRender = true;
        drumSynth.trigger(drumMidi, 105);
        drumKitRenderer.triggerHit(drumMidi);
        handleNoteStrike(drumMidi);
      }
    }
    return;
  }
  const midi = KEYBOARD_MAP[key];
  if (midi && !activeKeys.has(midi)) {
    activeKeys.add(midi);
    forceRender = true;
    pianoSynth.noteOn(midi, 96);
    handleNoteStrike(midi);
  }
});

window.addEventListener("keyup", (e) => {
  const key = e.key.toLowerCase();
  const midi = currentInstrument === "drum" ? DRUM_KEY_MAP[key] : KEYBOARD_MAP[key];
  if (midi) {
    activeKeys.delete(midi);
    if (currentInstrument === "piano") pianoSynth.noteOff(midi);
    forceRender = true;
  }
});

function handleNoteStrike(midi: number) {
  // Capture struck note's hand BEFORE engine.onNoteInput advances currentNoteIndex
  engine.fillCurrentTargetNotes(reusableTargets);
  let struckHand: import("./song/types").Hand = "right";
  for (let i = 0; i < reusableTargets.length; i++) {
    if (reusableTargets[i].midiNumber === midi) {
      struckHand = reusableTargets[i].hand || "right";
      break;
    }
  }

  if (currentInstrument === "guitar" && reusableTargets.length > 1) {
    const matchedChord = reusableTargets.some((t) => t.midiNumber === midi);
    if (matchedChord) {
      let totalPts = 0;
      let lastRating = "good";
      for (let i = 0; i < reusableTargets.length; i++) {
        const res = engine.onNoteInput(reusableTargets[i].midiNumber);
        if (res) {
          totalPts += res.points;
          lastRating = res.rating;
        }
      }
      if (totalPts > 0) {
        const chName = reusableTargets[0].chordName;
        showToast(`Strum: ${chName ?? "Chord"}! (${lastRating.toUpperCase()} +${totalPts})`);
      }
      return;
    }
  }

  const hit = engine.onNoteInput(midi);
  if (hit) {
    const hitLabel =
      currentInstrument === "drum"
        ? getDrumLaneByMidi(midi)?.label ?? midiToNoteName(midi)
        : midiToNoteName(midi);
    showToast(`Hit: ${hitLabel}! (${hit.rating.toUpperCase()} +${hit.points})`);

    // Spawn hit sparks on key hit
    if (currentInstrument !== "drum" && cachedLayout) {
      if (glWaterfall.isSupported()) {
        const cx = glWaterfall.getLaneCenter(midi, cachedLayout);
        if (cx !== null) {
          glWaterfall.spawnHitSparks(cx, canvas.clientHeight, struckHand, currentTheme);
        }
      } else {
        const pos = cachedLayout.keyMap.get(midi);
        if (pos) {
          waterfallRenderer.spawnHitSparks(pos.x + pos.width / 2, canvas.clientHeight, struckHand, currentTheme);
        }
      }
    }
  }
}

function showToast(msg: string) {
  statusToast.textContent = msg;
}

const labelSwapTimers = new WeakMap<HTMLElement, number>();
const btnLastTargetLabel = new WeakMap<HTMLElement, string>();

function setButtonLabel(btn: HTMLButtonElement | null, nextText: string) {
  if (!btn) return;
  if (btnLastTargetLabel.get(btn) === nextText) return;
  btnLastTargetLabel.set(btn, nextText);

  const labelEl = btn.querySelector<HTMLElement>(".btn-label");
  if (!labelEl) {
    btn.textContent = nextText;
    return;
  }
  if (labelEl.textContent === nextText) return;

  const prevTimer = labelSwapTimers.get(btn);
  if (prevTimer !== undefined) {
    window.clearTimeout(prevTimer);
  }

  const reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  if (reducedMotion) {
    labelEl.classList.remove("morphing");
    labelEl.textContent = nextText;
    return;
  }

  labelEl.classList.add("morphing");
  const timerId = window.setTimeout(() => {
    labelEl.textContent = nextText;
    labelEl.classList.remove("morphing");
    labelSwapTimers.delete(btn);
  }, 75);
  labelSwapTimers.set(btn, timerId);
}

function syncTransportUI(timeOverride?: number) {
  const cur = timeOverride ?? engine.getCurrentTime();
  const atEnd = cachedSongDuration > 0 && cur >= cachedSongDuration - 0.05;
  const hasProgress = cur > 0.05;

  const canRestart = isPlaying || isCountingDown || isDemoPlaying || hasProgress;
  if (btnRestart.disabled === canRestart) {
    btnRestart.disabled = !canRestart;
  }

  setButtonLabel(btnDemo, isDemoPlaying ? "Stop" : "Listen");
  if (btnDemo) {
    btnDemo.classList.toggle("is-playing", isDemoPlaying);
  }

  let playLabel = "Start";
  if (isCountingDown) {
    playLabel = "Cancel";
  } else if (isPlaying) {
    playLabel = "Pause";
  } else if (atEnd) {
    playLabel = "Replay";
  } else if (hasProgress && !isDemoPlaying) {
    playLabel = "Resume";
  }
  setButtonLabel(btnTogglePlay, playLabel);
  btnTogglePlay.classList.toggle("is-playing", isPlaying || isCountingDown);
}

function stopDemo() {
  if (!isDemoPlaying) return;
  isDemoPlaying = false;
  pianoSynth.stopAll();
  syncTransportUI();
}

function cancelCountdown() {
  for (const id of countdownTimers) {
    window.clearTimeout(id);
  }
  countdownTimers = [];
  isCountingDown = false;
  countdownOverlay.classList.remove("visible");
  countdownPill.classList.remove("pop");
}

function showCountdownStep(text: string, sub: string, isPlayWord: boolean) {
  countdownNum.textContent = text;
  countdownNum.classList.toggle("is-play", isPlayWord);
  countdownSub.textContent = sub;
  countdownOverlay.classList.add("visible");
  countdownPill.classList.add("pop");
  const reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (!reducedMotion && typeof countdownPill.animate === "function") {
    countdownPill.animate(
      [{ transform: "scale(0.92)" }, { transform: "scale(1)" }],
      { duration: 180, easing: "cubic-bezier(0.23, 1, 0.32, 1)", fill: "forwards" }
    );
  }
}

function closeEndOverlay() {
  endOverlay.classList.remove("open");
}

function openEndOverlay(totalNotes: number) {
  endSongName.textContent = `${currentSong.title}${currentSong.artist ? ` — ${currentSong.artist}` : ""}`;
  endScore.textContent = engine.getScore().toString();
  endCombo.textContent = engine.getMaxCombo().toString();
  endHits.textContent = `${engine.getHitCount()} / ${totalNotes}`;
  endOverlay.classList.add("open");
}

async function beginPlayback(withCountdown: boolean) {
  cancelCountdown();
  closeEndOverlay();
  hasShownEndOverlay = false;

  if (!withCountdown) {
    isPlaying = true;
    syncTransportUI();
    await setupInputProvider();
    engine.start();
    lastTimestamp = 0;
    return;
  }

  isCountingDown = true;
  syncTransportUI();
  await setupInputProvider();
  if (!isCountingDown) return;

  const beatMs = 580;
  showCountdownStep("3", "Get Ready", false);
  countdownTimers.push(
    window.setTimeout(() => showCountdownStep("2", "Hands Ready", false), beatMs),
    window.setTimeout(() => showCountdownStep("1", "Almost", false), beatMs * 2),
    window.setTimeout(() => {
      isCountingDown = false;
      isPlaying = true;
      syncTransportUI();
      engine.start();
      lastTimestamp = 0;
      showCountdownStep("Play", currentSong.title, true);
      countdownTimers.push(
        window.setTimeout(() => {
          countdownOverlay.classList.remove("visible");
          countdownPill.classList.remove("pop");
        }, 380)
      );
    }, beatMs * 3)
  );
}

// Input Provider routing
async function setupInputProvider() {
  activeProvider.stop();

  const type = selectInput.value;
  if (type === "mic") {
    activeProvider = micProvider;
    showToast("Listening to microphone...");
  } else if (type === "midi") {
    activeProvider = midiProvider;
    showToast("Listening to USB/Bluetooth MIDI...");
  } else {
    activeProvider = mockProvider;
    showToast("Using Computer Keyboard (A, S, D, F, G, H, J, K)...");
  }

  try {
    await activeProvider.start((event) => {
      const midi = currentInstrument === "drum" ? normalizeDrumMidi(event.midiNumber) : event.midiNumber;
      if (event.type === "noteOn") {
        activeKeys.add(midi);
        forceRender = true;
        if (currentInstrument === "drum") {
          drumSynth.trigger(midi, event.velocity ?? 100);
          drumKitRenderer.triggerHit(midi);
        }
        handleNoteStrike(midi);
      } else {
        activeKeys.delete(midi);
        forceRender = true;
      }
    });
  } catch (err) {
    console.warn("Input provider init warning:", err);
    showToast(`Input notice: ${(err as Error).message}`);
  }
}

function updateStageVisibility() {
  const isDrum = currentInstrument === "drum";
  const isGuitar = currentInstrument === "guitar";
  if (viewMode === "both") {
    staffContainer.style.display = "block";
    staffContainer.classList.remove("full-stage");
    canvas.style.display = isDrum || isGuitar ? "none" : "block";
    drumCanvas.style.display = isDrum ? "block" : "none";
    pianoCanvas.style.display = isDrum || isGuitar ? "none" : "block";
    guitarCanvas.style.display = isGuitar ? "block" : "none";
  } else if (viewMode === "waterfall") {
    staffContainer.style.display = "none";
    staffContainer.classList.remove("full-stage");
    canvas.style.display = isDrum || isGuitar ? "none" : "block";
    drumCanvas.style.display = isDrum ? "block" : "none";
    pianoCanvas.style.display = isDrum || isGuitar ? "none" : "block";
    guitarCanvas.style.display = isGuitar ? "block" : "none";
  } else {
    staffContainer.style.display = "block";
    staffContainer.classList.add("full-stage");
    canvas.style.display = "none";
    drumCanvas.style.display = "none";
    pianoCanvas.style.display = isDrum || isGuitar ? "none" : "block";
    guitarCanvas.style.display = "none";
  }
  forceRender = true;
}

// UI Event Handlers
function switchInstrument(inst: "piano" | "drum" | "guitar") {
  currentInstrument = inst;
  stopDemo();
  cancelCountdown();
  closeEndOverlay();
  hasShownEndOverlay = false;
  isPlaying = false;
  activeProvider.stop();
  engine.pause();
  activeKeys.clear();
  syncTransportUI(0);

  if (hudTitle) {
    hudTitle.textContent = inst === "drum" ? "Drum Hero" : inst === "guitar" ? "Guitar Hero" : "Piano Hero";
  }
  if (rowHand) {
    rowHand.style.display = inst === "piano" ? "flex" : "none";
  }
  if (rowFingering) {
    rowFingering.style.display = inst === "piano" ? "flex" : "none";
  }
  if (rowGuitarTone) {
    rowGuitarTone.style.display = inst === "guitar" ? "flex" : "none";
  }
  if (rowView) {
    rowView.style.display = "flex";
    const opts = selectView.options;
    if (opts.length >= 3) {
      if (inst === "drum") {
        opts[0].text = "Drum Kit + Staff";
        opts[1].text = "Drum Kit Only";
        opts[2].text = "Percussion Staff";
      } else if (inst === "guitar") {
        opts[0].text = "Fretboard + Sheet";
        opts[1].text = "Fretboard Only";
        opts[2].text = "Pure Sheet Music";
      } else {
        opts[0].text = "Waterfall + Staff";
        opts[1].text = "Waterfall Only";
        opts[2].text = "Pure Sheet Music";
      }
    }
  }
  if (inst === "drum" && selectInput.value === "mic") {
    selectInput.value = "keyboard";
  } else if (inst === "guitar") {
    selectInput.value = "mic";
  }

  engine.setHandMode(inst === "piano" ? (selectHand.value as HandPracticeMode) : "both");
  songs = getSongsForInstrument(inst);
  populateSongSelector();
  selectSong.value = "0";
  currentSong = createPlayableSong(songs[0]);
  engine.setSong(currentSong);
  updateSongMidiRange();
  updateSongButtonLabel();
  updateStageVisibility();
  lastPianoHash = -1;
  showToast(
    inst === "drum"
      ? "Drum Mode: Tap drums, press A S D SPACE J K L, or connect E-Drum MIDI!"
      : inst === "guitar"
        ? "Guitar Mode: Play real guitar via Microphone or tap the 6-string fretboard!"
        : "Piano Mode: Ready!"
  );
}

const btnCycleInstrument = document.getElementById("btn-cycle-instrument") as HTMLButtonElement | null;
const brandMark = document.getElementById("brand-mark") as HTMLElement | null;

const BRAND_ICONS: Record<"piano" | "drum" | "guitar", string> = {
  piano: `<svg viewBox="0 0 18 18" fill="none"><rect x="1.5" y="2.5" width="15" height="13" rx="2" fill="#faf6ee" stroke="currentColor" stroke-opacity="0.35"/><line x1="6.5" y1="2.5" x2="6.5" y2="15.5" stroke="#261f19" stroke-opacity="0.28"/><line x1="11.5" y1="2.5" x2="11.5" y2="15.5" stroke="#261f19" stroke-opacity="0.28"/><rect x="4.8" y="2.5" width="3.2" height="7.8" rx="0.7" fill="#231e1a"/><rect x="10.0" y="2.5" width="3.2" height="7.8" rx="0.7" fill="#231e1a"/></svg>`,
  drum: `<svg viewBox="0 0 18 18" fill="none"><ellipse cx="9" cy="6.5" rx="6.5" ry="3" fill="#faf6ee" stroke="currentColor" stroke-width="1.2"/><path d="M2.5 6.5v5c0 1.66 2.91 3 6.5 3s6.5-1.34 6.5-3v-5" stroke="currentColor" stroke-width="1.2"/><line x1="4" y1="3" x2="14" y2="7" stroke="#d4a359" stroke-width="1.3" stroke-linecap="round"/><line x1="14" y1="3" x2="4" y2="7" stroke="#d4a359" stroke-width="1.3" stroke-linecap="round"/></svg>`,
  guitar: `<svg viewBox="0 0 18 18" fill="none"><path d="M13.8 2.2l2 2-4.6 4.6a3.4 3.4 0 0 1-.4 4.4 3.2 3.2 0 0 1-4.5-.2 3.2 3.2 0 0 1-.2-4.5 3.4 3.4 0 0 1 4.4-.4l3.3-5.9z" fill="#d4a359" fill-opacity="0.25" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><circle cx="7.6" cy="11.2" r="1.2" fill="currentColor"/></svg>`,
};

btnCycleInstrument?.addEventListener("click", () => {
  const order: ("piano" | "drum" | "guitar")[] = ["piano", "drum", "guitar"];
  const next = order[(order.indexOf(currentInstrument) + 1) % order.length];
  selectInstrument.value = next;
  switchInstrument(next);
  if (brandMark) {
    brandMark.innerHTML = BRAND_ICONS[next];
    if (typeof brandMark.animate === "function") {
      brandMark.animate(
        [
          { transform: "scale(0.82) rotate(-8deg)", opacity: 0.4 },
          { transform: "scale(1) rotate(0deg)", opacity: 1 },
        ],
        { duration: 180, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }
      );
    }
  }
});

selectInstrument.addEventListener("change", () => {
  switchInstrument(selectInstrument.value as "piano" | "drum" | "guitar");
  if (brandMark) brandMark.innerHTML = BRAND_ICONS[currentInstrument];
});

let activeLauncherTier = "tier-1";
let launcherPageSize = 24;

function updateSongButtonLabel() {
  const idx = parseInt(selectSong.value, 10) || 0;
  const s = songs[idx];
  if (s && btnOpenLauncher) {
    const lv = computeSongDifficultyRating(s);
    const labelEl = btnOpenLauncher.querySelector<HTMLElement>(".song-picker-label");
    if (labelEl) {
      labelEl.textContent = `[Lv.${lv}] ${s.title}`;
    } else {
      btnOpenLauncher.textContent = `[Lv.${lv}] ${s.title}`;
    }
  }
}

function renderLauncher() {
  launcherInstruments.querySelectorAll<HTMLButtonElement>(".inst-tab").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.inst === currentInstrument);
  });

  const query = (launcherSearch?.value ?? "").trim().toLowerCase();
  const allItemsList: { song: import("./song/types").Song; idx: number }[] = [];
  const importedItems: { song: import("./song/types").Song; idx: number }[] = [];
  const groups = new Map<string, { label: string; items: { song: import("./song/types").Song; idx: number }[] }>();
  songs.forEach((song, idx) => {
    if (query && !song.title.toLowerCase().includes(query) && !song.artist.toLowerCase().includes(query)) {
      return;
    }
    const entry = { song, idx };
    allItemsList.push(entry);
    if (!song.tier) importedItems.push(entry);

    const effTier = getEffectiveTier(song);
    const key = `tier-${effTier}`;
    const label = song.tierLabel ?? `Tier ${effTier}`;
    let group = groups.get(key);
    if (!group) {
      group = { label, items: [] };
      groups.set(key, group);
    }
    group.items.push(entry);
  });

  allItemsList.sort((a, b) => getEffectiveTier(a.song) - getEffectiveTier(b.song));
  const tierRank = (k: string) => (k === "all" ? 0 : k.startsWith("tier-") ? parseInt(k.slice(5), 10) || 99 : 999);
  const sortedGroups = [
    ["all", { label: "All", items: allItemsList }] as const,
    ...Array.from(groups.entries()).sort((a, b) => tierRank(a[0]) - tierRank(b[0])),
    ...(importedItems.length > 0 ? [["imported", { label: "ⓘ Imported", items: importedItems }] as const] : []),
  ];
  const groupMap = new Map(sortedGroups);

  if (!groupMap.has(activeLauncherTier)) {
    activeLauncherTier = "all";
  }

  launcherTiers.innerHTML = "";
  for (const [key, group] of sortedGroups) {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = `tier-tab${key === activeLauncherTier ? " active" : ""}`;
    tab.textContent = `${group.label} (${group.items.length})`;
    tab.addEventListener("click", () => {
      activeLauncherTier = key;
      launcherPageSize = 24;
      renderLauncher();
    });
    launcherTiers.appendChild(tab);
  }

  launcherSongs.innerHTML = "";
  const activeGroup = groupMap.get(activeLauncherTier);
  const allItems = activeGroup?.items ?? [];
  const visibleItems = allItems.slice(0, launcherPageSize);
  const currentIdx = parseInt(selectSong.value, 10);

  visibleItems.forEach(({ song, idx }, cardIdx) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = `song-card${idx === currentIdx ? " active" : ""}`;
    card.style.setProperty("--i", cardIdx.toString());
    const lv = computeSongDifficultyRating(song);
    const dur = Math.round(song.duration);
    const infoTag = !song.tier ? `<span class="song-card-info" title="Imported MIDI / MusicXML">ⓘ Imported</span>` : "";
    card.innerHTML = `
      <div class="song-card-top">
        <span class="song-card-badge lv-${lv}">Lv. ${lv}</span>
        ${infoTag}
      </div>
      <div class="song-card-title">${song.title}</div>
      <div class="song-card-meta">${song.artist} · ${song.bpm} BPM · ${dur}s</div>
    `;
    card.addEventListener("click", () => {
      selectSong.value = idx.toString();
      selectSong.dispatchEvent(new Event("change"));
      updateSongButtonLabel();
      navigateTo("/play", { inst: currentInstrument, song: song.id });
    });
    launcherSongs.appendChild(card);
  });

  if (allItems.length > visibleItems.length) {
    const moreBtn = document.createElement("button");
    moreBtn.type = "button";
    moreBtn.className = "tier-tab";
    moreBtn.style.gridColumn = "1 / -1";
    moreBtn.textContent = `Show more (${allItems.length - visibleItems.length} remaining)`;
    moreBtn.addEventListener("click", () => {
      launcherPageSize += 24;
      renderLauncher();
    });
    launcherSongs.appendChild(moreBtn);
  }
  updateSongButtonLabel();
}

function navigateTo(route: "/stage" | "/play", params?: Record<string, string>) {
  const qs = params ? `?${new URLSearchParams(params).toString()}` : "";
  const target = `${route}${qs}`;
  if (window.location.pathname + window.location.search !== target) {
    window.history.pushState(null, "", target);
  }
  syncRouteFromLocation();
}

let activeUnlockToken = "";
let activeAdminToken = "";

function setAdminError(msg: string) {
  if (!adminAuthError) return;
  adminAuthError.textContent = msg;
  adminAuthError.style.display = msg ? "block" : "none";
}

function showAdminSession(user: string) {
  setAdminError("");
  const card = document.getElementById("admin-card");
  if (card) { card.style.maxWidth = ""; card.style.height = ""; }
  if (adminLoginBox) adminLoginBox.style.display = "none";
  if (adminSessionBar) adminSessionBar.style.display = "flex";
  if (adminUserBadge) adminUserBadge.textContent = `Signed in as ${user}`;
  if (adminList) adminList.style.display = "grid";
  renderAdminList();
}

btnAdminLogin?.addEventListener("click", async () => {
  const username = adminUserInput?.value.trim() ?? "";
  const password = adminPassInput?.value ?? "";
  if (!username || !password) return;
  setAdminError("");
  try {
    const res = await fetch("/api/admin/login", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ unlockToken: activeUnlockToken, username, password }),
    });
    const data = (await res.json()) as { ok?: boolean; user?: string; token?: string; error?: string };
    if (!res.ok || !data.ok) {
      setAdminError(data.error || "Login failed");
      return;
    }
    activeAdminToken = data.token ?? "";
    showAdminSession(data.user || username);
  } catch {
    setAdminError("Network error");
  }
});

btnAdminLogout?.addEventListener("click", async () => {
  await fetch("/api/admin/logout", { method: "POST", credentials: "same-origin" }).catch(() => {});
  activeUnlockToken = "";
  activeAdminToken = "";
  pinBuffer = "";
  updatePinDots();
  if (adminPassInput) adminPassInput.value = "";
  if (adminSessionBar) adminSessionBar.style.display = "none";
  if (adminList) adminList.style.display = "none";
  const card = document.getElementById("admin-card");
  if (card) { card.style.maxWidth = "380px"; card.style.height = "auto"; }
  if (adminLoginBox) adminLoginBox.style.display = "flex";
  if (adminUnlockStep) adminUnlockStep.style.display = "flex";
  if (adminUserStep) adminUserStep.style.display = "none";
});

btnAdminBack?.addEventListener("click", () => {
  navigateTo("/stage");
  syncRouteFromLocation();
});

syncRouteFromLocation();

function syncRouteFromLocation() {
  const path = window.location.pathname;
  if (path === "/admin" && adminOverlay) {
    launcherOverlay.classList.add("hidden");
    adminOverlay.classList.remove("hidden");
    adminOverlay.style.display = "flex";
    return;
  }
  if (adminOverlay) {
    adminOverlay.classList.add("hidden");
    adminOverlay.style.display = "none";
  }
  if (path === "/play") {
    const sp = new URLSearchParams(window.location.search);
    const inst = sp.get("inst");
    if ((inst === "piano" || inst === "drum" || inst === "guitar") && inst !== currentInstrument) {
      selectInstrument.value = inst;
      switchInstrument(inst);
    }
    const songId = sp.get("song");
    if (songId) {
      const idx = songs.findIndex((s) => s.id === songId);
      if (idx >= 0 && selectSong.value !== idx.toString()) {
        selectSong.value = idx.toString();
        selectSong.dispatchEvent(new Event("change"));
      }
    }
    launcherOverlay.classList.add("hidden");
  } else {
    if (path !== "/stage") {
      window.history.replaceState(null, "", "/stage");
    }
    renderLauncher();
    launcherOverlay.classList.remove("hidden");
  }
}

window.addEventListener("popstate", syncRouteFromLocation);

launcherSearch?.addEventListener("input", () => {
  launcherPageSize = 24;
  renderLauncher();
});

launcherInstruments.addEventListener("click", (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>(".inst-tab");
  if (!btn) return;
  const inst = btn.dataset.inst as "piano" | "drum" | "guitar" | undefined;
  if (!inst) return;
  if (inst !== currentInstrument) {
    selectInstrument.value = inst;
    switchInstrument(inst);
  }
  renderLauncher();
});

btnOpenLauncher.addEventListener("click", () => {
  navigateTo("/stage");
});

btnCloseLauncher.addEventListener("click", () => {
  const idx = parseInt(selectSong.value, 10) || 0;
  const s = songs[idx];
  navigateTo("/play", { inst: currentInstrument, song: s?.id ?? "" });
});

let adminPage = 0;
const ADMIN_PAGE_SIZE = 10;

function renderAdminList() {
  if (!adminList) return;
  adminList.innerHTML = "";
  if (songs.length === 0) {
    adminList.innerHTML = `<div style="color:var(--text-muted);font-size:13px;padding:12px;">No songs found.</div>`;
    return;
  }
  const totalPages = Math.max(1, Math.ceil(songs.length / ADMIN_PAGE_SIZE));
  if (adminPage >= totalPages) adminPage = totalPages - 1;
  if (adminPage < 0) adminPage = 0;
  const start = adminPage * ADMIN_PAGE_SIZE;
  const pageSongs = songs.slice(start, start + ADMIN_PAGE_SIZE);

  for (const s of pageSongs) {
    const row = document.createElement("div");
    const tag = !s.tier ? "ⓘ Imported" : `Tier ${s.tier}`;
    row.style.cssText = "display:flex;gap:8px;align-items:center;padding:8px;border:1px solid var(--badge-border);border-radius:10px;background:var(--badge-bg);flex-wrap:wrap;";
    row.innerHTML = `
      <input type="text" class="launcher-search admin-title" value="${s.title.replace(/"/g, "&quot;")}" placeholder="Judul lagu" style="flex:1.4;min-width:140px;padding:6px 8px;font-size:12px;" />
      <input type="text" class="launcher-search admin-artist" value="${s.artist.replace(/"/g, "&quot;")}" placeholder="Pembuat" style="flex:1;min-width:110px;padding:6px 8px;font-size:12px;" />
      <input type="number" class="launcher-search admin-bpm" value="${Math.round(s.bpm)}" min="20" max="300" style="width:68px;padding:6px 8px;font-size:12px;" title="BPM" />
      <span class="song-card-info" style="min-width:68px;text-align:center;">${tag}</span>
      <button type="button" class="primary admin-save" style="min-width:64px;padding:6px 10px;">Save</button>
    `;
    const saveBtn = row.querySelector<HTMLButtonElement>(".admin-save")!;
    saveBtn.addEventListener("click", async () => {
      const nextTitle = row.querySelector<HTMLInputElement>(".admin-title")!.value.trim();
      const nextArtist = row.querySelector<HTMLInputElement>(".admin-artist")!.value.trim();
      const nextBpm = Math.max(20, Math.min(300, parseInt(row.querySelector<HTMLInputElement>(".admin-bpm")!.value, 10) || s.bpm));
      if (!nextTitle) return;
      s.title = nextTitle;
      s.artist = nextArtist || s.artist;
      s.bpm = nextBpm;
      saveBtn.textContent = "...";
      try {
        const res = await fetch(`/api/songs/${encodeURIComponent(s.id)}`, {
          method: "PATCH",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
            ...(activeAdminToken ? { Authorization: `Bearer ${activeAdminToken}` } : {}),
          },
          body: JSON.stringify({ title: s.title, artist: s.artist, bpm: s.bpm }),
        });
        if (!res.ok && s.tracks.length > 0) {
          await fetch("/api/songs", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(s),
          });
        }
      } catch {
        // ignore if offline
      }
      saveBtn.textContent = "Saved";
      populateSongSelector();
      updateSongButtonLabel();
      window.setTimeout(() => { saveBtn.textContent = "Save"; }, 1200);
    });
    adminList.appendChild(row);
  }
  if (songs.length > 0) {
    const pager = document.createElement("div");
    pager.style.cssText = "display:flex;justify-content:space-between;align-items:center;padding:8px 4px;font-size:12px;color:var(--text-muted);";
    pager.innerHTML = `
      <button type="button" class="subtle admin-prev" ${adminPage === 0 ? "disabled" : ""} style="padding:5px 12px;">← Prev</button>
      <span>Page ${adminPage + 1} / ${totalPages} (${songs.length} songs)</span>
      <button type="button" class="subtle admin-next" ${adminPage >= totalPages - 1 ? "disabled" : ""} style="padding:5px 12px;">Next →</button>
    `;
    pager.querySelector(".admin-prev")?.addEventListener("click", () => {
      if (adminPage > 0) { adminPage--; renderAdminList(); }
    });
    pager.querySelector(".admin-next")?.addEventListener("click", () => {
      if (adminPage < totalPages - 1) { adminPage++; renderAdminList(); }
    });
    adminList.appendChild(pager);
  }
}

let pinBuffer = "";

function updatePinDots() {
  if (!adminPinDots) return;
  const dots = adminPinDots.querySelectorAll<HTMLSpanElement>(".pin-dot");
  dots.forEach((dot, idx) => {
    const filled = idx < pinBuffer.length;
    dot.style.background = filled ? "var(--accent, #e89b54)" : "transparent";
    dot.style.borderColor = filled ? "var(--accent, #e89b54)" : "var(--badge-border)";
    dot.style.transform = filled ? "scale(1.12)" : "scale(1)";
  });
}

async function submitPinUnlock(key: string) {
  setAdminError("");
  try {
    const res = await fetch("/api/admin/unlock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key }),
    });
    const data = (await res.json()) as { unlockToken?: string; error?: string };
    if (!res.ok || !data.unlockToken) {
      pinBuffer = "";
      updatePinDots();
      setAdminError(data.error || "Invalid PIN");
      return;
    }
    activeUnlockToken = data.unlockToken;
    if (adminUnlockStep) adminUnlockStep.style.display = "none";
    if (adminUserStep) adminUserStep.style.display = "flex";
    adminUserInput?.focus();
  } catch {
    pinBuffer = "";
    updatePinDots();
    setAdminError("Server API unreachable — run via `bun run server.ts`");
  }
}

document.querySelectorAll<HTMLButtonElement>(".pin-key").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (pinBuffer.length >= 6) return;
    pinBuffer += btn.dataset.digit ?? "";
    updatePinDots();
    if (pinBuffer.length === 6) {
      void submitPinUnlock(pinBuffer);
    }
  });
});

btnPinClear?.addEventListener("click", () => {
  pinBuffer = "";
  updatePinDots();
  setAdminError("");
});

btnPinBack?.addEventListener("click", () => {
  pinBuffer = pinBuffer.slice(0, -1);
  updatePinDots();
});

btnAdminLogin?.addEventListener("click", async () => {
  const username = adminUserInput?.value.trim() ?? "";
  const password = adminPassInput?.value ?? "";
  if (!username || !password) return;
  setAdminError("");
  try {
    const res = await fetch("/api/admin/login", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ unlockToken: activeUnlockToken, username, password }),
    });
    const data = (await res.json()) as { ok?: boolean; user?: string; token?: string; error?: string };
    if (!res.ok || !data.ok) {
      setAdminError(data.error || "Login failed");
      return;
    }
    activeAdminToken = data.token ?? "";
    showAdminSession(data.user || username);
  } catch {
    setAdminError("Network error");
  }
});

btnAdminLogout?.addEventListener("click", async () => {
  await fetch("/api/admin/logout", { method: "POST", credentials: "same-origin" }).catch(() => {});
  activeUnlockToken = "";
  activeAdminToken = "";
  pinBuffer = "";
  updatePinDots();
  if (adminPassInput) adminPassInput.value = "";
  if (adminSessionBar) adminSessionBar.style.display = "none";
  if (adminList) adminList.style.display = "none";
  const card = document.getElementById("admin-card");
  if (card) { card.style.maxWidth = "380px"; card.style.height = "auto"; }
  if (adminLoginBox) adminLoginBox.style.display = "flex";
  if (adminUnlockStep) adminUnlockStep.style.display = "flex";
  if (adminUserStep) adminUserStep.style.display = "none";
});

btnAdminBack?.addEventListener("click", () => {
  navigateTo("/stage");
  syncRouteFromLocation();
});

syncRouteFromLocation();

selectSong.addEventListener("change", async () => {
  stopDemo();
  const idx = parseInt(selectSong.value, 10);
  let chosen = songs[idx];
  if (chosen && chosen.tracks.length === 0) {
    try {
      const res = await fetch(`/api/songs/${encodeURIComponent(chosen.id)}`);
      if (res.ok) {
        const data = (await res.json()) as { song?: import("./song/types").Song };
        if (data.song && Array.isArray(data.song.tracks)) {
          chosen.tracks = data.song.tracks;
        }
      }
    } catch {
      // ignore if offline
    }
  }
  currentSong = createPlayableSong(chosen);
  engine.setSong(currentSong);
  updateSongMidiRange();
  syncTransportUI(0);
  showToast(`Loaded song: ${currentSong.title}`);
});

selectMode.addEventListener("change", () => {
  engine.setMode(selectMode.value as "wait" | "rhythm");
  showToast(`Mode switched to: ${selectMode.value.toUpperCase()}`);
});

selectHand.addEventListener("change", () => {
  engine.setHandMode(selectHand.value as HandPracticeMode);
  updateSongMidiRange();
  showToast(`Hand practice: ${selectHand.options[selectHand.selectedIndex].text}`);
});

if (selectFingering) {
  selectFingering.addEventListener("change", () => {
    currentFingeringStyle = selectFingering.value as FingeringStyle;
    try {
      localStorage.setItem(FINGERING_STORAGE_KEY, currentFingeringStyle);
    } catch {
      // ignore
    }
    const idx = parseInt(selectSong.value, 10) || 0;
    const prevTime = engine.getCurrentTime();
    currentSong = createPlayableSong(songs[idx]);
    engine.setSong(currentSong);
    if (prevTime > 0) engine.seekTo(prevTime);
    pianoRenderer.resetHandAnimation();
    persistentHandGuides.left = null;
    persistentHandGuides.right = null;
    lastPianoHash = -1;
    forceRender = true;
    showToast(`Fingering: ${selectFingering.options[selectFingering.selectedIndex].text}`);
  });
}

selectView.addEventListener("change", () => {
  viewMode = selectView.value as ViewMode;
  updateStageVisibility();
  showToast(`View: ${selectView.options[selectView.selectedIndex].text.replace("View: ", "")}`);
});

if (selectReadingAid) {
  selectReadingAid.addEventListener("change", () => {
    beginnerAidsEnabled = selectReadingAid.value === "beginner";
    try {
      localStorage.setItem(READING_AID_STORAGE_KEY, beginnerAidsEnabled ? "beginner" : "standard");
    } catch {
      // ignore
    }
    forceRender = true;
    showToast(beginnerAidsEnabled ? "Beginner Aids: ON" : "Reading Aid: Standard");
  });
}

selectTheme.addEventListener("change", () => {
  const id = selectTheme.value as ThemeId;
  applyTheme(id);
  saveThemeId(currentTheme.id);
  showToast(currentTheme.label);
});

if (btnSettings && settingsPopover) {
  const setPopoverOpen = (open: boolean) => {
    settingsPopover.classList.toggle("open", open);
    btnSettings.setAttribute("aria-expanded", String(open));
  };

  btnSettings.addEventListener("click", (e) => {
    e.stopPropagation();
    setPopoverOpen(!settingsPopover.classList.contains("open"));
  });

  document.addEventListener("pointerdown", (e) => {
    if (!settingsPopover.classList.contains("open")) return;
    const target = e.target as Node;
    if (!settingsPopover.contains(target) && !btnSettings.contains(target)) {
      setPopoverOpen(false);
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && settingsPopover.classList.contains("open")) {
      setPopoverOpen(false);
    }
  });
}

btnEndClose.addEventListener("click", () => {
  closeEndOverlay();
});

btnEndReplay.addEventListener("click", () => {
  engine.reset();
  activeKeys.clear();
  forceRender = true;
  void beginPlayback(true);
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && endOverlay.classList.contains("open")) {
    closeEndOverlay();
  }
});

selectInput.addEventListener("change", () => {
  if (isPlaying) {
    setupInputProvider();
  }
});

btnUpload.addEventListener("click", () => {
  fileInput.click();
});

async function importScoreFile(file: File) {
  const lowerName = file.name.toLowerCase();
  let parsed;
  if (lowerName.endsWith(".musicxml") || lowerName.endsWith(".xml")) {
    const text = await file.text();
    parsed = parseMusicXml(text, file.name);
  } else if (lowerName.endsWith(".mid") || lowerName.endsWith(".midi")) {
    const buffer = await file.arrayBuffer();
    parsed = parseMidiFile(buffer, file.name);
  } else {
    throw new Error("Unsupported file format. Please use .mid, .midi, .musicxml, or .xml");
  }

  const hasDrumTrack = parsed.tracks.some((t) => t.isDrum);
  const hasPianoTrack = parsed.tracks.some((t) => !t.isDrum && t.notes.length > 0);
  const imported = hasPianoTrack ? partitionSongHands(parsed) : parsed;
  if (hasDrumTrack && !hasPianoTrack) {
    imported.instrument = "drum";
  }

  saveCustomSong(imported);
  customSongs.push(imported);

  // Share uploaded song to Turso DB (/api/songs) in the background
  void fetch("/api/songs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(imported),
  }).catch(() => {});

  if (imported.instrument === "drum" && currentInstrument !== "drum") {
    selectInstrument.value = "drum";
    switchInstrument("drum");
  }

  songs = getSongsForInstrument(currentInstrument);
  if (!songs.includes(imported)) {
    songs.push(imported);
  }
  populateSongSelector();
  selectSong.value = songs.indexOf(imported).toString();
  currentSong = createPlayableSong(imported);
  engine.setSong(currentSong);
  updateSongMidiRange();
  return imported;
}

fileInput.addEventListener("change", async () => {
  if (fileInput.files && fileInput.files.length > 0) {
    for (let i = 0; i < fileInput.files.length; i++) {
      const file = fileInput.files[i];
      try {
        const imported = await importScoreFile(file);
        showToast(`Uploaded & saved: ${imported.title}`);
      } catch (err) {
        showToast("Error reading file: " + (err as Error).message);
      }
    }
    fileInput.value = "";
  }
});

btnTogglePlay.addEventListener("click", async () => {
  unlockAllSynths();
  const wasDemoPlaying = isDemoPlaying;
  stopDemo();
  if (isCountingDown) {
    cancelCountdown();
    activeProvider.stop();
    syncTransportUI();
    return;
  }

  if (!isPlaying) {
    const cur = engine.getCurrentTime();
    const atEnd = cachedSongDuration > 0 && cur >= cachedSongDuration - 0.05;
    if (atEnd) {
      engine.reset();
      activeKeys.clear();
      syncTimelineUI(0);
      forceRender = true;
      await beginPlayback(true);
    } else {
      const isFreshStart = cur <= 0.05 && !wasDemoPlaying;
      await beginPlayback(isFreshStart);
    }
  } else {
    isPlaying = false;
    activeProvider.stop();
    engine.pause();
    syncTransportUI();
  }
});

function unlockAllSynths() {
  pianoSynth.unlock();
  drumSynth.unlock();
  guitarSynth.unlock();
}

if (btnDemo) {
  btnDemo.addEventListener("click", () => {
    unlockAllSynths();
    if (isDemoPlaying) {
      stopDemo();
      showToast("Demo paused.");
      return;
    }
    cancelCountdown();
    closeEndOverlay();
    hasShownEndOverlay = false;
    isPlaying = false;
    activeProvider.stop();
    engine.pause();

    if (engine.getCurrentTime() >= cachedSongDuration - 0.05) {
      engine.reset();
      syncTimelineUI(0);
    }
    demoPrevTime = engine.getCurrentTime() - 0.001;
    isDemoPlaying = true;
    lastTimestamp = 0;
    syncTransportUI();
    forceRender = true;
    showToast(`Listening: ${currentSong.title}`);
  });
}

btnRestart.addEventListener("click", () => {
  stopDemo();
  cancelCountdown();
  closeEndOverlay();
  hasShownEndOverlay = false;
  isPlaying = false;
  activeProvider.stop();
  engine.pause();
  engine.reset();
  activeKeys.clear();
  persistentHandGuides.left = null;
  persistentHandGuides.right = null;
  syncTimelineUI(0);
  syncTransportUI(0);
  forceRender = true;
  showToast("Reset to 0:00 — ready to play!");
});

timelineSlider.addEventListener("pointerdown", (e) => {
  try {
    timelineSlider.setPointerCapture(e.pointerId);
  } catch {
    // ignore if synthetic event
  }
});

timelineSlider.addEventListener("input", () => {
  isScrubbing = true;
  cancelCountdown();
  closeEndOverlay();
  hasShownEndOverlay = false;
  const targetTime = parseFloat(timelineSlider.value) || 0;
  demoPrevTime = targetTime - 0.001;
  pianoSynth.stopAll();
  engine.seekTo(targetTime);
  persistentHandGuides.left = null;
  persistentHandGuides.right = null;
  syncTimelineUI(targetTime);
  syncTransportUI(targetTime);
  forceRender = true;
});

timelineSlider.addEventListener("change", () => {
  isScrubbing = false;
});

timelineSlider.addEventListener("pointerup", () => {
  isScrubbing = false;
});

// Drag and drop MIDI files
window.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropzone.style.display = "flex";
});

window.addEventListener("dragleave", (e) => {
  if (e.relatedTarget === null) dropzone.style.display = "none";
});

window.addEventListener("drop", async (e) => {
  e.preventDefault();
  dropzone.style.display = "none";

  if (e.dataTransfer && e.dataTransfer.files.length > 0) {
    const file = e.dataTransfer.files[0];
    try {
      const imported = await importScoreFile(file);
      showToast(`Imported & saved: ${imported.title}`);
    } catch (err) {
      showToast("Error parsing file: " + (err as Error).message);
    }
  }
});

// Main Animation & Render Loop (60/120 FPS)
function gameLoop(now: number) {
  const deltaTime = lastTimestamp === 0 ? 0 : Math.min(0.05, Math.max(0, (now - lastTimestamp) / 1000));
  lastTimestamp = now;

  // Update game state before deciding whether a visual redraw is needed
  const useWebGL = glWaterfall.isSupported();
  if (isPlaying) {
    const prevT = engine.getCurrentTime();
    engine.update(deltaTime);
    const nextT = engine.getCurrentTime();
    if (nextT < prevT) {
      staffRenderer.resetPageOverride();
    }
    if (metronomeEnabled && nextT > prevT + 0.0001) {
      const beatSec = 60 / Math.max(40, Math.min(260, currentSong.bpm || 120));
      const numBeats = currentSong.timeSignature?.numerator ?? 4;
      const curBeat = Math.floor(nextT / beatSec);
      if (curBeat !== lastMetronomeBeat) {
        lastMetronomeBeat = curBeat;
        pianoSynth.playMetronomeClick(curBeat % numBeats === 0);
      }
    }
  } else if (isDemoPlaying) {
    const nextDemoTime = engine.getCurrentTime() + deltaTime * engine.getPlaybackRate();
    const demoNotes = engine.getNotes();
    collectNotesInWindow(demoNotes, demoPrevTime, nextDemoTime, reusableDemoNotes);
    for (let i = 0; i < reusableDemoNotes.length; i++) {
      const n = reusableDemoNotes[i];
      if (currentInstrument === "drum") {
        drumSynth.trigger(n.midiNumber, n.velocity ?? 100);
        drumKitRenderer.triggerHit(n.midiNumber);
      } else if (currentInstrument === "guitar") {
        guitarSynth.playNote(n.midiNumber, n.duration, n.velocity ?? 96, (n.stringIndex ?? 0) * 0.016);
        guitarRenderer.triggerStringHit(mapMidiToGuitarStringFret(n.midiNumber, n.stringIndex).stringIndex);
      } else {
        pianoSynth.playNote(n.midiNumber, n.duration, n.velocity ?? 92);
      }
    }
    if (metronomeEnabled) {
      const beatSec = 60 / Math.max(40, Math.min(260, currentSong.bpm || 120));
      const numBeats = currentSong.timeSignature?.numerator ?? 4;
      const curBeat = Math.floor(nextDemoTime / beatSec);
      if (curBeat !== lastMetronomeBeat) {
        lastMetronomeBeat = curBeat;
        pianoSynth.playMetronomeClick(curBeat % numBeats === 0);
      }
    }
    const loop = engine.getAbLoop();
    if (loop && nextDemoTime >= loop.end) {
      demoPrevTime = loop.start;
      engine.seekTo(loop.start);
    } else {
      demoPrevTime = nextDemoTime;
      engine.seekTo(nextDemoTime);
    }
    if (nextDemoTime >= cachedSongDuration) {
      stopDemo();
      showToast("Demo finished. Click Start to play!");
    }
  }
  if (useWebGL) {
    glWaterfall.updateParticles(deltaTime);
  } else {
    waterfallRenderer.updateParticles(deltaTime);
  }

  // Resize canvases to match display size
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const targetWidth = Math.round(width * dpr);
  const targetHeight = Math.round(height * dpr);

  const pianoWidth = pianoCanvas.clientWidth;
  const pianoHeight = pianoCanvas.clientHeight;
  const targetPianoWidth = Math.round(pianoWidth * dpr);
  const targetPianoHeight = Math.round(pianoHeight * dpr);

  const drumWidth = drumCanvas.clientWidth;
  const drumHeight = drumCanvas.clientHeight;
  const targetDrumWidth = Math.round(drumWidth * dpr);
  const targetDrumHeight = Math.round(drumHeight * dpr);

  const staffWidth = staffCanvas.clientWidth;
  const staffHeight = staffCanvas.clientHeight;
  const targetStaffWidth = Math.round(staffWidth * dpr);
  const targetStaffHeight = Math.round(staffHeight * dpr);

  const guitarWidth = guitarCanvas.clientWidth;
  const guitarHeight = guitarCanvas.clientHeight;
  const targetGuitarWidth = Math.round(guitarWidth * dpr);
  const targetGuitarHeight = Math.round(guitarHeight * dpr);

  const needsResize =
    (currentInstrument !== "drum" && viewMode !== "staff" && (canvas.width !== targetWidth || canvas.height !== targetHeight)) ||
    (currentInstrument === "drum" && viewMode !== "staff" && (drumCanvas.width !== targetDrumWidth || drumCanvas.height !== targetDrumHeight)) ||
    (currentInstrument === "piano" && (pianoCanvas.width !== targetPianoWidth || pianoCanvas.height !== targetPianoHeight)) ||
    (currentInstrument === "guitar" && (guitarCanvas.width !== targetGuitarWidth || guitarCanvas.height !== targetGuitarHeight)) ||
    (viewMode !== "waterfall" &&
      (staffCanvas.width !== targetStaffWidth || staffCanvas.height !== targetStaffHeight));

  const curTime = engine.getCurrentTime();
  const hasParticles =
    (useWebGL ? glWaterfall.hasActiveParticles() : waterfallRenderer.hasActiveParticles()) ||
    drumKitRenderer.hasActiveAnimations() ||
    guitarRenderer.hasActiveAnimations() ||
    pianoRenderer.hasActiveAnimations();
  if (
    !forceRender &&
    !needsResize &&
    curTime === lastRenderedTime &&
    activeKeys.size === lastRenderedActiveKeyCount &&
    !hasParticles
  ) {
    requestAnimationFrame(gameLoop);
    return;
  }
  forceRender = false;
  lastRenderedTime = curTime;
  lastRenderedActiveKeyCount = activeKeys.size;

  if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
  }

  const songNotes = engine.getNotes();
  const minMidi = cachedMinMidi;
  const maxMidi = cachedMaxMidi;

  // Memoize key layout calculation (use pianoWidth so layout works even when waterfall canvas is hidden in pure staff mode)
  const layoutKey = `${minMidi}-${maxMidi}-${pianoWidth}-${pianoHeight}`;
  if (!cachedLayout || cachedLayoutKey !== layoutKey) {
    cachedLayout = calculateKeyPositions(minMidi, maxMidi, pianoWidth, pianoHeight);
    cachedLayoutKey = layoutKey;
  }
  const layout = cachedLayout;

  // Update expected note for guided pitch detector (zero-allocation)
  engine.fillCurrentTargetNotes(reusableTargets);
  reusableTargetMidis.clear();
  reusableHitTargetMidis.clear();
  reusableTargetHands.clear();
  reusableTargetFingers.clear();
  reusableTargetAnchors.clear();
  reusableTargetStrings.clear();
  reusableExpectedMidis.length = 0;

  for (let i = 0; i < reusableTargets.length; i++) {
    const t = reusableTargets[i];
    reusableTargetMidis.add(t.midiNumber);
    reusableExpectedMidis.push(t.midiNumber);
    if (t.stringIndex !== undefined) {
      reusableTargetStrings.set(t.midiNumber, t.stringIndex);
    }
  }

  // Highlight ALL notes currently crossing the hit line for their full MIDI duration
  const maxDur = getCachedMaxDuration(songNotes);
  const sustainStartIdx = findFirstNoteIndex(songNotes, Math.max(0, curTime - maxDur));
  let activeRhNote: import("./song/types").SongNote | null = null;
  let activeLhNote: import("./song/types").SongNote | null = null;
  reusableRhFingers.length = 0;
  reusableLhFingers.length = 0;
  reusableRhFingerToMidi.clear();
  reusableLhFingerToMidi.clear();

  for (let i = sustainStartIdx; i < songNotes.length; i++) {
    const n = songNotes[i];
    if (n.startTime - 0.06 > curTime) break;
    if (curTime <= n.startTime + n.duration) {
      reusableHitTargetMidis.add(n.midiNumber);
      const hand = n.hand || "right";
      reusableTargetHands.set(n.midiNumber, hand);
      if (n.finger) {
        reusableTargetFingers.set(n.midiNumber, n.finger);
      }
      if (n.anchorMidi !== undefined) {
        reusableTargetAnchors.set(n.midiNumber, n.anchorMidi);
      }
      if (hand === "left") {
        activeLhNote = n;
        if (n.finger) {
          if (!reusableLhFingers.includes(n.finger)) reusableLhFingers.push(n.finger);
          reusableLhFingerToMidi.set(n.finger, n.midiNumber);
        }
      } else {
        activeRhNote = n;
        if (n.finger) {
          if (!reusableRhFingers.includes(n.finger)) reusableRhFingers.push(n.finger);
          reusableRhFingerToMidi.set(n.finger, n.midiNumber);
        }
      }
    }
  }

  // Keep 5-finger hand guide persistent and aligned to each hand's exact opening/upcoming notes
  const handMode = engine.getHandMode();

  if (handMode === "left" || currentFingeringStyle === "off") {
    persistentHandGuides.right = null;
  } else if (activeRhNote) {
    persistentHandGuides.right = {
      anchorMidi: activeRhNote.anchorMidi ?? activeRhNote.midiNumber,
      activeMidi: activeRhNote.midiNumber,
      activeFinger: activeRhNote.finger ?? 1,
      activeFingers: reusableRhFingers,
      fingerToMidi: reusableRhFingerToMidi,
    };
  } else if (persistentHandGuides.right) {
    persistentHandGuides.right.activeMidi = null;
    persistentHandGuides.right.activeFinger = 0;
    persistentHandGuides.right.activeFingers = undefined;
  } else {
    const upcomingRh = getUpcomingHandGuide(songNotes, "right", curTime);
    if (upcomingRh) {
      persistentHandGuides.right = {
        anchorMidi: upcomingRh.anchorMidi,
        activeMidi: null,
        activeFinger: 0,
        fingerToMidi: upcomingRh.fingerToMidi,
      };
    }
  }

  if (handMode === "right" || currentFingeringStyle === "off") {
    persistentHandGuides.left = null;
  } else if (activeLhNote) {
    persistentHandGuides.left = {
      anchorMidi: activeLhNote.anchorMidi ?? activeLhNote.midiNumber,
      activeMidi: activeLhNote.midiNumber,
      activeFinger: activeLhNote.finger ?? 5,
      activeFingers: reusableLhFingers,
      fingerToMidi: reusableLhFingerToMidi,
    };
  } else if (persistentHandGuides.left) {
    persistentHandGuides.left.activeMidi = null;
    persistentHandGuides.left.activeFinger = 0;
    persistentHandGuides.left.activeFingers = undefined;
  } else {
    const upcomingLh = getUpcomingHandGuide(songNotes, "left", curTime);
    if (upcomingLh) {
      persistentHandGuides.left = {
        anchorMidi: upcomingLh.anchorMidi,
        activeMidi: null,
        activeFinger: 0,
        fingerToMidi: upcomingLh.fingerToMidi,
      };
    }
  }

  const fingerMask = (arr?: number[]) => {
    if (!arr) return 0;
    let m = 0;
    for (let i = 0; i < arr.length; i++) m |= 1 << arr[i];
    return m;
  };

  let pianoHash = layout.whiteKeys.length * 131 + Math.round(dpr * 100);
  for (const m of activeKeys) {
    pianoHash = (pianoHash * 31 + m + 1000) | 0;
  }
  for (const [midi, hand] of reusableTargetHands) {
    const f = reusableTargetFingers.get(midi) ?? 0;
    const a = reusableTargetAnchors.get(midi) ?? 0;
    pianoHash = (pianoHash * 31 + midi + f * 17 + a * 3 + (hand === "left" ? 5000 : 2000)) | 0;
  }
  if (persistentHandGuides.right) {
    pianoHash =
      (pianoHash * 31 +
        persistentHandGuides.right.anchorMidi * 7 +
        (persistentHandGuides.right.activeMidi ?? 0) * 13 +
        persistentHandGuides.right.activeFinger +
        fingerMask(persistentHandGuides.right.activeFingers) * 41) |
      0;
  }
  if (persistentHandGuides.left) {
    pianoHash =
      (pianoHash * 31 +
        persistentHandGuides.left.anchorMidi * 11 +
        (persistentHandGuides.left.activeMidi ?? 0) * 19 +
        persistentHandGuides.left.activeFinger +
        fingerMask(persistentHandGuides.left.activeFingers) * 43) |
      0;
  }

  if (activeProvider.setExpectedNotes) {
    activeProvider.setExpectedNotes(reusableExpectedMidis);
  }

  // Render Main Stage (Drum Kit + Approach Rings OR Piano Waterfall)
  if (viewMode !== "staff") {
    if (currentInstrument === "drum") {
      if (drumCanvas.width !== targetDrumWidth || drumCanvas.height !== targetDrumHeight) {
        drumCanvas.width = targetDrumWidth;
        drumCanvas.height = targetDrumHeight;
      }
      const kitKey = `${drumWidth}x${drumHeight}`;
      if (kitKey !== cachedDrumKitKey || cachedDrumPieces.length === 0) {
        cachedDrumKitKey = kitKey;
        cachedDrumPieces = calculateDrumKitLayout(drumWidth, drumHeight);
      }
      drumCtx.save();
      drumCtx.scale(dpr, dpr);
      drumKitRenderer.render(
        drumCtx,
        cachedDrumPieces,
        songNotes,
        curTime,
        drumWidth,
        drumHeight,
        activeKeys,
        reusableHitTargetMidis,
        currentTheme
      );
      drumCtx.restore();
    } else if (currentInstrument === "guitar" && glWaterfall.isSupported()) {
      if (cachedGuitarLanesW !== width || cachedGuitarLanes.length === 0) {
        cachedGuitarLanesW = width;
        cachedGuitarLanes = calculateGuitarLanePositions(width);
      }
      glWaterfall.renderGuitar(songNotes, curTime, cachedGuitarLanes, width, height, 200, currentTheme);
    } else if (glWaterfall.isSupported()) {
      glWaterfall.render(songNotes, curTime, layout, width, height, 180, reusableHitTargetMidis, currentTheme);
    } else if (ctx) {
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = currentTheme.stageBgHex;
      ctx.fillRect(0, 0, width, height);
      waterfallRenderer.render(
        ctx,
        songNotes,
        curTime,
        layout,
        { pixelsPerSecond: 180, hitLineY: height },
        reusableHitTargetMidis,
        currentTheme
      );
      ctx.restore();
    }
  }

  // Render Guitar Fretboard in Guitar mode
  if (currentInstrument === "guitar") {
    if (guitarCanvas.width !== targetGuitarWidth || guitarCanvas.height !== targetGuitarHeight) {
      guitarCanvas.width = targetGuitarWidth;
      guitarCanvas.height = targetGuitarHeight;
    }
    guitarCtx.save();
    guitarCtx.scale(dpr, dpr);
    guitarRenderer.render(
      guitarCtx,
      guitarWidth,
      guitarHeight,
      songNotes,
      curTime,
      activeKeys,
      reusableTargetMidis,
      currentTheme,
      reusableTargetStrings
    );
    guitarCtx.restore();
  }

  // Render Piano Keys ONLY in Piano mode
  if (currentInstrument === "piano") {
    if (pianoCanvas.width !== targetPianoWidth || pianoCanvas.height !== targetPianoHeight) {
      pianoCanvas.width = targetPianoWidth;
      pianoCanvas.height = targetPianoHeight;
      lastPianoHash = -1;
    }
    if (pianoHash !== lastPianoHash || pianoRenderer.hasActiveAnimations()) {
      lastPianoHash = pianoHash;
      pianoCtx.save();
      pianoCtx.scale(dpr, dpr);
      pianoRenderer.render(
        pianoCtx,
        layout,
        0,
        activeKeys,
        reusableTargetHands,
        reusableTargetFingers,
        reusableTargetAnchors,
        persistentHandGuides,
        currentTheme
      );
      pianoCtx.restore();
    }
  }

  // Render Grand Staff or Percussion Staff when visible
  if (viewMode !== "waterfall") {
    if (staffCanvas.width !== targetStaffWidth || staffCanvas.height !== targetStaffHeight) {
      staffCanvas.width = targetStaffWidth;
      staffCanvas.height = targetStaffHeight;
    }

    staffCtx.save();
    staffCtx.scale(dpr, dpr);
    if (currentInstrument === "drum") {
      drumStaffRenderer.render(
        staffCtx,
        songNotes,
        curTime,
        staffWidth,
        staffHeight,
        reusableTargetMidis,
        currentSong.bpm || 120,
        currentTheme
      );
    } else if (currentInstrument === "guitar") {
      guitarStaffRenderer.render(
        staffCtx,
        songNotes,
        curTime,
        staffWidth,
        staffHeight,
        reusableTargetMidis,
        currentSong.bpm || 120,
        currentTheme
      );
    } else {
      staffRenderer.render(
        staffCtx,
        songNotes,
        curTime,
        staffWidth,
        staffHeight,
        reusableTargetMidis,
        currentSong.bpm || 120,
        currentTheme,
        beginnerAidsEnabled,
        currentSong.timeSignature,
        engine.getAbLoop()
      );
    }
    staffCtx.restore();
  }

  // Update HUD only when values change to avoid per-frame DOM invalidations
  const scoreStr = engine.getScore().toString();
  if (scoreStr !== lastHudScore) {
    lastHudScore = scoreStr;
    hudScore.textContent = scoreStr;
  }
  const comboStr = engine.getCombo().toString();
  if (comboStr !== lastHudCombo) {
    lastHudCombo = comboStr;
    hudCombo.textContent = comboStr;
  }
  if (hudTime) {
    const timeStr = `${formatTime(Math.min(curTime, cachedSongDuration))} / ${formatTime(cachedSongDuration)}`;
    if (timeStr !== lastHudTime) {
      lastHudTime = timeStr;
      hudTime.textContent = timeStr;
    }
  }
  if (!isScrubbing && Math.abs(curTime - lastTimelineSynced) >= 0.08) {
    lastTimelineSynced = curTime;
    syncTimelineUI(curTime);
    syncTransportUI(curTime);
  }
  let targetStr = "Done!";
  if (currentInstrument === "drum") {
    if (reusableTargets.length > 0) {
      const labels: string[] = [];
      for (let i = 0; i < reusableTargets.length; i++) {
        const lane = getDrumLaneByMidi(reusableTargets[i].midiNumber);
        const txt = lane ? `${lane.label} (${lane.keyHint})` : midiToNoteName(reusableTargets[i].midiNumber);
        if (!labels.includes(txt)) labels.push(txt);
      }
      targetStr = labels.join(" + ");
    }
  } else if (currentInstrument === "guitar") {
    if (reusableTargets.length > 0) {
      const ch = reusableTargets[0].chordName;
      if (ch) {
        targetStr = `Chord: ${ch}`;
      } else {
        const labels: string[] = [];
        for (let i = 0; i < reusableTargets.length; i++) {
          const g = mapMidiToGuitarStringFret(reusableTargets[i].midiNumber, reusableTargets[i].stringIndex);
          const txt = `${g.stringName}:${g.fret}`;
          if (!labels.includes(txt)) labels.push(txt);
        }
        targetStr = labels.join(" ");
      }
    }
  } else if (reusableTargets.length === 1) {
    const t = reusableTargets[0];
    const fStr = t.finger ? ` (${t.finger})` : "";
    targetStr = `${t.hand === "left" ? "LH" : "RH"}: ${midiToNoteName(t.midiNumber)}${fStr}`;
  } else if (reusableTargets.length > 1) {
    const rh = reusableTargets.find((t) => t.hand === "right");
    const lh = reusableTargets.find((t) => t.hand === "left");
    const rhStr = rh ? `${midiToNoteName(rh.midiNumber)}${rh.finger ? `(${rh.finger})` : ""}` : "-";
    const lhStr = lh ? `${midiToNoteName(lh.midiNumber)}${lh.finger ? `(${lh.finger})` : ""}` : "-";
    targetStr = `RH: ${rhStr} | LH: ${lhStr}`;
  }
  if (targetStr !== lastHudTarget) {
    lastHudTarget = targetStr;
    hudTarget.textContent = targetStr;
  }

  if (
    isPlaying &&
    !hasShownEndOverlay &&
    songNotes.length > 0 &&
    curTime >= cachedSongDuration &&
    reusableTargets.length === 0
  ) {
    hasShownEndOverlay = true;
    isPlaying = false;
    activeProvider.stop();
    engine.pause();
    syncTransportUI(curTime);
    openEndOverlay(songNotes.length);
  }

  requestAnimationFrame(gameLoop);
}

syncTransportUI(0);
requestAnimationFrame(gameLoop);

if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    const isLocal = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
    if (isLocal) {
      void navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {});
      if (typeof caches !== "undefined") {
        void caches
          .keys()
          .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
          .catch(() => {});
      }
      return;
    }
    void navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
