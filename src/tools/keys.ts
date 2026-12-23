import type { McpServer } from "@modelcontextprotocol/server";
import {
  circleOfFifths,
  closelyRelatedKeys,
  detectKey,
  detectProgressionKey,
  diatonicChords,
  enharmonicKey,
  type KeyEstimate,
  keyFromSignature,
  practicalKey,
  key as toKey,
} from "musictheoryjs";
import { z } from "zod";
import { chordSymbolsInput, handle, keyInput, notesInput, ok, READ_ONLY, round } from "../lib.js";

const strip = (n: unknown) => String(n).replace(/-?\d+$/, "");

function accidentalText(a: { letter: string; alteration: number }): string {
  return a.letter + (a.alteration > 0 ? "#".repeat(a.alteration) : "b".repeat(-a.alteration));
}

export function registerKeyTools(server: McpServer): void {
  server.registerTool(
    "key_info",
    {
      title: "Key info",
      description:
        "Everything about a key: signature and accidentals, scale, diatonic triads and seventh chords with Roman numerals and functions (T/SD/D), relative and parallel keys, closely related keys, and its practical or enharmonic spelling. Give a key name, or a signature as a count of sharps (positive) or flats (negative) to get the major and minor keys that use it. With neither, returns the circle of fifths.",
      inputSchema: z.object({
        key: keyInput.optional(),
        signature: z
          .number()
          .int()
          .min(-7)
          .max(7)
          .optional()
          .describe("Sharps (positive) or flats (negative), like -3 for three flats"),
        harmonicMinor: z.boolean().optional().describe("For minor keys, harmonize the harmonic minor (raised 7th)"),
      }),
      annotations: READ_ONLY,
    },
    handle(({ key: name, signature, harmonicMinor }) => {
      if (name === undefined && signature === undefined) {
        return ok({
          circleOfFifths: circleOfFifths().map((p) => ({
            fifths: p.count,
            major: p.major.toString(),
            minor: p.minor.toString(),
          })),
        });
      }
      if (name === undefined) {
        const pair = keyFromSignature(signature ?? 0);
        return ok({ signature: pair.count, major: pair.major.toString(), minor: pair.minor.toString() });
      }
      const k = toKey(name);
      const variant = harmonicMinor && k.mode === "minor" ? { variant: "harmonic" as const } : {};
      const triads = diatonicChords(k, { ...variant });
      const sevenths = diatonicChords(k, { seventh: true, ...variant });
      const romans = triads.map((c) => k.romanNumeral(c));
      const practical = practicalKey(k);
      return ok({
        key: k.toString(),
        tonic: strip(k.tonic),
        mode: k.mode,
        signature: {
          count: k.signature.count,
          accidentals: k.signature.accidentals.map(accidentalText),
        },
        scale: k.scale.noteNames().map(strip),
        chords: triads.map((c, i) => ({
          degree: i + 1,
          roman: romans[i],
          triad: c.toString(),
          seventh: sevenths[i]?.toString(),
          function: k.harmonicFunction(i + 1),
        })),
        relative: k.relative().toString(),
        parallel: k.parallel().toString(),
        closelyRelated: closelyRelatedKeys(k).map(String),
        practicalSpelling: practical.toString() === k.toString() ? null : practical.toString(),
        enharmonic: safe(() => enharmonicKey(k)?.toString() ?? null),
      });
    }),
  );

  server.registerTool(
    "detect_key",
    {
      title: "Detect key",
      description:
        "Estimate the key of a melody, a set of notes, or a chord progression, ranked with scores. Chords are read by what they do in each key (so C D7 G C is C major, not G); notes use Krumhansl–Schmuckler profiles. Pass notes, chord symbols in order, or both; with both, the chords decide.",
      inputSchema: z.object({
        notes: notesInput.optional(),
        chords: chordSymbolsInput.optional(),
        limit: z.number().int().min(1).max(24).optional().describe("Default 5"),
      }),
      annotations: READ_ONLY,
    },
    handle(({ notes = [], chords = [], limit = 5 }) => {
      if (!notes.length && !chords.length) throw new TypeError('give "notes" or "chords"');
      const list = (ranked: readonly KeyEstimate[]) =>
        ranked.slice(0, limit).map((r) => ({ key: r.key.toString(), score: round(r.score, 3) }));
      const fromNotes = notes.length ? list(detectKey(notes)) : null;
      const fromChords = chords.length ? list(detectProgressionKey(chords)) : null;
      const candidates = fromChords ?? fromNotes ?? [];
      return ok({
        best: candidates[0]?.key ?? null,
        method: fromChords ? "chord functions" : "pitch profile",
        candidates,
        ...(fromChords && fromNotes ? { fromNotes } : {}),
      });
    }),
  );
}

function safe<T>(fn: () => T): T | null {
  try {
    return fn();
  } catch {
    return null;
  }
}
