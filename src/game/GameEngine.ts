import type { Song, SongNote, Hand } from "../song/types";
import { ScoreTracker, type HitScore } from "./Scoring";

export type HandPracticeMode = "both" | "right" | "left";

export interface EngineOptions {
  mode: "wait" | "rhythm";
  handMode?: HandPracticeMode;
}

export class GameEngine {
  private song: Song;
  private mode: "wait" | "rhythm";
  private handMode: HandPracticeMode;
  private currentTime: number = 0;
  private isRunning: boolean = false;
  private waitingForNote: boolean = false;
  private currentNoteIndex: number = 0;
  private notes: SongNote[] = [];
  private scoreTracker = new ScoreTracker();
  private hitNotes = new Set<number>();
  private playbackRate: number = 1;
  private abLoop: { start: number; end: number } | null = null;

  constructor(song: Song, options: EngineOptions = { mode: "wait" }) {
    this.song = song;
    this.mode = options.mode;
    this.handMode = options.handMode || "both";
    this.refreshNotes();
  }

  private refreshNotes(): void {
    // Collect all notes from all tracks
    const allNotes: SongNote[] = [];
    for (const track of this.song.tracks) {
      for (const note of track.notes) {
        const hand = note.hand || (note.midiNumber < 60 ? "left" : "right");
        if (this.handMode === "both" || this.handMode === hand) {
          allNotes.push({ ...note, hand });
        }
      }
    }
    // Sort chronologically by startTime, then by hand (left before right)
    this.notes = allNotes.sort((a, b) => a.startTime - b.startTime || a.midiNumber - b.midiNumber);
  }

  public setSong(song: Song): void {
    this.song = song;
    this.refreshNotes();
    this.reset();
  }

  public setMode(mode: "wait" | "rhythm"): void {
    this.mode = mode;
    this.waitingForNote = false;
  }

  public getMode(): "wait" | "rhythm" {
    return this.mode;
  }

  public setHandMode(handMode: HandPracticeMode): void {
    this.handMode = handMode;
    this.refreshNotes();
    this.reset();
  }

  public getHandMode(): HandPracticeMode {
    return this.handMode;
  }

  public setPlaybackRate(rate: number): void {
    this.playbackRate = Math.max(0.25, Math.min(2.0, rate || 1));
  }

  public getPlaybackRate(): number {
    return this.playbackRate;
  }

  public setAbLoop(loop: { start: number; end: number } | null): void {
    if (loop && loop.end > loop.start + 0.1) {
      this.abLoop = { start: Math.max(0, loop.start), end: loop.end };
    } else {
      this.abLoop = null;
    }
  }

  public getAbLoop(): { start: number; end: number } | null {
    return this.abLoop;
  }

  public start(): void {
    this.isRunning = true;
  }

  public pause(): void {
    this.isRunning = false;
  }

  public reset(): void {
    this.currentTime = 0;
    this.currentNoteIndex = 0;
    this.waitingForNote = false;
    this.hitNotes.clear();
    this.scoreTracker.reset();
  }

  public seekTo(timeSeconds: number): void {
    this.currentTime = Math.max(0, timeSeconds);
    this.waitingForNote = false;

    let nextIdx = this.notes.length;
    for (let i = 0; i < this.notes.length; i++) {
      if (this.notes[i].startTime >= this.currentTime - 0.05) {
        nextIdx = i;
        break;
      }
    }
    this.currentNoteIndex = nextIdx;

    for (const idx of this.hitNotes) {
      if (idx >= nextIdx) {
        this.hitNotes.delete(idx);
      }
    }
  }

  public update(deltaTime: number): void {
    if (!this.isRunning) return;
    const scaledDt = deltaTime * this.playbackRate;

    if (this.mode === "wait") {
      const targets = this.getCurrentTargetNotes();
      if (targets.length > 0) {
        const earliestTime = targets[0].startTime;
        if (this.currentTime + scaledDt >= earliestTime) {
          const hasUnhitTarget = targets.some((_, idx) => !this.hitNotes.has(this.currentNoteIndex + idx));
          if (hasUnhitTarget) {
            this.currentTime = earliestTime;
            this.waitingForNote = true;
            return;
          }
        }
      }
    }

    this.currentTime += scaledDt;

    if (this.abLoop && this.currentTime >= this.abLoop.end) {
      this.seekTo(this.abLoop.start);
      return;
    }

    if (this.mode === "rhythm") {
      while (
        this.currentNoteIndex < this.notes.length &&
        this.currentTime > this.notes[this.currentNoteIndex].startTime + 0.2
      ) {
        if (!this.hitNotes.has(this.currentNoteIndex)) {
          this.scoreTracker.registerMiss();
        }
        this.currentNoteIndex++;
      }
    }
  }

  public onNoteInput(midiNumber: number): HitScore | null {
    if (!this.isRunning) return null;
    const targets = this.getCurrentTargetNotes();
    if (targets.length === 0) return null;

    if (this.mode === "wait") {
      // In Wait Mode (Option A): matching ANY target note in the cluster satisfies the step
      for (let i = 0; i < targets.length; i++) {
        const target = targets[i];
        const noteIdx = this.currentNoteIndex + i;
        if (midiNumber === target.midiNumber) {
          this.hitNotes.add(noteIdx);
          this.waitingForNote = false;
          // Advance past this cluster
          this.currentNoteIndex += targets.length;
          return this.scoreTracker.evaluateHit(0);
        }
      }
      return null;
    } else {
      // Rhythm mode: evaluate nearest target note
      for (let i = 0; i < targets.length; i++) {
        const target = targets[i];
        const noteIdx = this.currentNoteIndex + i;
        const timeDelta = this.currentTime - target.startTime;
        if (Math.abs(timeDelta) <= 0.16 && midiNumber === target.midiNumber) {
          this.hitNotes.add(noteIdx);
          const hit = this.scoreTracker.evaluateHit(timeDelta);
          this.currentNoteIndex += targets.length;
          return hit;
        }
      }
      return null;
    }
  }

  /**
   * Populates a reusable array with simultaneous target notes within ~40ms window at the playhead
   * to avoid per-frame array allocations in the render loop.
   */
  public fillCurrentTargetNotes(out: SongNote[]): void {
    out.length = 0;
    if (this.currentNoteIndex >= this.notes.length) return;
    const firstTarget = this.notes[this.currentNoteIndex];
    out.push(firstTarget);

    for (let i = this.currentNoteIndex + 1; i < this.notes.length; i++) {
      if (Math.abs(this.notes[i].startTime - firstTarget.startTime) <= 0.04) {
        out.push(this.notes[i]);
      } else {
        break;
      }
    }
  }

  /**
   * Returns simultaneous target notes within ~40ms window at the playhead
   */
  public getCurrentTargetNotes(): SongNote[] {
    const cluster: SongNote[] = [];
    this.fillCurrentTargetNotes(cluster);
    return cluster;
  }

  public getCurrentTargetNote(): SongNote | null {
    const targets = this.getCurrentTargetNotes();
    return targets.length > 0 ? targets[0] : null;
  }

  public isPausedWaitingForNote(): boolean {
    return this.waitingForNote;
  }

  public getCurrentTime(): number {
    return this.currentTime;
  }

  public getScore(): number {
    return this.scoreTracker.getScore();
  }

  public getCombo(): number {
    return this.scoreTracker.getCombo();
  }

  public getMaxCombo(): number {
    return this.scoreTracker.getMaxCombo();
  }

  public getHitCount(): number {
    return this.hitNotes.size;
  }

  public getSong(): Song {
    return this.song;
  }

  public getNotes(): SongNote[] {
    return this.notes;
  }
}
