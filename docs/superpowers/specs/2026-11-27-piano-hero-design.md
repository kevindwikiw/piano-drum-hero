# Design Document: Piano Hero (Web-based Piano Learning App)

**Date:** 2026-11-27  
**Status:** Approved by User  
**Author:** Antigravity & User  

---

## 1. Intent and the "Why"
The user owns an electric piano (**Roland RP107**) and wants to learn and practice songs with a gamified falling-notes interface (similar to *Guitar Hero* or *Synthesia* / *Piano Tiles*). Existing commercial apps charge expensive subscriptions; this project creates a free, open, and high-performance web application designed for real practice on an actual instrument.

The app initially detects notes played on the piano via the **computer microphone** (audio listening), and is architected with a pluggable input system so **USB MIDI** can be enabled seamlessly when a USB cable is connected.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
* **Smooth 60 FPS Visual Waterfall:** A canvas-based falling-note timeline descending toward an interactive, responsive piano keyboard at the bottom.
* **Microphone Pitch Detection:** Real-time audio analysis using Web Audio API and autocorrelation / McLeod pitch detection to accurately detect monophonic piano notes played from the Roland RP107 speakers.
* **Modular Input Architecture (`InputProvider`):** Decoupled input layer supporting:
  1. `MicrophonePitchInput` (active initially)
  2. `WebMidiInput` (for USB / Bluetooth MIDI connection)
* **Two Practice Modes:**
  1. *Wait Mode (Synthesia style):* The song pauses at the hit line until the user plays the correct note.
  2. *Rhythm Mode (Guitar Hero style):* Continuous playback with hit timing windows (Perfect, Good, Miss) and combo score counter.
* **Song Loading:** Built-in starter melody exercises (e.g. *Ode to Joy*, *Twinkle Twinkle Little Star*, Major Scales) plus support for loading user `.mid` (MIDI) files.
* **Modern Developer Stack:** Powered by **Bun** (runtime & package manager) and **Rsbuild** (Rspack-powered Rust bundler) with TypeScript.

### Non-Goals (V1)
* Polyphonic chord detection over microphone (acoustic chord analysis is inherently unreliable; chords are reserved for MIDI mode).
* Multiplayer or cloud leaderboard accounts (kept 100% client-side for zero latency and offline capability).
* Full digital audio workstation (DAW) editing features.

### Anti-Goals
* Heavy, sluggish web frameworks with high rendering overhead that drop frames during note cascades.
* Cloud API dependencies or server-side audio processing that introduces network lag.

---

## 3. Architecture & Technical Choices

### 3.1 Stack
* **Runtime & Package Manager:** Bun (`bun 1.3.x`)
* **Build System & Dev Server:** Rsbuild (`@rsbuild/core`) with TypeScript
* **Rendering Engine:** HTML5 2D Canvas with `requestAnimationFrame`, sub-pixel timing, and DPI-aware scaling.
* **Audio Engine:**
  * Web Audio API `AudioContext`
  * `AnalyserNode` with time-domain data for pitch extraction (McLeod Pitch Method / normalized autocorrelation).
  * Web Audio Synthesizer (polyphonic oscillator or soundfont audio) for playback/guide audio.

### 3.2 Pluggable Input System
```typescript
export interface NoteEvent {
  note: string;       // e.g. "C4"
  midiNumber: number; // e.g. 60
  velocity?: number;  // 0 - 127
  type: 'noteOn' | 'noteOff';
  timestamp: number;
}

export interface InputProvider {
  name: string;
  isAvailable(): Promise<boolean>;
  start(onNote: (event: NoteEvent) => void): Promise<void>;
  stop(): void;
}
```
* `MicrophonePitchInput`: Captures microphone stream via `getUserMedia`, applies noise gate and autocorrelation algorithm, quantizes detected frequencies into standard MIDI note numbers.
* `WebMidiInput`: Accesses `navigator.requestMIDIAccess()`, listens to `midimessage` events on connected ports (e.g., Roland RP107 USB MIDI).

### 3.4 Audio Feedback & Output Handling
* **Acoustic Playback in Mic Mode:** When playing via Microphone listening, the Roland RP107's own physical speakers provide the live audio. Built-in Web Audio synthesis is **muted by default during active mic gameplay** to avoid acoustic feedback loops (preventing the microphone from hearing the computer's speakers). The synthesizer is used for song previews in menus, metronome, or when playing in MIDI/Silent mode with headphones.
* **Microphone DSP Settings:** `getUserMedia` requests `{ echoCancellation: false, noiseSuppression: false, autoGainControl: false }` for raw, uncolored musical instrument pitch fidelity.

### 3.5 Hit Evaluation & Note Off
* **Onset-based Evaluation:** In Microphone mode, hits are evaluated strictly on note attack (`noteOn`). Because piano acoustic decay and sustain pedals make microphone release detection unreliable, note duration/hold accuracy is cosmetic in Mic mode and reserved for strict scoring in USB MIDI mode.

### 3.6 Target Platform (V1)
* **Primary Target:** Desktop & Laptop browsers (Chromium / Google Chrome, Microsoft Edge) running on Windows / macOS / Linux with native Web Audio and Web MIDI support.
* **Layout:** Responsive widescreen canvas optimized for 16:9 and 16:10 laptop/desktop screens placed near or on the piano music stand.

### 3.7 Song Track & Polyphony Handling in Mic Mode
* **Melody / Hand Isolation (Option A):** When loading multi-track or polyphonic `.mid` files in Microphone mode, the app provides a track/hand selector (e.g. Right Hand / Melody vs. Left Hand / Accompaniment) and automatically extracts the active single-line melody (top-note reduction). This allows clear, unambiguous single-note practice over the microphone without polyphonic clutter. When switching to USB MIDI mode, the full polyphonic two-hand arrangement is unlocked.

### 3.8 Two-Hand Practice Architecture (Right & Left Hand)
* **Hand Attribution:** Each note is attributed to a hand (`hand: 'right' | 'left'`).
* **Visual Color Coding:**
  * **Right Hand:** Electric Cyan (`#00d2d3` white keys, `#00b894` black keys).
  * **Left Hand:** Radiant Amber/Orange (`#ff9f43` white keys, `#e17055` black keys).
* **Hand Practice Modes:**
  * **Both Hands:** Displays both hands simultaneously on the waterfall.
  * **Right Hand Only:** Filters down to right-hand notes for melody practice.
  * **Left Hand Only:** Filters down to left-hand notes for bass/chords practice.
* **Microphone Mode Rules (Option A):**
  * In "Both Hands" mode via microphone, hitting either active hand's note advances the step (accounting for acoustic polyphony limitations).
  * In "Right Hand Only" or "Left Hand Only" mode, the detector strictly tests for that specific hand's notes.
  * Full polyphonic chord & multi-key detection is supported in USB MIDI mode.
* **MIDI Hand Splitting:**
  * If a MIDI file has multiple tracks, Track 1 is treated as Right Hand and Track 2 as Left Hand.
  * If a MIDI file has a single track, notes are split by pitch: notes $\ge$ C4 (60) are assigned to Right Hand, and notes $<$ C4 are assigned to Left Hand.

### 3.9 Performance & Zero-Lag Infrastructure Architecture
* **Audio-Render Decoupling:** Decouple pitch detection processing from `requestAnimationFrame` render loop to prevent UI thread frame drops. Audio analysis runs on a throttled interval (~35 Hz / ~28 ms) or dedicated worker with fixed pre-allocated typed arrays, eliminating Garbage Collector (GC) allocation pauses.
* **Geometry & Layout Memoization:** Memoize piano key layouts (`calculateKeyPositions`) and active note ranges, recomputing only when canvas viewport dimensions change, keeping `gameLoop` render overhead near 0 ms.
* **Pre-calculated Stave Offsets:** Note stave Y-positions and ledger lines are calculated with pre-mapped lookup tables.

### 3.10 Song Upload UX & Local Library Persistence
* **Explicit Upload Control:** Prominent "📁 Upload MIDI" button with hidden multi-file `<input type="file" accept=".mid,.midi">` in the HUD control bar.
* **Library Persistence:** Uploaded custom songs are automatically serialized and cached in browser `localStorage` / `IndexedDB`, maintaining custom song library across page reloads with a "Delete Custom Song" option.

### 3.11 Top Ribbon Grand Staff (Not Balok) Display (Option 1)
* **Grand Staff Layout:** A horizontal musical stave ribbon pinned between the HUD and the waterfall highway:
  * **Treble Clef (Kunci G):** 5 lines for Right Hand treble notes (E4 to F5, plus ledger lines for C4, A5, etc.).
  * **Bass Clef (Kunci F):** 5 lines for Left Hand bass notes (G2 to A3, plus ledger lines for C3, C4, etc.).
  * **Middle C (C4) Ledger Line:** Visual connector between Treble and Bass staves.
* **Note Representation:** Real oval note heads with stems, positioned on exact staff line/space positions:
  * Right-hand notes rendered in Electric Cyan (`#00d2d3`).
  * Left-hand notes rendered in Radiant Amber (`#ff9f43`).
* **Synchronized Playhead Cursor:** A vertical glowing cursor line indicating current time position across active and upcoming measures.

---

## 4. Approaches Considered

1. **Rsbuild + Bun + Canvas 2D (Selected):**
   * *Trade-off:* Fast compile and HMR with Rust-based Rspack, predictable 60fps rendering, lightweight bundle, zero runtime latency.
2. **Three.js 3D Highway:**
   * *Trade-off:* Provides a 3D perspective similar to Guitar Hero, but adds significant 3D math and bundle weight, making 88-key piano layouts harder to read on mobile or laptop screens. Dropped for V1 in favor of the clean 2D waterfall.
3. **Electron / Desktop Native:**
   * *Trade-off:* Requires packaging and installation. Modern browsers support Web Audio and Web MIDI natively without needing a heavy desktop shell. Dropped in favor of a modern web app.

---

## 5. Left to the Builder
* Exact UI layout and color theme (dark neon / arcade styling).
* Pitch detection tuning parameters (frequency buffer size, clarity threshold, noise gate).
* Sound synthesis waveforms for preview playback.
