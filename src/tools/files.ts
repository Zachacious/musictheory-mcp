import type { McpServer } from "@modelcontextprotocol/server";
import {
  analyzeHarmony,
  detectKey,
  formatTimeSignature,
  fromABC,
  fromMusicXML,
  GM_PROGRAM_NAMES,
  midiTempoMap,
  midiToSequence,
  parseMidi,
  key as toKey,
} from "musictheoryjs";
import { z } from "zod";
import { fromBase64, handle, LIMITS, ok, READ_ONLY, round } from "../lib.js";
import type { ServerIO } from "../server.js";

type Stream = ReturnType<typeof midiToSequence>;

/**
 * Key, chord timeline, range, and size of a beat-timed stream.
 *
 * `key` comes from `analyzeHarmony`, which reads it from what the chords do
 * (`detectProgressionKey`); forcing a pitch-count key here would bring back
 * the dominant-key misreading (a I–vi–ii–V file read as G instead of C).
 * `keyCandidates` are the pitch-count ranking over the whole stream, for
 * comparison.
 *
 * With `windowed`, the chord timeline, cadences, and the chord-based key
 * cover only the first `maxSpans` onsets, the part the result shows anyway.
 * The remote server sets it so a very long file stays inside a Worker's CPU
 * budget (analysis is linear, about 2 ms per 1,000 notes); the local server
 * analyzes everything.
 */
export function summarizeStream(stream: Stream, { maxSpans = 96, windowed = false, respell = false } = {}) {
  if (!stream.length) return { notes: 0 };
  // MIDI carries no spelling (every note arrives as a sharp), so a MIDI
  // stream is read once for its key, respelled into it (Eb, not D#), and
  // read again. Notation keeps the spelling it was written with.
  if (respell) {
    const key = analyzeHarmony(windowedPart(stream, maxSpans, windowed).analyzed).key;
    return summarizeStream(
      stream.map((e) => ({ ...e, pitch: key.respell(e.pitch) })),
      { maxSpans, windowed },
    );
  }
  const pitches = stream.map((e) => e.pitch);
  const low = pitches.reduce((a, b) => (b.midi < a.midi ? b : a));
  const high = pitches.reduce((a, b) => (b.midi > a.midi ? b : a));
  const end = stream.reduce((m, e) => Math.max(m, e.start + e.duration), 0);
  const keys = detectKey(pitches).slice(0, 3);
  const { analyzed, cutoff } = windowedPart(stream, maxSpans, windowed);
  const harmony = analyzeHarmony(analyzed);
  return {
    notes: stream.length,
    beats: round(end, 2),
    range: { low: low.toString(), high: high.toString() },
    key: harmony.key.toString(),
    keyCandidates: keys.map((k) => ({ key: toKey(k.key).toString(), score: round(k.score, 3) })),
    ...(cutoff === undefined ? {} : { harmonyAnalyzedToBeat: round(cutoff, 2) }),
    chords: harmony.timeline.slice(0, maxSpans).map((s) => ({
      start: round(s.start, 2),
      end: round(s.end, 2),
      chord: s.chord ? s.chord.toString() : null,
      roman: s.roman,
      function: s.function?.kind ?? null,
    })),
    chordsTruncated: cutoff !== undefined || harmony.timeline.length > maxSpans,
    cadences: harmony.cadences,
  };
}

/** The first `maxSpans` onsets of a stream when windowed, else all of it. */
function windowedPart(stream: Stream, maxSpans: number, windowed: boolean) {
  const onsets = windowed ? [...new Set(stream.map((e) => e.start))].sort((a, b) => a - b) : [];
  const cutoff = onsets.length > maxSpans ? onsets[maxSpans] : undefined;
  return { analyzed: cutoff === undefined ? stream : stream.filter((e) => e.start < cutoff), cutoff };
}

/** Lyrics as one line of text, or null when there are none. */
function lyricText(lyrics: readonly { readonly text: string }[]): string | null {
  return (
    lyrics
      .slice(0, 256)
      .map((l) => l.text)
      .join(" ") || null
  );
}

export function registerFileTools(server: McpServer, io: ServerIO): void {
  const source = io.local ? "Give the file as base64, or a local path." : "Give the file as base64 (at most 512 KB).";

  server.registerTool(
    "analyze_midi",
    {
      title: "Analyze MIDI",
      description: `Read a Standard MIDI File and analyze it: tracks with their instruments and note counts, tempo changes, time and key signatures, then the key, a chord timeline with Roman numerals, cadences, and the range, for the whole file or one track. ${source}`,
      inputSchema: z.object({
        base64: z
          .string()
          .max(Math.ceil((LIMITS.midiBytes * 4) / 3) + 64)
          .optional(),
        ...(io.local ? { path: z.string().max(1024).optional() } : {}),
        track: z
          .number()
          .int()
          .min(0)
          .max(255)
          .optional()
          .describe("Analyze only this track (default: all tracks together)"),
      }),
      annotations: READ_ONLY,
    },
    handle(async (input) => {
      const args = input as { base64?: string; path?: string; track?: number };
      const bytes =
        args.path && io.readFile ? await io.readFile(args.path) : args.base64 ? fromBase64(args.base64) : null;
      if (!bytes) throw new TypeError(io.local ? 'give "base64" or "path"' : 'give "base64"');
      if (bytes.length > LIMITS.midiBytes && !io.local) throw new RangeError("MIDI file is over 512 KB");
      const file = parseMidi(bytes);
      const stream = midiToSequence(file, {
        sustain: true,
        ...(args.track !== undefined ? { track: args.track } : {}),
      });
      const beat = (tick: number) => round(tick / file.ppq, 2);
      return ok({
        format: file.format,
        ppq: file.ppq,
        tracks: file.tracks.map((t, i) => ({
          track: i,
          name: t.name ?? null,
          notes: t.notes.length,
          instruments: (t.programs ?? []).map((p) => GM_PROGRAM_NAMES[p.program] ?? p.program),
        })),
        tempo: midiTempoMap(file).map((t) => ({ beat: round(t.beat, 2), bpm: round(t.bpm, 1) })),
        timeSignatures: (file.timeSignatureMap ?? []).map((m) => ({
          beat: beat(m.tick),
          timeSignature: formatTimeSignature(m.timeSignature),
        })),
        keySignatures: (file.keySignatures ?? []).map((k) => ({ beat: beat(k.tick), key: k.key })),
        analysis: summarizeStream(stream, { windowed: !io.local, respell: true }),
      });
    }),
  );

  server.registerTool(
    "read_notation",
    {
      title: "Read notation",
      description:
        "Read ABC or MusicXML text (format detected) and analyze it: title, key, meter, tempo, each part's notes, chord symbols, and lyrics, plus the detected key and a chord timeline with Roman numerals.",
      inputSchema: z.object({
        text: z.string().min(1).max(LIMITS.notationChars),
        format: z.enum(["abc", "musicxml"]).optional(),
      }),
      annotations: READ_ONLY,
    },
    handle(({ text, format }) => {
      const isXml = format ? format === "musicxml" : text.trimStart().startsWith("<");
      if (isXml) {
        const doc = fromMusicXML(text);
        return ok({
          format: "musicxml",
          title: doc.title ?? null,
          key: doc.key ? String(doc.key) : null,
          meter: doc.timeSignature ? formatTimeSignature(doc.timeSignature) : null,
          tempo: doc.tempo ?? null,
          parts: doc.parts.map((part) => ({
            name: part.name ?? null,
            harmony: part.harmony.slice(0, 128).map((h) => String(h.chord)),
            lyrics: lyricText(part.lyrics),
            analysis: summarizeStream(part.stream, { windowed: !io.local }),
          })),
        });
      }
      const tune = fromABC(text);
      return ok({
        format: "abc",
        title: tune.title ?? null,
        key: tune.key ?? null,
        meter: tune.meter ?? null,
        tempo: tune.tempo ?? null,
        voices: Math.max(1, tune.voices.length),
        harmony: tune.harmony.slice(0, 128).map((h) => String(h.chord)),
        lyrics: lyricText(tune.lyrics),
        analysis: summarizeStream(tune.stream, { windowed: !io.local }),
      });
    }),
  );
}
