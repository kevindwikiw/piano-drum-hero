import type { InputProvider, NoteEvent } from "./types";
import { midiToNoteName } from "../core/notes";

export class WebMidiInputProvider implements InputProvider {
  public name = "USB / Bluetooth MIDI";
  private midiAccess: MIDIAccess | null = null;
  private callback: ((event: NoteEvent) => void) | null = null;

  public async isAvailable(): Promise<boolean> {
    return typeof navigator !== "undefined" && typeof navigator.requestMIDIAccess === "function";
  }

  public async start(onNote: (event: NoteEvent) => void): Promise<void> {
    this.callback = onNote;
    if (!navigator.requestMIDIAccess) {
      throw new Error("Web MIDI API is not supported in this browser.");
    }

    this.midiAccess = await navigator.requestMIDIAccess();
    const inputs = this.midiAccess.inputs.values();

    for (const input of inputs) {
      input.onmidimessage = (e) => this.handleMidiMessage(e as MIDIMessageEvent);
    }

    this.midiAccess.onstatechange = (e: Event) => {
      const connEvent = e as MIDIConnectionEvent;
      if (connEvent.port && connEvent.port.type === "input") {
        const port = connEvent.port as MIDIInput;
        if (port.state === "connected") {
          port.onmidimessage = (msg) => this.handleMidiMessage(msg as MIDIMessageEvent);
        }
      }
    };
  }

  private handleMidiMessage(event: MIDIMessageEvent): void {
    if (!this.callback || !event.data || event.data.length < 3) return;

    const [status, noteNumber, velocity] = event.data;
    const command = status >> 4;

    if (command === 0x9) {
      // Note On (or Note Off if velocity is 0)
      const type = velocity > 0 ? "noteOn" : "noteOff";
      this.callback({
        note: midiToNoteName(noteNumber),
        midiNumber: noteNumber,
        velocity,
        type,
        timestamp: Date.now(),
      });
    } else if (command === 0x8) {
      // Note Off
      this.callback({
        note: midiToNoteName(noteNumber),
        midiNumber: noteNumber,
        velocity: 0,
        type: "noteOff",
        timestamp: Date.now(),
      });
    }
  }

  public stop(): void {
    if (this.midiAccess) {
      this.midiAccess.onstatechange = null;
      for (const input of this.midiAccess.inputs.values()) {
        input.onmidimessage = null;
      }
    }
    this.midiAccess = null;
    this.callback = null;
  }
}
