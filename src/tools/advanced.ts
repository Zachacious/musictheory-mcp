import type { McpServer } from "@modelcontextprotocol/server";
import {
  beatGrouping,
  centsTuning,
  checkCounterpoint,
  detectSonority,
  equalTemperament,
  euclideanRhythm,
  frequencyOfDegree,
  frequencyOfNote,
  getTuning,
  melody,
  Note,
  pcsetComplement,
  pcsetIntervalVector,
  pcsetMask,
  pcsetNormalForm,
  pcsetPrimeForm,
  ratioTuning,
  rotateRhythm,
  rowMatrix,
  tuningNames,
} from "musictheoryjs";
import { z } from "zod";
import { handle, LIMITS, noteInput, notesInput, ok, READ_ONLY, round } from "../lib.js";
import { durationsInput } from "./fretboard.js";

export function registerAdvancedTools(server: McpServer): void {
  server.registerTool(
    "tuning",
    {
      title: "Tunings and microtonal pitch",
      description:
        'Frequencies and cents in any tuning: 12-TET, Just, Pythagorean, meantone, any n-EDO ("31-EDO"), maqamat (rast, bayati...), ragas, slendro, pelog, or your own cents or ratio list. Give notes (12-note tunings) or tuning degrees, and an optional reference pitch. With no tuning, lists the built-in tunings.',
      inputSchema: z.object({
        tuning: z.string().max(32).optional().describe('A built-in name, or "N-EDO" for any equal division'),
        cents: z
          .array(z.number().min(0).max(2400))
          .max(128)
          .optional()
          .describe("A custom tuning as cents per degree, starting at 0"),
        ratios: z
          .array(z.string().max(16))
          .max(128)
          .optional()
          .describe('A custom tuning as ratios, like ["1/1", "9/8", "5/4"]'),
        notes: notesInput.optional(),
        degrees: z.array(z.number().int().min(-512).max(512)).max(LIMITS.notes).optional(),
        a4: z
          .number()
          .positive()
          .max(2000)
          .optional()
          .describe("Hz for A4 when giving notes, or for degree 0 when giving degrees (default 440 / 261.63)"),
      }),
      annotations: READ_ONLY,
    },
    handle(({ tuning, cents, ratios, notes = [], degrees = [], a4 }) => {
      if (!tuning && !cents && !ratios) return ok({ tunings: tuningNames() });
      const edo = tuning ? /^(\d+)-?edo$/i.exec(tuning.trim()) : null;
      const t = cents
        ? centsTuning(cents, { name: "custom" })
        : ratios
          ? ratioTuning(ratios as never, { name: "custom" } as never)
          : edo
            ? equalTemperament(Number(edo[1]))
            : getTuning(tuning ?? "12-TET");
      const size = t.size;
      return ok({
        tuning: t.name,
        size,
        periodCents: round(1200 * Math.log2(Number(t.period) || 2), 3),
        degreeCents: Array.from({ length: Math.min(size, 128) }, (_, i) => round(t.centsForDegree(i), 3)),
        notes: notes.map((n) => ({
          note: Note.from(n).toString(),
          frequency: round(frequencyOfNote(Note.from(n), t, a4 ? { frequency: a4 } : undefined), 3),
        })),
        degrees: degrees.map((d) => ({
          degree: d,
          cents: round(t.centsForDegree(((d % size) + size) % size), 3),
          frequency: round(frequencyOfDegree(t, d, a4 ? { frequency: a4 } : undefined), 3),
        })),
      });
    }),
  );

  server.registerTool(
    "set_theory",
    {
      title: "Set theory and twelve-tone",
      description:
        "Pitch-class set analysis of any collection: Forte name, prime form, normal form, interval vector, complement, and established names (Viennese trichord, mystic, Petrushka, Tristan...). With a twelve-tone row (all 12 pitch classes in order), also the 12×12 row matrix of P, I, R, and RI forms.",
      inputSchema: z.object({
        notes: z
          .array(z.union([noteInput, z.number().int().min(0).max(11)]))
          .min(1)
          .max(24)
          .describe("Notes or pitch-class integers 0–11 (C = 0)"),
        row: z.boolean().optional().describe("Treat the 12 notes as a tone row and return the matrix"),
      }),
      annotations: READ_ONLY,
    },
    handle(({ notes, row }) => {
      const pcs = notes.map((n) => (typeof n === "number" && n < 12 ? n : Note.from(n).pitchClass));
      const mask = pcsetMask(pcs);
      const sonority = detectSonority(notes.map((n) => (typeof n === "number" && n < 12 ? 60 + n : n)));
      const unique = new Set(pcs);
      return ok({
        pitchClasses: [...unique].sort((a, b) => a - b),
        forte: sonority.forte,
        primeForm: pcsetPrimeForm(mask),
        normalForm: pcsetNormalForm(mask),
        intervalVector: pcsetIntervalVector(mask),
        complement: pcsetComplement(mask),
        names: sonority.names,
        ...(row && unique.size === 12 && pcs.length === 12 ? { matrix: rowMatrix(pcs) } : {}),
      });
    }),
  );

  server.registerTool(
    "check_counterpoint",
    {
      title: "Check counterpoint",
      description:
        "Check two voices against the classical rules: parallel and antiparallel fifths and octaves, direct (hidden) fifths and octaves, voice crossing, and voice overlap, each pinned to the beat and notes.",
      inputSchema: z.object({
        upper: notesInput,
        lower: notesInput,
        upperDurations: durationsInput,
        lowerDurations: durationsInput,
      }),
      annotations: READ_ONLY,
    },
    handle(({ upper, lower, upperDurations, lowerDurations }) => {
      const issues = checkCounterpoint(
        melody(upper, (upperDurations ?? "h") as never),
        melody(lower, (lowerDurations ?? "h") as never),
      );
      return ok({
        clean: issues.length === 0,
        issues: issues.map((i) => ({ type: i.type, beat: i.time, upper: String(i.upper), lower: String(i.lower) })),
      });
    }),
  );

  server.registerTool(
    "rhythm",
    {
      title: "Rhythm patterns",
      description:
        'Euclidean rhythms (the tresillo is 3 hits in 8 steps; 5 in 16 is a bossa clave), rotations, and how a meter groups its beats ("7/8" → 3+2+2, "6/8" → 3+3). Patterns come back as "x..x..x." strings and onset steps.',
      inputSchema: z.object({
        steps: z.number().int().min(1).max(64).optional(),
        hits: z.number().int().min(0).max(64).optional(),
        rotate: z.number().int().min(-64).max(64).optional(),
        meter: z.string().max(8).optional().describe('A time signature to group, like "7/8"'),
      }),
      annotations: READ_ONLY,
    },
    handle(({ steps, hits, rotate, meter }) => {
      const out: Record<string, unknown> = {};
      if (steps !== undefined && hits !== undefined) {
        let pattern = euclideanRhythm(steps, Math.min(hits, steps));
        if (rotate) pattern = rotateRhythm(pattern, rotate);
        out.pattern = pattern.map((p) => (p ? "x" : ".")).join("");
        out.onsets = pattern.flatMap((p, i) => (p ? [i] : []));
      }
      if (meter) out.grouping = beatGrouping(meter);
      if (!Object.keys(out).length) throw new TypeError('give "steps" and "hits", or a "meter"');
      return ok(out);
    }),
  );
}
