import type { McpServer } from "@modelcontextprotocol/server";
import {
  chordShapes,
  FRETTED_TUNINGS,
  formatChordShape,
  fretted,
  melody,
  renderTab,
  suggestCapo,
  tabFingering,
} from "musictheoryjs";
import { z } from "zod";
import { chordSymbolsInput, handle, keyInput, LIMITS, Lru, notesInput, ok, READ_ONLY } from "../lib.js";

const PRESETS = Object.keys(FRETTED_TUNINGS);

export const instrumentInput = z
  .string()
  .max(64)
  .optional()
  .describe(
    `An instrument preset (${PRESETS.join(", ")}) or the open strings low to high, like "D2 A2 D3 G3 B3 E4". Default "guitar".`,
  );

export function resolveInstrument(instrument?: string, capo?: number) {
  const spec = instrument?.trim() || "guitar";
  const base = PRESETS.includes(spec) ? spec : spec.split(/[\s,]+/);
  return fretted(base as never, capo ? { capo } : {});
}

export const durationsInput = z
  .union([z.string().max(16), z.array(z.string().max(16)).max(LIMITS.notes)])
  .optional()
  .describe(
    'Durations, cycling: "q" quarter, "8" eighth, "h" half, "4." dotted quarter, "8t" triplet eighth. Default "8".',
  );

type Shape = ReturnType<typeof chordShapes>[number];
const SHAPES = new Lru<Shape[]>(2000);
const CAPOS = new Lru<ReturnType<typeof suggestCapo>>(300);

/** chordShapes, cached per isolate by chord, instrument, capo, and limit. */
function cachedShapes(symbol: string, instrument: string | undefined, capo: number | undefined, limit: number) {
  const key = `${symbol}|${instrument ?? "guitar"}|${capo ?? 0}|${limit}`;
  return SHAPES.get(key, () => chordShapes(symbol, { instrument: resolveInstrument(instrument, capo), limit }));
}

export function registerFretboardTools(server: McpServer): void {
  server.registerTool(
    "chord_shapes",
    {
      title: "Chord shapes",
      description:
        'Playable chord shapes for guitar, bass, ukulele, mandolin, banjo, or any tuning, ranked with standard open and barre forms first. Each shape gives frets low string to high ("x32010", x = muted), fingers, barres, and the notes it sounds. Supports a capo.',
      inputSchema: z.object({
        chords: chordSymbolsInput.max(12),
        instrument: instrumentInput,
        capo: z.number().int().min(0).max(12).optional(),
        limit: z.number().int().min(1).max(10).optional().describe("Shapes per chord (default 3)"),
      }),
      annotations: READ_ONLY,
    },
    handle(({ chords, instrument, capo, limit = 3 }) => {
      const inst = resolveInstrument(instrument, capo);
      return ok({
        instrument: inst.name,
        capo: inst.capo,
        chords: chords.map((symbol) => ({
          chord: symbol,
          shapes: cachedShapes(symbol, instrument, capo, limit).map((s) => ({
            frets: formatChordShape(s),
            fingers: s.fingers.map((f) => (f === null ? "x" : String(f))).join(""),
            baseFret: s.baseFret,
            barres: s.barres.map((b) => ({ fret: b.fret, fromString: b.fromString, toString: b.toString })),
            notes: s.notes.map(String),
          })),
        })),
      });
    }),
  );

  server.registerTool(
    "suggest_capo",
    {
      title: "Suggest capo",
      description:
        "For a song's chords, rank capo positions by how easy the shapes become (Eb Ab Bb → capo 1 with D G A shapes), with the shape to play for each chord.",
      inputSchema: z.object({
        chords: chordSymbolsInput.max(16),
        instrument: instrumentInput,
        key: keyInput.optional(),
        limit: z.number().int().min(1).max(12).optional().describe("Default 3"),
      }),
      annotations: READ_ONLY,
    },
    handle(({ chords, instrument, key, limit = 3 }) => {
      const cacheKey = `${chords.join(",")}|${instrument ?? "guitar"}|${key ?? ""}`;
      const suggestions = CAPOS.get(cacheKey, () =>
        suggestCapo(chords, { instrument: resolveInstrument(instrument), ...(key ? { key } : {}) }),
      ).slice(0, limit);
      return ok({
        suggestions: suggestions.map((s) => ({
          capo: s.capo,
          playInShapesOf: s.shapeKey ?? null,
          chords: s.chords.map((c) => ({ chord: c.chord, shape: c.shape, frets: formatChordShape(c.voicing) })),
        })),
      });
    }),
  );

  server.registerTool(
    "tab",
    {
      title: "Tablature",
      description:
        "Write a melody or riff as tablature: picks a string and fret for every note with the least hand movement, and returns plain-text tab plus each note's position. Give durations to get timed tab with bar lines.",
      inputSchema: z.object({
        notes: notesInput.describe(
          "The melody, as note names or MIDI numbers; use null-free lists (rests: give a duration to the next note)",
        ),
        durations: durationsInput,
        instrument: instrumentInput,
        capo: z.number().int().min(0).max(12).optional(),
        timeSignature: z.string().max(8).optional().describe('Default "4/4"'),
      }),
      annotations: READ_ONLY,
    },
    handle(({ notes, durations, instrument, capo, timeSignature }) => {
      const inst = resolveInstrument(instrument, capo);
      const input = durations ? melody(notes, durations as never) : notes;
      const tab = tabFingering(input as never, { instrument: inst });
      return ok({
        instrument: inst.name,
        capo: inst.capo,
        tab: renderTab(tab, timeSignature ? { meter: timeSignature } : {}),
        positions: tab.events.map((e) => ({
          start: e.start,
          notes: e.notes.map((p) => ({ string: p.string, fret: p.fret, note: String(p.note) })),
        })),
      });
    }),
  );
}
