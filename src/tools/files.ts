import type { McpServer } from "@modelcontextprotocol/server";
import {
  analyzeHarmony,
  detectKey,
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

/** Key, chord timeline, range, and size of a beat-timed stream. */
export function summarizeStream(stream: Stream, maxSpans = 96) {
  if (!stream.length) return { notes: 0 };
  const pitches = stream.map((e) => e.pitch);
  const low = pitches.reduce((a, b) => (b.midi < a.midi ? b : a));
  const high = pitches.reduce((a, b) => (b.midi > a.midi ? b : a));
  const end = stream.reduce((m, e) => Math.max(m, e.start + e.duration), 0);
  const keys = detectKey(pitches).slice(0, 3);
  const harmony = analyzeHarmony(stream);
  return {
    notes: stream.length,
    beats: round(end, 2),
    range: { low: low.toString(), high: high.toString() },
    key: harmony.key.toString(),
    keyCandidates: keys.map((k) => ({ key: toKey(k.key).toString(), score: round(k.score, 3) })),
    chords: harmony.timeline.slice(0, maxSpans).map((s) => ({
      start: round(s.start, 2),
      end: round(s.end, 2),
      chord: s.chord ? s.chord.toString() : null,
      roman: s.roman,
      function: s.function?.kind ?? null,
    })),
    chordsTruncated: harmony.timeline.length > maxSpans,
    cadences: harmony.cadences,
  };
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
      const f = file as unknown as Record<string, unknown>;
      return ok({
        format: file.format,
        ppq: file.ppq,
        tracks: file.tracks.map((t, i) => {
          const tr = t as unknown as {
            name?: string;
            notes: unknown[];
            programs?: { program: number; channel?: number }[];
          };
          return {
            track: i,
            name: tr.name ?? null,
            notes: tr.notes.length,
            instruments: (tr.programs ?? []).map((p) => GM_PROGRAM_NAMES[p.program] ?? p.program),
          };
        }),
        tempo: midiTempoMap(file).map((t) => ({ beat: round(t.beat, 2), bpm: round(t.bpm, 1) })),
        timeSignatures: f.timeSignatureMap ?? null,
        keySignatures: f.keySignatures ?? null,
        analysis: summarizeStream(stream),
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
        const d = doc as unknown as Record<string, unknown>;
        return ok({
          format: "musicxml",
          title: d.title ?? null,
          parts: doc.parts.map((p) => {
            const part = p as unknown as {
              name?: string;
              stream: Stream;
              harmony?: { chord: unknown; start?: number }[];
              lyrics?: { text: string }[];
            };
            return {
              name: part.name ?? null,
              harmony: (part.harmony ?? []).slice(0, 128).map((h) => String(h.chord)),
              lyrics:
                (part.lyrics ?? [])
                  .slice(0, 256)
                  .map((l) => l.text)
                  .join(" ") || null,
              analysis: summarizeStream(part.stream),
            };
          }),
        });
      }
      const tune = fromABC(text);
      const t = tune as unknown as Record<string, unknown>;
      return ok({
        format: "abc",
        title: (t.header as Record<string, unknown> | undefined)?.title ?? t.title ?? null,
        key: tune.key ? String(tune.key) : null,
        tempo: t.tempo ?? null,
        voices: Array.isArray(t.voices) ? t.voices.length : 1,
        harmony: (tune.harmony ?? []).slice(0, 128).map((h: { chord: unknown }) => String(h.chord)),
        lyrics:
          (tune.lyrics ?? [])
            .slice(0, 256)
            .map((l: { text: string }) => l.text)
            .join(" ") || null,
        analysis: summarizeStream(tune.stream as Stream),
      });
    }),
  );
}
