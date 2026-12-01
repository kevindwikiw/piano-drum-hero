import type { InputProvider, NoteEvent } from "./types";
import { midiToNoteName } from "../core/notes";

export class MockInputProvider implements InputProvider {
  public name = "Mock/Virtual Input";
  private callback: ((event: NoteEvent) => void) | null = null;
  private running = false;

  public async isAvailable(): Promise<boolean> {
    return true;
  }

  public async start(onNote: (event: NoteEvent) => void): Promise<void> {
    this.callback = onNote;
    this.running = true;
  }

  public stop(): void {
    this.running = false;
    this.callback = null;
  }

  public simulateNote(midiNumber: number, type: "noteOn" | "noteOff", velocity = 100): void {
    if (!this.running || !this.callback) return;
    this.callback({
      note: midiToNoteName(midiNumber),
      midiNumber,
      velocity,
      type,
      timestamp: Date.now(),
    });
  }
}
