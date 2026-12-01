import { describe, it, expect } from "bun:test";
import type { InputProvider, NoteEvent } from "../src/input/types";
import { MockInputProvider } from "../src/input/MockInputProvider";

describe("InputProvider Abstraction", () => {
  it("defines consistent NoteEvent contract", () => {
    const event: NoteEvent = {
      note: "C4",
      midiNumber: 60,
      velocity: 100,
      type: "noteOn",
      timestamp: Date.now(),
    };
    expect(event.midiNumber).toBe(60);
    expect(event.type).toBe("noteOn");
  });

  it("subscribes and receives note events through InputProvider", async () => {
    const provider: InputProvider = new MockInputProvider();
    expect(await provider.isAvailable()).toBe(true);

    const received: NoteEvent[] = [];
    await provider.start((event) => {
      received.push(event);
    });

    (provider as MockInputProvider).simulateNote(60, "noteOn");
    (provider as MockInputProvider).simulateNote(60, "noteOff");

    expect(received.length).toBe(2);
    expect(received[0].midiNumber).toBe(60);
    expect(received[0].type).toBe("noteOn");
    expect(received[1].type).toBe("noteOff");

    provider.stop();
  });
});
