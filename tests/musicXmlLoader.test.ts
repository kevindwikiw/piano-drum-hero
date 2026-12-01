import { describe, it, expect } from "bun:test";
import { parseMusicXml } from "../src/ui/musicXmlLoader";

const SAMPLE_MUSICXML = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1">
  <work><work-title>Piano Sample</work-title></work>
  <identification>
    <creator type="composer">Test Composer</creator>
  </identification>
  <part id="P1">
    <measure number="1">
      <attributes>
        <divisions>2</divisions>
      </attributes>
      <direction>
        <sound tempo="120"/>
      </direction>
      <note>
        <pitch><step>C</step><octave>4</octave></pitch>
        <duration>2</duration>
        <staff>1</staff>
      </note>
      <note>
        <chord/>
        <pitch><step>E</step><octave>4</octave></pitch>
        <duration>2</duration>
        <staff>1</staff>
      </note>
      <backup><duration>2</duration></backup>
      <note>
        <pitch><step>C</step><octave>3</octave></pitch>
        <duration>2</duration>
        <tie type="start"/>
        <staff>2</staff>
      </note>
    </measure>
    <measure number="2">
      <note>
        <pitch><step>C</step><octave>3</octave></pitch>
        <duration>2</duration>
        <tie type="stop"/>
        <staff>2</staff>
      </note>
    </measure>
  </part>
</score-partwise>`;

describe("MusicXML Loader", () => {
  it("rejects non-MusicXML text cleanly", () => {
    expect(() => parseMusicXml("not xml")).toThrow();
  });

  it("parses title, tempo, chords, staff hands, and tied sustain notes", () => {
    const song = parseMusicXml(SAMPLE_MUSICXML, "sample.musicxml");
    expect(song.title).toBe("Piano Sample");
    expect(song.artist).toBe("Test Composer");
    expect(song.bpm).toBe(120);
    expect(song.tracks.length).toBe(2);

    const rh = song.tracks.find((t) => t.name.includes("Right"))!;
    const lh = song.tracks.find((t) => t.name.includes("Left"))!;

    expect(rh.notes.length).toBe(2); // C4 + E4 chord
    expect(rh.notes[0].midiNumber).toBe(60);
    expect(rh.notes[1].midiNumber).toBe(64);
    expect(rh.notes[0].startTime).toBeCloseTo(rh.notes[1].startTime, 5);

    expect(lh.notes.length).toBe(1); // Tied C3 across measure 1 & 2
    expect(lh.notes[0].midiNumber).toBe(48);
    expect(lh.notes[0].duration).toBeCloseTo(1.0, 4); // 2 beats at 120 BPM = 1.0s
  });
});
