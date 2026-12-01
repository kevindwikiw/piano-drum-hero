export interface NoteEvent {
  note: string;       // e.g. "C4"
  midiNumber: number; // e.g. 60
  velocity?: number;  // 0 - 127
  type: "noteOn" | "noteOff";
  timestamp: number;
}

export interface InputProvider {
  name: string;
  isAvailable(): Promise<boolean>;
  start(onNote: (event: NoteEvent) => void): Promise<void>;
  stop(): void;
  setExpectedNotes?(targetMidis: number[]): void;
}
