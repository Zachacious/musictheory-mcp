import type { McpServer } from "@modelcontextprotocol/server";
import {
  Chord,
  COMMON_PROGRESSIONS,
  chordFunction,
  detectCadences,
  detectKey,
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
 * The key to read a chart in: the one given, or the best fit. Pooling chord
 * tones misleads (secondary dominants add accidentals), so each candidate key
 * is scored by how its chords function in it: diatonic chords count fully,
 * secondary dominants and borrowed chords partly, and a chart that starts or
 * ends on the tonic chord earns a bonus.
 */
export function chartKey(tokens: readonly string[], given?: string) {
  if (given) return toKey(given);
  const chords = tokens.filter((t) => t !== "N.C.").map((t) => Chord.from(t));
  if (!chords.length) throw new RangeError("the chart has no chords");
  const tones = chords.flatMap((c) => c.noteNames());
  const candidates = new Map<string, ReturnType<typeof toKey>>();
  for (const estimate of detectKey(tones).slice(0, 8)) {
    const k = toKey(estimate.key);
    candidates.set(k.toString(), k);
  }
  for (const c of [chords[0], chords[chords.length - 1]]) {
    if (!c) continue;
    const tonic = c.root.toString().replace(/-?\d+$/, "");
    const mode = c.quality?.startsWith("min") ? "minor" : "major";
    const k = toKey(`${tonic} ${mode}`);
    candidates.set(k.toString(), k);
  }
  const weight: Record<string, number> = {
    diatonic: 1,
    "secondary-dominant": 0.5,
    "secondary-leading-tone": 0.5,
    "tritone-substitute": 0.4,
    borrowed: 0.4,
    neapolitan: 0.4,
    "augmented-sixth": 0.4,
  };
  let best: { key: ReturnType<typeof toKey>; score: number } | undefined;
  for (const k of candidates.values()) {
    let score = 0;
    chords.forEach((c, i) => {
      const next = chords[i + 1];
      const fn = chordFunction(c, k, next ? { next } : {});
      score += weight[fn.kind] ?? 0;
    });
    const isTonic = (c: Chord | undefined) =>
      c !== undefined &&
      c.root.pitchClass === k.tonic.pitchClass &&
      c.quality?.startsWith("min") === (k.mode === "minor");
    // Songs often loop, so starting on the tonic counts as much as ending on it.
    if (isTonic(chords[chords.length - 1])) score += 0.75;
    if (isTonic(chords[0])) score += 0.75;
    if (!best || score > best.score) best = { key: k, score };
  }
  if (!best) throw new RangeError("could not detect a key; pass one");
  return best.key;
}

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
      const k = chartKey(tokens, key);
      const steps = parseProgression(k, tokens);
      const sounding = tokens.filter((t) => t !== "N.C.");
      const analyzed = steps.map((step, i) => {
        if (!step.chord) return { chord: step.input, roman: null, function: null, explanation: "no chord" };
        const next = tokens.slice(i + 1).find((t) => t !== "N.C.");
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
