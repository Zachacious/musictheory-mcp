import type { CallToolResult, McpServer } from "@modelcontextprotocol/server";
import {
  bassline,
  compChords,
  drumPattern,
  humanize,
  loopStream,
  melody,
  mergeMidi,
  mergeStreams,
  parseTimeSignature,
  romanToChord,
  sequenceSeconds,
  sequenceToMidi,
  swing,
  tabPart,
  toABC,
  key as toKey,
  toMusicXML,
  writeMidi,
} from "musictheoryjs";
import { z } from "zod";
import { chartTokens, handle, keyInput, LIMITS, ok, round, toBase64 } from "../lib.js";
import type { ServerIO } from "../server.js";
import { durationsInput, instrumentInput, resolveInstrument } from "./fretboard.js";

/** One bar of each groove, as drum-machine lines (x = hit, X = accent). */
export const GROOVES: Record<string, { meter: string; step: string; lines: Record<string, string> }> = {
  rock: { meter: "4/4", step: "8", lines: { kick: "x...x...", snare: "..X...X.", hihat: "xxxxxxxx" } },
  pop: { meter: "4/4", step: "8", lines: { kick: "x..x..x.", snare: "..X...X.", hihat: "xxxxxxxx" } },
  funk: {
    meter: "4/4",
    step: "16",
    lines: { kick: "x..x..x...x.....", snare: "....X..x.x..X...", hihat: "xxxxxxxxxxxxxxxx" },
  },
  ballad: {
    meter: "4/4",
    step: "16",
    lines: { kick: "x.......x.......", "side-stick": "....x.......x...", hihat: "x.x.x.x.x.x.x.x." },
  },
  bossa: {
    meter: "4/4",
    step: "16",
    lines: { kick: "x..xx..xx..xx..x", "side-stick": "x..x..x...x..x..", hihat: "xxxxxxxxxxxxxxxx" },
  },
  swing: { meter: "4/4", step: "8", lines: { ride: "x.xxx.xx", "pedal-hihat": "..x...x.", kick: "x......." } },
  shuffle: { meter: "4/4", step: "8", lines: { kick: "x...x...", snare: "..X...X.", hihat: "x.xxx.xx" } },
  waltz: { meter: "3/4", step: "8", lines: { kick: "x.....", snare: "..x.x.", hihat: "xxxxxx" } },
  none: { meter: "", step: "8", lines: {} },
};

const PART = z.object({
  program: z.union([z.string().max(48), z.number().int().min(0).max(127)]).optional(),
});

export function registerComposeTools(server: McpServer, io: ServerIO): void {
  server.registerTool(
    "create_backing_track",
    {
      title: "Create backing track",
      description: `Build a playable backing track and return it as a Standard MIDI File: chords comped with voice-led voicings, a bass line (roots, root-fifth, or walking), a drum groove (${Object.keys(GROOVES).join(", ")}), and an optional melody, at any tempo, with swing. Chords can be symbols ("Dm7 | G7 | Cmaj7"), Roman numerals in a key ("ii7 V7 Imaj7"), or "N.C.". Opens in any DAW or notation app.${io.local ? " Pass outputPath to save the .mid file." : ""}`,
      inputSchema: z.object({
        chords: z
          .string()
          .min(1)
          .max(4000)
          .describe('Chord chart or Roman numerals, one chord per bar by default: "Dm7 | G7 | Cmaj7 | Cmaj7"'),
        key: keyInput.optional().describe("Needed when the chords are Roman numerals"),
        bpm: z.number().min(30).max(300).optional().describe("Default 100"),
        timeSignature: z.string().max(8).optional().describe('Default "4/4" ("3/4" for the waltz groove)'),
        beatsPerChord: z.number().min(0.5).max(16).optional().describe("Default: one bar"),
        repeat: z.number().int().min(1).max(16).optional().describe("Times to play the chart (default 1)"),
        groove: z
          .enum(Object.keys(GROOVES) as [string, ...string[]])
          .optional()
          .describe('Default "pop"'),
        bass: z
          .enum(["roots", "root-fifth", "walking", "none"])
          .optional()
          .describe('Default "root-fifth" ("walking" with swing)'),
        voicing: z.enum(["led", "close", "drop2", "drop3", "spread"]).optional().describe('Default "led"'),
        swing: z.boolean().optional().describe("Swing the eighths (default: on for the swing and shuffle grooves)"),
        humanize: z.boolean().optional().describe("Small, repeatable timing and velocity variation (default true)"),
        melody: z
          .object({
            notes: z.array(z.union([z.string().max(8), z.number().int(), z.null()])).max(LIMITS.notes),
            durations: durationsInput,
          })
          .optional()
          .describe("An optional melody line; null is a rest"),
        instruments: z
          .object({ chords: PART.optional(), bass: PART.optional(), melody: PART.optional() })
          .optional()
          .describe('General MIDI programs by name or number, like { chords: { program: "electric piano 1" } }'),
        ...(io.local ? { outputPath: z.string().max(1024).optional().describe("Write the .mid file here") } : {}),
      }),
      annotations: { readOnlyHint: !io.local, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    handle(async (args: Record<string, unknown>) => {
      const a = args as unknown as BackingArgs;
      const groove = GROOVES[a.groove ?? "pop"] ?? { meter: "4/4", step: "8", lines: {} };
      const meter = a.timeSignature ?? (groove.meter || "4/4");
      const ts = parseTimeSignature(meter);
      const barBeats = (ts.numerator * 4) / ts.denominator;
      const beatsPerChord = a.beatsPerChord ?? barBeats;
      const tokens = chartTokens(a.chords);
      if (tokens.length > LIMITS.bars) throw new RangeError(`at most ${LIMITS.bars} chords`);
      const roman = tokens.some((t) => /^[b#]?(?:[ivIV]+|[vV]|vii|VII)/.test(t) && !/^[A-G]/.test(t));
      const chartKey = roman ? (a.key ? toKey(a.key) : undefined) : undefined;
      if (roman && !chartKey) throw new TypeError("Roman numerals need a key");
      const chords = tokens.map((t) => (t === "N.C." ? null : chartKey ? romanToChord(t, chartKey) : t));
      const repeat = a.repeat ?? 1;
      const slots = Array.from({ length: repeat }, () => chords).flat();
      const totalBeats = slots.length * beatsPerChord;
      const swung = a.swing ?? (a.groove === "swing" || a.groove === "shuffle");
      const bassStyle = a.bass ?? (swung ? "walking" : "root-fifth");

      let comp = compChords(slots, { beatsPerChord, timeSignature: meter, voicing: a.voicing ?? "led" });
      let bass = bassStyle === "none" ? [] : bassline(slots, { style: bassStyle, beatsPerChord, timeSignature: meter });
      const bars = Math.ceil(totalBeats / barBeats);
      let drums =
        a.groove === "none" || !Object.keys(groove.lines).length
          ? []
          : loopStream(drumPattern(groove.lines, { step: groove.step }), bars, { length: barBeats });
      let lead = a.melody ? melody(a.melody.notes, (a.melody.durations ?? "q") as never) : [];
      if (swung) {
        comp = swing(comp);
        bass = swing(bass);
        drums = swing(drums);
        lead = swing(lead);
      }
      if (a.humanize ?? true) {
        comp = humanize(comp, { seed: 7 } as never);
        bass = humanize(bass, { seed: 8 } as never);
        lead = humanize(lead, { seed: 9 } as never);
      }
      const bpm = a.bpm ?? 100;
      const parts = [
        sequenceToMidi(comp, {
          bpm,
          timeSignature: meter,
          name: "Chords",
          channel: 0,
          program: a.instruments?.chords?.program ?? "acoustic grand piano",
        }),
        ...(bass.length
          ? [
              sequenceToMidi(bass, {
                bpm,
                timeSignature: meter,
                name: "Bass",
                channel: 1,
                program: a.instruments?.bass?.program ?? "acoustic bass",
              }),
            ]
          : []),
        ...(drums.length ? [sequenceToMidi(drums, { bpm, timeSignature: meter, name: "Drums", channel: 9 })] : []),
        ...(lead.length
          ? [
              sequenceToMidi(lead, {
                bpm,
                timeSignature: meter,
                name: "Melody",
                channel: 2,
                program: a.instruments?.melody?.program ?? "flute",
              }),
            ]
          : []),
      ];
      const bytes = writeMidi(mergeMidi(...parts));
      const all = mergeStreams(comp, bass, drums, lead);
      const seconds = sequenceSeconds(all, bpm).reduce((end, e) => Math.max(end, e.start + e.duration), 0);
      const saved = a.outputPath && io.writeFile ? await io.writeFile(a.outputPath, bytes) : undefined;
      return withFile(
        {
          format: "audio/midi",
          bytes: bytes.length,
          bpm,
          timeSignature: meter,
          bars,
          seconds: round(seconds, 1),
          tracks: parts.map((p) => p.tracks[0]?.name ?? null),
          chords: slots.map((c) => (c === null ? "N.C." : String(c))),
          groove: a.groove ?? "pop",
          bass: bassStyle,
          swing: swung,
          ...(saved ? { savedTo: saved } : {}),
        },
        bytes,
        "audio/midi",
        "backing-track.mid",
      );
    }),
  );

  server.registerTool(
    "write_notation",
    {
      title: "Write notation",
      description: `Write sheet music as MusicXML (opens in MuseScore, Finale, Sibelius, Dorico) or ABC: a melody with durations, chord symbols above the staff, lyrics, rehearsal marks, title, key, meter, and tempo, with an optional guitar or bass tab staff.${io.local ? " Pass outputPath to save the file." : ""}`,
      inputSchema: z.object({
        format: z.enum(["musicxml", "abc"]).optional().describe('Default "musicxml"'),
        title: z.string().max(200).optional(),
        key: keyInput.optional(),
        timeSignature: z.string().max(8).optional(),
        tempo: z.number().min(20).max(400).optional(),
        events: z
          .array(
            z.object({
              notes: z
                .array(z.union([z.string().max(8), z.number().int()]))
                .max(12)
                .optional()
                .describe("Notes sounding together; omit or [] for a rest"),
              duration: z.string().max(16).optional().describe('"q", "8", "h", "4.", "8t"...; default "q"'),
              symbol: z.string().max(32).optional().describe("Chord symbol above the staff"),
              lyric: z.string().max(64).optional(),
              mark: z.string().max(32).optional().describe('Rehearsal mark, like "A" or "Chorus"'),
            }),
          )
          .min(1)
          .max(LIMITS.notes),
        tab: instrumentInput.describe('Add a tablature staff for this instrument (MusicXML only), like "guitar"'),
        ...(io.local ? { outputPath: z.string().max(1024).optional() } : {}),
      }),
      annotations: { readOnlyHint: !io.local, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    handle(async (args: Record<string, unknown>) => {
      const a = args as unknown as NotationArgs;
      const format = a.format ?? "musicxml";
      const events = a.events.map((e) => ({
        notes: e.notes ?? [],
        duration: e.duration ?? "q",
        ...(e.symbol ? { symbol: e.symbol } : {}),
        ...(e.lyric ? { lyric: e.lyric } : {}),
        ...(e.mark ? { mark: e.mark } : {}),
      }));
      const front = {
        ...(a.title ? { title: a.title } : {}),
        ...(a.key ? { key: a.key } : {}),
        ...(a.timeSignature ? { timeSignature: a.timeSignature } : {}),
        ...(a.tempo ? { tempo: a.tempo } : {}),
      };
      let text: string;
      if (a.tab && format === "musicxml") {
        const riff = melody(
          events.map((e) => (e.notes[0] ?? null) as never),
          events.map((e) => e.duration) as never,
        );
        const tab = tabPart(riff, { instrument: resolveInstrument(a.tab) } as never);
        text = toMusicXML({ ...front, parts: [{ name: "Melody", events }, tab] } as never);
      } else {
        text = format === "abc" ? toABC({ ...front, events } as never) : toMusicXML({ ...front, events } as never);
      }
      const mime = format === "abc" ? "text/vnd.abc" : "application/vnd.recordare.musicxml+xml";
      const name = format === "abc" ? "score.abc" : "score.musicxml";
      const saved =
        a.outputPath && io.writeFile ? await io.writeFile(a.outputPath, new TextEncoder().encode(text)) : undefined;
      const result = ok({ format, characters: text.length, ...(saved ? { savedTo: saved } : {}) });
      result.content.push({
        type: "resource",
        resource: { uri: `musictheory://output/${name}`, mimeType: mime, text },
      });
      return result;
    }),
  );
}

interface BackingArgs {
  chords: string;
  key?: string;
  bpm?: number;
  timeSignature?: string;
  beatsPerChord?: number;
  repeat?: number;
  groove?: string;
  bass?: "roots" | "root-fifth" | "walking" | "none";
  voicing?: "led" | "close" | "drop2" | "drop3" | "spread";
  swing?: boolean;
  humanize?: boolean;
  melody?: { notes: (string | number | null)[]; durations?: string | string[] };
  instruments?: Record<"chords" | "bass" | "melody", { program?: string | number } | undefined>;
  outputPath?: string;
}

interface NotationArgs {
  format?: "musicxml" | "abc";
  title?: string;
  key?: string;
  timeSignature?: string;
  tempo?: number;
  events: { notes?: (string | number)[]; duration?: string; symbol?: string; lyric?: string; mark?: string }[];
  tab?: string;
  outputPath?: string;
}

/** A summary plus the file itself, as an embedded base64 resource. */
export function withFile(
  data: Record<string, unknown>,
  bytes: Uint8Array,
  mimeType: string,
  name: string,
): CallToolResult {
  const result = ok(data);
  result.content.push({
    type: "resource",
    resource: { uri: `musictheory://output/${name}`, mimeType, blob: toBase64(bytes) },
  });
  return result;
}
