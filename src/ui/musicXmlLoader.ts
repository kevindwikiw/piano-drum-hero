import type { Hand, Song, SongNote } from "../song/types";

const STEP_TO_SEMITONE: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

function getTagText(xml: string, tag: string): string | null {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i");
  const match = re.exec(xml);
  return match ? match[1].trim() : null;
}

function getAttr(tagStr: string, attr: string): string | null {
  const re = new RegExp(`${attr}\\s*=\\s*["']([^"']+)["']`, "i");
  const match = re.exec(tagStr);
  return match ? match[1] : null;
}

function pitchToMidi(step: string, octave: number, alter: number): number {
  const semi = STEP_TO_SEMITONE[step.toUpperCase()] ?? 0;
  return (octave + 1) * 12 + semi + alter;
}

/**
 * Parses a MusicXML (.musicxml / .xml) score string into a Piano Hero Song.
 * Supports <divisions>, <sound tempo>, <measure>, <note>, <chord/>, <rest/>,
 * <backup>, <forward>, <staff> (1=RH, 2=LH), and <tie>.
 */
export function parseMusicXml(xmlText: string, fileName: string = "Custom MusicXML"): Song {
  if (!xmlText || (!xmlText.includes("<score-partwise") && !xmlText.includes("<score-timewise"))) {
    throw new Error("Invalid MusicXML: missing <score-partwise> root element");
  }

  const rawTitle =
    getTagText(xmlText, "movement-title") ||
    getTagText(xmlText, "work-title") ||
    fileName.replace(/\.(musicxml|xml)$/i, "");
  const title = rawTitle || "Custom MusicXML";

  const composerMatch = /<creator[^>]*type=["']composer["'][^>]*>([\s\S]*?)<\/creator>/i.exec(xmlText);
  const artist = composerMatch ? composerMatch[1].trim() : "MusicXML Import";

  let divisions = 1;
  let bpm = 120;
  let timeSignature: { numerator: number; denominator: number } | undefined;
  let currentSeconds = 0;
  let lastNoteStartSeconds = 0;

  const rhNotes: SongNote[] = [];
  const lhNotes: SongNote[] = [];
  // Track open tied notes by `${midi}:${hand}` so tie stop extends duration cleanly
  const openTies = new Map<string, SongNote>();

  // Extract measures in order
  const measureRe = /<measure\b[^>]*>([\s\S]*?)<\/measure>/gi;
  let measureMatch: RegExpExecArray | null;

  while ((measureMatch = measureRe.exec(xmlText)) !== null) {
    const measureBody = measureMatch[1];

    // Tokenize top-level events inside <measure>: <attributes>, <direction>, <sound>, <note>, <backup>, <forward>
    const eventRe =
      /<(attributes|sound|direction|note|backup|forward)\b([^>]*)>([\s\S]*?)<\/\1>|<(sound)\b([^>]*)\/>/gi;
    let evMatch: RegExpExecArray | null;

    while ((evMatch = eventRe.exec(measureBody)) !== null) {
      const tagName = (evMatch[1] || evMatch[4] || "").toLowerCase();
      const attrs = evMatch[2] || evMatch[5] || "";
      const body = evMatch[3] || "";

      if (tagName === "attributes") {
        const divText = getTagText(body, "divisions");
        if (divText) {
          const parsedDiv = parseFloat(divText);
          if (parsedDiv > 0) divisions = parsedDiv;
        }
        const beatsText = getTagText(body, "beats");
        const beatTypeText = getTagText(body, "beat-type");
        if (beatsText && beatTypeText && !timeSignature) {
          const num = parseInt(beatsText, 10);
          const den = parseInt(beatTypeText, 10);
          if (num > 0 && den > 0) {
            timeSignature = { numerator: num, denominator: den };
          }
        }
      } else if (tagName === "sound") {
        const tempoAttr = getAttr(attrs, "tempo");
        if (tempoAttr) {
          const parsedTempo = parseFloat(tempoAttr);
          if (parsedTempo > 0) bpm = parsedTempo;
        }
      } else if (tagName === "direction") {
        const soundMatch = /<sound\b([^>]*)\/?>/i.exec(body);
        if (soundMatch) {
          const tempoAttr = getAttr(soundMatch[1], "tempo");
          if (tempoAttr) {
            const parsedTempo = parseFloat(tempoAttr);
            if (parsedTempo > 0) bpm = parsedTempo;
          }
        }
        const perMinText = getTagText(body, "per-minute");
        if (perMinText) {
          const parsedBpm = parseFloat(perMinText);
          if (parsedBpm > 0) bpm = parsedBpm;
        }
      } else if (tagName === "backup") {
        const durText = getTagText(body, "duration");
        if (durText) {
          const durDivs = parseFloat(durText);
          const secPerDiv = 60 / bpm / divisions;
          currentSeconds = Math.max(0, currentSeconds - durDivs * secPerDiv);
        }
      } else if (tagName === "forward") {
        const durText = getTagText(body, "duration");
        if (durText) {
          const durDivs = parseFloat(durText);
          const secPerDiv = 60 / bpm / divisions;
          currentSeconds += durDivs * secPerDiv;
        }
      } else if (tagName === "note") {
        const isGrace = /<grace\b/i.test(body);
        if (isGrace) continue;

        const isChord = /<chord\b/i.test(body);
        const isRest = /<rest\b/i.test(body);
        const durText = getTagText(body, "duration");
        const durDivs = durText ? parseFloat(durText) : divisions;
        const secPerDiv = 60 / bpm / divisions;
        const durationSec = Math.max(0.05, durDivs * secPerDiv);

        const noteStart = isChord ? lastNoteStartSeconds : currentSeconds;

        if (!isRest) {
          const step = getTagText(body, "step");
          const octaveText = getTagText(body, "octave");
          if (step && octaveText) {
            const alterText = getTagText(body, "alter");
            const alter = alterText ? parseInt(alterText, 10) : 0;
            const octave = parseInt(octaveText, 10);
            const midiNumber = pitchToMidi(step, octave, alter);

            const staffText = getTagText(body, "staff");
            const hand: Hand =
              staffText === "2" ? "left" : staffText === "1" ? "right" : midiNumber < 60 ? "left" : "right";

            const fingeringText = getTagText(body, "fingering");
            const parsedFinger = fingeringText ? parseInt(fingeringText, 10) : NaN;
            const finger =
              parsedFinger >= 1 && parsedFinger <= 5 ? (parsedFinger as 1 | 2 | 3 | 4 | 5) : undefined;

            const hasTieStop = /<tie\b[^>]*type=["']stop["']/i.test(body);
            const hasTieStart = /<tie\b[^>]*type=["']start["']/i.test(body);
            const tieKey = `${midiNumber}:${hand}`;

            if (hasTieStop && openTies.has(tieKey)) {
              const prevNote = openTies.get(tieKey)!;
              prevNote.duration += durationSec;
              if (!hasTieStart) {
                openTies.delete(tieKey);
              }
            } else {
              const songNote: SongNote = {
                midiNumber,
                startTime: noteStart,
                duration: durationSec,
                hand,
                ...(finger ? { finger } : {}),
              };
              if (hand === "left") {
                lhNotes.push(songNote);
              } else {
                rhNotes.push(songNote);
              }
              if (hasTieStart) {
                openTies.set(tieKey, songNote);
              }
            }
          }
        }

        if (!isChord) {
          lastNoteStartSeconds = currentSeconds;
          currentSeconds += durDivs * secPerDiv;
        }
      }
    }
  }

  if (rhNotes.length === 0 && lhNotes.length === 0) {
    throw new Error("No playable notes found in MusicXML file");
  }

  let totalDuration = 0;
  for (const n of rhNotes) {
    if (n.startTime + n.duration > totalDuration) totalDuration = n.startTime + n.duration;
  }
  for (const n of lhNotes) {
    if (n.startTime + n.duration > totalDuration) totalDuration = n.startTime + n.duration;
  }

  const tracks = [];
  if (rhNotes.length > 0) {
    tracks.push({ name: "Right Hand (Treble)", notes: rhNotes });
  }
  if (lhNotes.length > 0) {
    tracks.push({ name: "Left Hand (Bass)", notes: lhNotes });
  }

  return {
    id: `mxml-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    artist,
    bpm: Math.round(bpm),
    timeSignature: timeSignature ?? { numerator: 4, denominator: 4 },
    duration: totalDuration,
    tracks,
  };
}
