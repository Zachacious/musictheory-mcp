/**
 * Audio tools. Registered only by the local (stdio) server: audio analysis
 * takes seconds of CPU, far past a free Worker's per-request budget, and the
 * files live on the user's machine anyway.
 */
import type { McpServer } from "@modelcontextprotocol/server";
import {
  analyzeStructure,
  compChords,
  detectAudioChords,
  detectAudioKey,
  estimateTuning,
  extractMelody,
  melody,
  mergeStreams,
  parseWav,
  renderStream,
  resample,
  sequenceSeconds,
  key as toKey,
  toMono,
  trackBeats,
  writeWav,
} from "musictheoryjs";
import { z } from "zod";
import { chartTokens, handle, LIMITS, ok, round } from "../lib.js";
import type { ServerIO } from "../server.js";

const ANALYSES = ["tempo", "key", "chords", "tuning", "structure", "melody"] as const;
const RATE = 22050;

export function registerAudioTools(server: McpServer, io: ServerIO): void {
  if (!io.readFile) return;
  const read = io.readFile;

  server.registerTool(
    "analyze_audio",
    {
      title: "Analyze audio",
      description:
        "Analyze a WAV recording on this machine: tempo and beat times, key and key changes, a beat-aligned chord timeline, tuning reference (A=440? 432?), song sections (A/B/…), and the main melody as notes. Runs locally; nothing is uploaded. Convert MP3s to WAV first (for example with ffmpeg).",
      inputSchema: z.object({
        path: z.string().max(1024).describe("Path to a .wav file"),
        analyses: z
          .array(z.enum(ANALYSES))
          .optional()
          .describe(`Which analyses to run (default: tempo, key, chords, tuning)`),
        startSeconds: z.number().min(0).optional(),
        maxSeconds: z.number().min(1).max(900).optional().describe("Analyze at most this much audio (default 240)"),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    handle(async ({ path, analyses, startSeconds = 0, maxSeconds = 240 }) => {
      const wav = parseWav(await read(path));
      const w = wav as unknown as { sampleRate: number; channels: Float32Array[] };
      const mono = toMono(w.channels);
      const from = Math.floor(startSeconds * w.sampleRate);
      const to = Math.min(mono.length, from + Math.floor(maxSeconds * w.sampleRate));
      const samples = resample(mono.subarray(from, to), w.sampleRate, RATE);
      const want = new Set(analyses ?? ["tempo", "key", "chords", "tuning"]);
      const out: Record<string, unknown> = {
        file: path,
        sampleRate: w.sampleRate,
        seconds: round(mono.length / w.sampleRate, 2),
        analyzedSeconds: round(samples.length / RATE, 2),
      };
      if (want.has("tempo")) {
        const beats = trackBeats(samples, RATE) as unknown as { bpm: number; beats: number[] };
        out.tempo = {
          bpm: round(beats.bpm, 1),
          beats: beats.beats.slice(0, 512).map((b) => round(b + startSeconds, 3)),
        };
      }
      if (want.has("key")) {
        out.key = detectAudioKey(samples, RATE)
          .slice(0, 3)
          .map((k) => ({ key: toKey(k.key).toString(), score: round(k.score, 3) }));
      }
      if (want.has("chords")) {
        out.chords = detectAudioChords(samples, RATE)
          .slice(0, 400)
          .map((s) => {
            const seg = s as unknown as { start: number; end: number; chord: unknown; symbol?: string };
            return {
              start: round(seg.start + startSeconds, 2),
              end: round(seg.end + startSeconds, 2),
              chord: seg.symbol ?? (seg.chord ? String(seg.chord) : "N.C."),
            };
          });
      }
      if (want.has("tuning")) {
        const t = estimateTuning(samples, RATE) as unknown as { reference: number; cents: number };
        out.tuning = { a4: round(t.reference, 2), centsFrom440: round(t.cents, 1) };
      }
      if (want.has("structure")) {
        out.structure = analyzeStructure(samples, RATE);
      }
      if (want.has("melody")) {
        out.melody = extractMelody(samples, RATE)
          .slice(0, LIMITS.notes)
          .map((e) => ({
            note: e.pitch.toString(),
            start: round(e.start + startSeconds, 3),
            duration: round(e.duration, 3),
          }));
      }
      return ok(out);
    }),
  );

  if (!io.writeFile) return;
  const write = io.writeFile;

  server.registerTool(
    "render_audio",
    {
      title: "Render audio",
      description:
        "Render a melody and/or a chord chart to a WAV file with a simple built-in synth, so you can hear an idea. Writes the file locally and returns its path.",
      inputSchema: z.object({
        outputPath: z.string().max(1024).describe("Where to write the .wav file"),
        chords: z.string().max(4000).optional().describe('A chord chart, one chord per bar: "C | Am | F | G"'),
        melody: z
          .array(z.union([z.string().max(8), z.number().int(), z.null()]))
          .max(LIMITS.notes)
          .optional(),
        durations: z.union([z.string().max(16), z.array(z.string().max(16))]).optional(),
        bpm: z.number().min(30).max(300).optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    handle(async ({ outputPath, chords, melody: line, durations, bpm = 100 }) => {
      const parts = [
        ...(chords
          ? [
              compChords(
                chartTokens(chords).map((t) => (t === "N.C." ? null : t)),
                { beatsPerChord: 4 },
              ),
            ]
          : []),
        ...(line ? [melody(line, (durations ?? "q") as never)] : []),
      ];
      if (!parts.length) throw new TypeError('give "chords" or "melody"');
      const seconds = sequenceSeconds(mergeStreams(...parts), bpm);
      const samples = renderStream(seconds, { sampleRate: 44100 } as never);
      const bytes = writeWav(samples, 44100);
      const saved = await write(outputPath, bytes);
      return ok({ savedTo: saved, seconds: round(samples.length / 44100, 2), bytes: bytes.length });
    }),
  );
}
