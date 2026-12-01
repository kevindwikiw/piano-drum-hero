# Piano & Drum Hero — Drum Mode Design

## Overview
Add an **Instrument Switcher (`Piano` | `Drum`)** so users can choose what they want to train. Selecting **Drum** transforms the stage into a Guitar Hero / Rock Band-style 7-lane drum trainer with Wait Mode, Rhythm Mode, interactive touch/keyboard pads, Web MIDI (Channel 10 E-Drums), procedural Web Audio drum synthesis, and standard percussion notation.

## Architecture

### 1. Canonical 7-Lane General MIDI Drum Kit (`src/drum/drumKit.ts`)
All GM percussion notes (from built-in grooves, imported `.mid` Channel 10 tracks, or E-Drum hardware) normalize to 7 canonical lanes:
1. `49` **Crash** (`A`)
2. `42` **Hi-Hat** (`S`) — also accepts `44`, `46`
3. `38` **Snare** (`D`) — also accepts `37`, `40`
4. `36` **Kick** (`Space`) — also accepts `35` (rendered as wide Guitar Hero kick bar)
5. `48` **Tom 1** (`J`) — also accepts `50`
6. `45` **Tom 2 / Floor** (`K`) — also accepts `47`, `43`, `41`
7. `51` **Ride** (`L`) — also accepts `59`, `53`

### 2. Procedural Web Audio Drum Synth (`src/audio/drumSynth.ts`)
Zero-latency synthesized sounds on pad tap, keyboard hit, or MIDI trigger (Kick pitch sweep, Snare noise+body, Hi-Hat high-pass noise, Toms, metallic Crash/Ride).

### 3. Drum Visuals & Notation
- **7-Pad Drum Kit (`src/render/DrumRenderer.ts`)**: Tactile pads on `#piano-canvas` with key labels (`A S D SPACE J K L`), target highlights, press animation, and multi-touch pointer hit-testing.
- **Guitar Hero Drum Highway (`src/render/DrumWaterfallRenderer.ts`)**: 7 vertical lanes with rounded note gems + wide horizontal Kick bars across the highway.
- **Percussion Staff (`src/render/DrumStaffRenderer.ts`)**: 5-line percussion clef (`𝄍`) with `×` noteheads for cymbals/hi-hat and solid noteheads for kick/snare/toms.

### 4. Starter Grooves & MIDI Channel 10 Support
- `src/drum/starterDrumSongs.ts`: *Basic Rock Beat*, *Pop Four-on-the-Floor*, and *16th Fill & Crash*.
- `src/ui/midiLoader.ts`: Tag tracks originating from MIDI Channel 10 (`channel === 9`) with `isDrum: true` so imported MIDI files automatically populate Drum Mode.
