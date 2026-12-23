import type { McpServer } from "@modelcontextprotocol/server";
import {
  allScaleTags,
  detectScales,
  intervalName,
  mode,
  SCALE_DEFINITIONS,
  Scale,
  scaleChords,
  scalesContaining,
  scaleTags,
  scaleTypesByTag,
} from "musictheoryjs";
import { z } from "zod";
import { handle, notesInput, ok, READ_ONLY } from "../lib.js";

const strip = (n: unknown) => String(n).replace(/-?\d+$/, "");

export function registerScaleTools(server: McpServer): void {
  server.registerTool(
    "scale_info",
    {
      title: "Scale info",
      description:
        'Spell a scale and harmonize it: notes, intervals, tags, the triads or seventh chords built on each degree, and its modes. 92 scales including church modes, melodic and harmonic minor modes, pentatonics, blues, bebop, symmetric scales, and Chinese pentatonic and heptatonic modes. Examples: "D dorian", "F# melodic minor", "Bb blues", "C gong".',
      inputSchema: z.object({
        scale: z
          .string()
          .min(2)
          .max(48)
          .describe('Tonic and scale name in one string, like "D dorian" or "Eb harmonic minor"'),
        sevenths: z.boolean().optional().describe("Harmonize in seventh chords instead of triads"),
        modes: z.boolean().optional().describe("Include the scale's modes (default true)"),
      }),
      annotations: READ_ONLY,
    },
    handle(({ scale: input, sevenths = false, modes = true }) => {
      const scale = Scale.from(input.includes(" ") ? withOctave(input) : input);
      const chords = scaleChords(scale, { seventh: sevenths });
      const size = scale.intervals.length;
      return ok({
        scale: `${strip(scale.tonic)} ${scale.name}`,
        name: scale.name,
        tonic: strip(scale.tonic),
        notes: scale.noteNames().map(strip),
        intervals: scale.intervals.map((iv) => intervalName(iv)),
        tags: scaleTags(scale.name as never),
        chords: chords.map((c, i) => ({ degree: i + 1, chord: c.toString() })),
        ...(modes
          ? {
              modes: Array.from({ length: size }, (_, i) => {
                const m = mode(scale, i + 1);
                const named = detectScales(m.notes)[0];
                return {
                  degree: i + 1,
                  tonic: strip(m.tonic),
                  name: named?.name ?? m.name,
                  notes: m.noteNames().map(strip),
                };
              }),
            }
          : {}),
      });
    }),
  );

  server.registerTool(
    "find_scales",
    {
      title: "Find scales",
      description:
        'Find scales from notes or a tag. "contains": every scale that includes all the given notes (what can I play over these?), smallest first. "exact": scales with exactly these pitch classes. "tag": every scale type with a tag like "pentatonic", "minor", "symmetric", "chinese", "blues". With no arguments, lists all scale names and tags.',
      inputSchema: z.object({
        notes: notesInput.optional(),
        match: z.enum(["contains", "exact"]).optional().describe('Default "contains"'),
        tag: z.string().max(32).optional(),
        limit: z.number().int().min(1).max(100).optional().describe("Default 12"),
      }),
      annotations: READ_ONLY,
    },
    handle(({ notes, match = "contains", tag, limit = 12 }) => {
      if (notes?.length) {
        const found = (match === "exact" ? detectScales(notes) : scalesContaining(notes)).slice(0, limit);
        return ok({
          match,
          scales: found.map((s) => ({
            scale: `${strip(s.tonic)} ${s.name}`,
            notes: Scale.from(s.tonic, s.name).noteNames().map(strip),
          })),
        });
      }
      if (tag) {
        return ok({ tag, scales: scaleTypesByTag(tag).slice(0, Math.max(limit, 100)) });
      }
      return ok({
        scales: SCALE_DEFINITIONS.map((d) => d.name),
        tags: allScaleTags(),
      });
    }),
  );
}

/** "D dorian" → "D4 dorian", so scales print in a predictable register. */
function withOctave(input: string): string {
  const [tonic, ...rest] = input.trim().split(/\s+/);
  if (!tonic) return input;
  return /\d$/.test(tonic) ? input : `${tonic}4 ${rest.join(" ")}`;
}
