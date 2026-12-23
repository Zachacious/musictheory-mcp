/**
 * The MCP server factory, shared by both transports:
 *
 * - `stdio.ts` (the npm bin): local, with file and audio tools.
 * - `worker.ts` (Cloudflare): remote and stateless; a fresh server per request.
 *
 * Tools never touch the file system directly. File access comes in through
 * `ServerIO`, which only the local server provides.
 */
import { McpServer } from "@modelcontextprotocol/server";
import {
  CHORD_DEFINITIONS,
  COMMON_PROGRESSIONS,
  FRETTED_TUNINGS,
  VERSION as LIBRARY_VERSION,
  SCALE_DEFINITIONS,
  tuningNames,
} from "musictheoryjs";
import { z } from "zod";
import { GUIDE } from "./guide.js";
import { registerAdvancedTools } from "./tools/advanced.js";
import { registerAudioTools } from "./tools/audio.js";
import { registerChordTools } from "./tools/chords.js";
import { GROOVES, registerComposeTools } from "./tools/compose.js";
import { registerFileTools } from "./tools/files.js";
import { registerFretboardTools } from "./tools/fretboard.js";
import { registerHarmonyTools } from "./tools/harmony.js";
import { registerKeyTools } from "./tools/keys.js";
import { registerNoteTools } from "./tools/notes.js";
import { registerScaleTools } from "./tools/scales.js";
import { VERSION } from "./version.js";

export interface ServerIO {
  /** True for the local server: file paths are accepted, audio tools exist. */
  readonly local: boolean;
  /** Reads a local file. Local server only. */
  readonly readFile?: (path: string) => Promise<Uint8Array>;
  /** Writes a local file and returns the absolute path written. Local server only. */
  readonly writeFile?: (path: string, bytes: Uint8Array) => Promise<string>;
}

export const REMOTE: ServerIO = { local: false };

const INSTRUCTIONS = `Music theory tools backed by MusicTheoryJS ${LIBRARY_VERSION}. Use them instead of working theory out by hand: they spell notes correctly (Bdim7 contains Ab, not G#), name chords from notes, analyze harmony in a key, voice and voice-lead chords, find guitar shapes and tab, and write MIDI files and sheet music.
Notes are names like "C#4" or MIDI numbers (60 = C4). Keys are "C major" or "F# minor". Chord symbols take real-world forms: "F#m7b5", "C/E", "Bb13", "C7(b9,#11)".
Read musictheory://guide for which tool fits which question.`;

export function createServer(io: ServerIO = REMOTE): McpServer {
  const server = new McpServer(
    {
      name: "musictheoryjs-mcp",
      title: "MusicTheoryJS",
      version: VERSION,
      websiteUrl: "https://musictheoryjs.com/guides/mcp/",
    },
    { instructions: INSTRUCTIONS },
  );
  memoizeToolSchemas(server, io.local ? "local" : "remote");

  registerNoteTools(server);
  registerChordTools(server);
  registerScaleTools(server);
  registerKeyTools(server);
  registerHarmonyTools(server);
  registerFretboardTools(server);
  registerComposeTools(server, io);
  registerFileTools(server, io);
  registerAdvancedTools(server);
  if (io.local) registerAudioTools(server, io);

  registerResources(server);
  registerPrompts(server);
  return server;
}

/** JSON Schemas by `${variant}:${tool}`, shared by every server in this process or isolate. */
const SCHEMA_CACHE = new Map<string, unknown>();

/** The cached schema keys, for tests. */
export function cachedSchemaKeys(): string[] {
  return [...SCHEMA_CACHE.keys()];
}

type StandardJson = { input: (o?: unknown) => unknown; output: (o?: unknown) => unknown };
type WithStandard = { "~standard": { jsonSchema?: StandardJson } };

/**
 * The SDK converts every tool's Zod schema to JSON Schema on each
 * `tools/list`: about 10 ms for these tools, the whole of a Worker's Free-plan
 * CPU budget, and every client lists tools when it connects. A tool's schema
 * never changes, so its conversion is computed once and reused. Validation
 * still runs through Zod on every call.
 */
function memoizeToolSchemas(server: McpServer, variant: string): void {
  const register = server.registerTool.bind(server) as (...args: unknown[]) => unknown;
  (server as unknown as { registerTool: (...args: unknown[]) => unknown }).registerTool = (
    name: unknown,
    config: unknown,
    ...rest: unknown[]
  ) => {
    const schema = (config as { inputSchema?: WithStandard } | undefined)?.inputSchema;
    const std = schema?.["~standard"];
    if (schema && std?.jsonSchema) {
      const json = std.jsonSchema;
      const once =
        (io: "input" | "output") =>
        (options?: unknown): unknown => {
          const key = `${variant}:${String(name)}:${io}`;
          if (!SCHEMA_CACHE.has(key)) SCHEMA_CACHE.set(key, json[io](options));
          return SCHEMA_CACHE.get(key);
        };
      Object.defineProperty(schema, "~standard", {
        value: { ...std, jsonSchema: { input: once("input"), output: once("output") } },
        configurable: true,
      });
    }
    return register(name, config, ...rest);
  };
}

function json(uri: URL, value: unknown) {
  return { contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(value, null, 1) }] };
}

function registerResources(server: McpServer): void {
  server.registerResource(
    "guide",
    "musictheory://guide",
    {
      title: "How to use these tools",
      description: "Which tool answers which question, with input conventions.",
      mimeType: "text/markdown",
    },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: "text/markdown", text: GUIDE }] }),
  );
  server.registerResource(
    "chord-qualities",
    "musictheory://chords",
    {
      title: "Chord qualities",
      description: "Every chord quality the tools understand, with its symbol suffix and intervals.",
      mimeType: "application/json",
    },
    async (uri) =>
      json(
        uri,
        CHORD_DEFINITIONS.map((d) => ({
          name: d.name,
          suffix: d.suffix,
          aliases: d.aliases,
          intervals: d.intervals,
        })),
      ),
  );
  server.registerResource(
    "scales",
    "musictheory://scales",
    { title: "Scales", description: "Every scale name, with its intervals.", mimeType: "application/json" },
    async (uri) =>
      json(
        uri,
        SCALE_DEFINITIONS.map((d) => ({ name: d.name, intervals: d.intervals })),
      ),
  );
  server.registerResource(
    "tunings",
    "musictheory://tunings",
    { title: "Tunings", description: "Built-in tuning systems for the tuning tool.", mimeType: "application/json" },
    async (uri) => json(uri, tuningNames()),
  );
  server.registerResource(
    "progressions",
    "musictheory://progressions",
    {
      title: "Common progressions",
      description: "Named progressions for build_progression.",
      mimeType: "application/json",
    },
    async (uri) => json(uri, COMMON_PROGRESSIONS),
  );
  server.registerResource(
    "instruments",
    "musictheory://instruments",
    {
      title: "Fretted instruments",
      description: "Instrument presets and their open strings.",
      mimeType: "application/json",
    },
    async (uri) => json(uri, Object.fromEntries(Object.entries(FRETTED_TUNINGS).map(([name, t]) => [name, t.strings]))),
  );
  server.registerResource(
    "grooves",
    "musictheory://grooves",
    {
      title: "Drum grooves",
      description: "The drum grooves create_backing_track can play, one bar each.",
      mimeType: "application/json",
    },
    async (uri) => json(uri, GROOVES),
  );
}

function prompt(text: string) {
  return { messages: [{ role: "user" as const, content: { type: "text" as const, text } }] };
}

function registerPrompts(server: McpServer): void {
  server.registerPrompt(
    "analyze-song",
    {
      title: "Analyze a song's harmony",
      description:
        "Explain the harmony of a chord chart: key, Roman numerals, borrowed and secondary chords, cadences.",
      argsSchema: z.object({
        chords: z.string().describe('The chart, like "C | Am | F | G"'),
        key: z.string().optional(),
      }),
    },
    ({ chords, key }) =>
      prompt(
        `Analyze the harmony of this chord chart${key ? ` in ${key}` : ""}: ${chords}\nUse the analyze_progression tool, then explain each chord's role in plain language, point out anything borrowed, secondary, or surprising, and name the cadences. Finish with which scales fit for soloing over each section (use chord_info).`,
      ),
  );
  server.registerPrompt(
    "backing-track",
    {
      title: "Make a backing track",
      description: "Turn a chord chart into a MIDI backing track to practise with.",
      argsSchema: z.object({
        chords: z.string(),
        style: z.string().optional().describe("Groove, like rock, funk, bossa, swing, ballad"),
        bpm: z.string().optional(),
      }),
    },
    ({ chords, style, bpm }) =>
      prompt(
        `Make a backing track for: ${chords}${style ? `, ${style} feel` : ""}${bpm ? `, ${bpm} BPM` : ""}. Use create_backing_track, pick a fitting bass style and voicing, repeat the chart so it lasts at least a minute, and tell me what's in each track.`,
      ),
  );
  server.registerPrompt(
    "learn-chord",
    {
      title: "Learn a chord",
      description: "Spell a chord, show it on guitar, and explain where it's used.",
      argsSchema: z.object({ chord: z.string(), instrument: z.string().optional() }),
    },
    ({ chord, instrument }) =>
      prompt(
        `Teach me the chord ${chord}. Use chord_info for its notes and name, chord_shapes for ${instrument ?? "guitar"} shapes, and reharmonize for substitutes. Explain how it sounds and a progression where it shows up.`,
      ),
  );
}
