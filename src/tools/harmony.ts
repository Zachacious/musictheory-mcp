import type { McpServer } from "@modelcontextprotocol/server";
import {
  Chord,
  COMMON_PROGRESSIONS,
  chordFunction,
  detectCadences,
  detectProgressionKey,
  formatNashville,
  parseNashville,
  parseProgression,
  romanToChord,
  suggestNextChords,
  key as toKey,
  voiceProgression,
} from "musictheoryjs";
import { z } from "zod";
import { chartTokens, handle, keyInput, LIMITS, ok, READ_ONLY, round } from "../lib.js";

const chartInput = z
  .union([z.string().min(1).max(4000), z.array(z.string().max(32)).min(1).max(LIMITS.chords)])
  .describe('A chord chart like "Dm7 | G7 | Cmaj7" or a list of symbols; "N.C." for no chord');

/**
 * Keys for a chart, best first, read from what the chords do in each key
 * (MusicTheoryJS `detectProgressionKey`). Pooling chord tones instead
 * misleads: secondary dominants add accidentals, and I–vi–ii–V reads as its
 * dominant key.
 */
export function chartKeys(tokens: readonly string[], limit = 3) {
  if (!tokens.some((t) => !NO_CHORD.test(t))) throw new RangeError("the chart has no chords");
  return detectProgressionKey(tokens)
    .slice(0, limit)
    .map((e) => ({ key: toKey(e.key), score: round(e.score, 3) }));
}

const NO_CHORD = /^n\.?c\.?$/i;

export function registerHarmonyTools(server: McpServer): void {
  server.registerTool(
    "analyze_progression",
    {
      title: "Analyze progression",
      description:
        "Analyze a chord chart in a key (detected when not given): Roman numeral, function (T/SD/D), and an explanation of each chord (diatonic, secondary dominant, borrowed from which mode, tritone sub, Neapolitan, augmented sixth...), cadences, and Nashville numbers. Use it to explain a song's harmony.",
      inputSchema: z.object({
        chords: chartInput,
        key: keyInput.optional(),
      }),
      annotations: READ_ONLY,
    },
    handle(({ chords, key }) => {
      const tokens = chartTokens(chords);
      const candidates = key ? [] : chartKeys(tokens);
      const k = key ? toKey(key) : (candidates[0]?.key ?? toKey("C major"));
      const steps = parseProgression(k, tokens);
      const sounding = tokens.filter((t) => !NO_CHORD.test(t));
      const analyzed = steps.map((step, i) => {
        if (!step.chord) return { chord: step.input, roman: null, function: null, explanation: "no chord" };
        const next = tokens.slice(i + 1).find((t) => !NO_CHORD.test(t));
        const fn = chordFunction(step.chord, k, next ? { next } : {});
        return {
          chord: step.input,
          roman: step.roman?.symbol ?? fn.roman,
          function: step.function || null,
          kind: fn.kind,
          explanation: fn.explanation,
        };
      });
      const cadences = detectCadences(
        sounding.map((s) => Chord.from(s)),
        k,
      ).map((c) => ({ type: c.type, at: c.index, chords: [sounding[c.index], sounding[c.index + 1]] }));
      return ok({
        key: k.toString(),
        keyGiven: Boolean(key),
        ...(key ? {} : { keyCandidates: candidates.map((c) => ({ key: c.key.toString(), score: c.score })) }),
        chords: analyzed,
        cadences,
        nashville: safe(() => formatNashville(sounding, k)),
      });
    }),
  );

  server.registerTool(
    "build_progression",
    {
      title: "Build progression",
      description: `Turn Roman numerals, Nashville numbers, or a named preset into chords in a key, with notes and smooth voice-led voicings. Roman numerals handle sevenths, inversions, and secondaries ("ii7 V7/V V7 Imaj7", "I V6 vi IV"). Presets: ${Object.keys(COMMON_PROGRESSIONS).join(", ")}.`,
      inputSchema: z.object({
        key: keyInput,
        progression: z
          .string()
          .min(1)
          .max(1000)
          .describe('Roman numerals like "ii7 V7 Imaj7", Nashville numbers like "1 4 5 1", or a preset name'),
        voiced: z.boolean().optional().describe("Include voice-led voicings (default true)"),
      }),
      annotations: READ_ONLY,
    },
    handle(({ key, progression, voiced = true }) => {
      const k = toKey(key);
      const preset = (COMMON_PROGRESSIONS as Record<string, readonly string[]>)[progression.trim()];
      const tokens = preset ? [...preset] : chartTokens(progression);
      const nashville = tokens.every((t) => /^[b#]?[1-7]/.test(t));
      const chords = nashville
        ? parseNashville(tokens.join(" "), k).map((step) => step.chord)
        : tokens.map((t) => romanToChord(t, k));
      const voicings = voiced ? voiceProgression(chords).map((v) => v.map(String)) : [];
      return ok({
        key: k.toString(),
        progression: tokens,
        chords: chords.map((c, i) => ({
          numeral: tokens[i],
          chord: c.toString(),
          notes: c.noteNames(),
          ...(voiced ? { voicing: voicings[i] } : {}),
        })),
        chart: chords.map(String).join(" | "),
      });
    }),
  );

  server.registerTool(
    "suggest_next_chords",
    {
      title: "Suggest next chords",
      description:
        "Suggest where a progression could go next in a key, ranked, with each chord's Roman numeral and function. Good for songwriting and filling in a chart.",
      inputSchema: z.object({
        key: keyInput,
        progression: chartInput,
        limit: z.number().int().min(1).max(20).optional().describe("Default 6"),
      }),
      annotations: READ_ONLY,
    },
    handle(({ key, progression, limit = 6 }) => {
      const suggestions = suggestNextChords(key, chartTokens(progression)).slice(0, limit);
      return ok({
        key: toKey(key).toString(),
        suggestions: suggestions.map((s) => ({
          chord: s.chord.toString(),
          roman: s.roman,
          function: s.function,
          score: round(s.score, 2),
        })),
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
