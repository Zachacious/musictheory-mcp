import type { McpServer } from "@modelcontextprotocol/server";
import {
  Chord,
  chordFunction,
  chordInversion,
  chordLongName,
  chordScales,
  chordTags,
  chordToRoman,
  detectChords,
  detectSonority,
  drop2,
  drop3,
  intervalName,
  Note,
  negativeChord,
  neoRiemannian,
  simplifyChord,
  key as toKey,
  voiceProgression,
} from "musictheoryjs";
import { z } from "zod";
import { chordSymbolsInput, handle, keyInput, notesInput, ok, READ_ONLY, round } from "../lib.js";

export function registerChordTools(server: McpServer): void {
  server.registerTool(
    "chord_info",
    {
      title: "Chord info",
      description:
        'Spell chord symbols and explain them: notes, intervals, slash bass, long name ("F sharp half-diminished seventh"), inversion, tags, the simplest chord it reduces to, scales that fit over it (with avoid notes), and, given a key, its Roman numeral and harmonic function (secondary dominant, borrowed, tritone sub, Neapolitan, augmented sixth...). Accepts real-world symbols: "F#m7b5", "Bb13", "C/E", "Dmaj7no5", "C7(b9,#11)", "Cm(maj7)".',
      inputSchema: z.object({
        symbols: chordSymbolsInput,
        key: keyInput.optional().describe('A key to analyze the chords in, like "C major"'),
        scales: z.boolean().optional().describe("Include the scales that fit over each chord (default true)"),
      }),
      annotations: READ_ONLY,
    },
    handle(({ symbols, key, scales = true }) => {
      const chords = symbols.map((symbol, i) => {
        const chord = Chord.from(symbol);
        const next = symbols[i + 1];
        const fn = key ? chordFunction(chord, key, next ? { next } : {}) : undefined;
        return {
          input: symbol,
          symbol: chord.toString(),
          longName: chordLongName(chord),
          root: chord.root.toString(),
          bass: chord.bass?.toString() ?? null,
          quality: chord.quality ?? null,
          notes: chord.noteNames(),
          intervals: chord.intervals.map((iv) => intervalName(iv)),
          inversion: chordInversion(chord),
          tags: chord.quality ? chordTags(chord.quality) : [],
          simplified: simplifyChord(chord).toString(),
          ...(scales
            ? {
                scales: chordScales(chord)
                  .slice(0, 5)
                  .map((m) => ({
                    scale: `${m.scale.tonic.toString().replace(/-?\d+$/, "")} ${m.scale.name}`,
                    notes: m.scale.noteNames().map(stripOctave),
                    avoidNotes: m.avoidNotes.map((n) => stripOctave(String(n))),
                  })),
              }
            : {}),
          ...(key && fn
            ? {
                roman: safe(() => chordToRoman(chord, key).symbol) ?? fn.roman,
                function: { kind: fn.kind, role: fn.role, explanation: fn.explanation },
              }
            : {}),
        };
      });
      return ok({ chords });
    }),
  );

  server.registerTool(
    "identify_chord",
    {
      title: "Identify chord",
      description:
        "Name the chord a set of notes forms, ranked best first, with root, slash bass, omitted and added tones, and a confidence. Spelling matters (Ab C Eb F# is a German sixth, Ab C Eb Gb is Ab7). Pass the key when known: C E G A is C6 in C major but Am7/C in A minor, and MIDI numbers are spelled in the key. Collections that are not chords get their set-class name and established names (Viennese trichord, mystic chord, tone cluster...).",
      inputSchema: z.object({
        notes: notesInput.describe(
          'The notes, lowest first, as names or MIDI numbers. Names without octaves ("E G C") are stacked upward in the order given, so the first is the bass.',
        ),
        key: keyInput.optional(),
        limit: z.number().int().min(1).max(20).optional().describe("How many readings to return (default 5)"),
      }),
      annotations: READ_ONLY,
    },
    handle(({ notes: input, key, limit = 5 }) => {
      const notes = stackInOrder(input);
      const readings = detectChords(notes, key ? { key } : {}).slice(0, limit);
      const sonority = detectSonority(notes);
      return ok({
        best: readings[0]?.symbol ?? null,
        readings: readings.map((r) => ({
          symbol: r.symbol,
          longName: safe(() => chordLongName(r.symbol)),
          root: r.root,
          bass: r.bass,
          quality: r.quality,
          omitted: r.omitted,
          added: r.added,
          exact: r.exact,
          confidence: round(r.confidence, 3),
        })),
        setClass: { forte: sonority.forte, primeForm: sonority.primeForm, names: sonority.names },
      });
    }),
  );

  server.registerTool(
    "voice_chords",
    {
      title: "Voice chords",
      description:
        'Turn chord symbols into playable voicings. "led" connects the chords with smooth voice leading (no parallel fifths or octaves); "close", "drop2", and "drop3" voice each chord on its own.',
      inputSchema: z.object({
        chords: chordSymbolsInput,
        style: z.enum(["led", "close", "drop2", "drop3"]).optional().describe('Default "led"'),
        voices: z.number().int().min(2).max(8).optional().describe('Voices per chord for "led" (default 4)'),
        low: z.string().max(4).optional().describe('Lowest allowed note for "led", like "C3"'),
        high: z.string().max(4).optional().describe('Highest allowed note for "led", like "G5"'),
      }),
      annotations: READ_ONLY,
    },
    handle(({ chords, style = "led", voices, low, high }) => {
      let voicings: string[][];
      if (style === "led") {
        voicings = voiceProgression(chords, {
          ...(voices ? { voices } : {}),
          ...(low && high ? { range: [low, high] as [string, string] } : {}),
        }).map((v) => v.map(String));
      } else {
        voicings = chords.map((symbol) => {
          const chord = Chord.from(symbol);
          if (style === "drop2") return drop2(chord).map(String);
          if (style === "drop3") return drop3(chord).map(String);
          return chord.noteNames();
        });
      }
      return ok({
        style,
        voicings: chords.map((symbol, i) => ({ chord: symbol, notes: voicings[i] ?? [] })),
      });
    }),
  );

  server.registerTool(
    "reharmonize",
    {
      title: "Reharmonize",
      description:
        "Substitutes for a chord: its secondary dominant and ii–V approach, the tritone substitute (for dominants), negative-harmony reflection around a tonic, and the Neo-Riemannian P, L, R neighbours (for major and minor triads).",
      inputSchema: z.object({
        chord: z.string().min(1).max(32),
        key: keyInput
          .optional()
          .describe("Key for negative harmony and Roman numerals (default: the chord's root as tonic)"),
      }),
      annotations: READ_ONLY,
    },
    handle(({ chord: symbol, key }) => {
      const chord = Chord.from(symbol);
      const root = chord.root;
      const tonic = key ? toKey(key).tonic : root;
      const fifthAbove = root.transpose("P5");
      const dominant = Chord.of(fifthAbove, "dom7");
      const approachTwo = Chord.of(fifthAbove.transpose("P5"), "min7");
      const isDominant = chord.quality?.startsWith("dom") ?? false;
      const triad = chord.quality === "maj" || chord.quality === "min";
      const roman = (c: Chord) => (key ? safe(() => chordToRoman(c, key).symbol) : undefined);
      return ok({
        chord: chord.toString(),
        secondaryDominant: { chord: dominant.toString(), roman: roman(dominant) },
        twoFive: [approachTwo.toString(), dominant.toString()],
        tritoneSubstitute: isDominant ? Chord.of(root.transpose("d5"), chord.quality ?? "dom7").toString() : null,
        tritoneSubOfDominant: Chord.of(fifthAbove.transpose("d5"), "dom7").toString(),
        negativeHarmony: safe(() => negativeChord(chord, tonic).toString()),
        neoRiemannian: triad
          ? {
              P: neoRiemannian(chord, "P").toString(),
              L: neoRiemannian(chord, "L").toString(),
              R: neoRiemannian(chord, "R").toString(),
            }
          : null,
      });
    }),
  );
}

/**
 * "E G C" means E in the bass. Bare note names would all land in octave 4
 * (C4 below E4), so when no note gives an octave, each one is placed above
 * the one before it, starting in octave 4. Lists with octaves or MIDI numbers
 * are used as given.
 */
export function stackInOrder(notes: readonly (string | number)[]): (string | number)[] {
  const bare = notes.every((n) => typeof n === "string" && !/\d/.test(n));
  if (!bare) return [...notes];
  const out: string[] = [];
  let below = -1;
  for (const name of notes as string[]) {
    let n = Note.from(`${name.trim()}4`);
    while (n.midi <= below) n = n.withOctave(n.octave + 1);
    out.push(n.toString());
    below = n.midi;
  }
  return out;
}

function stripOctave(name: string): string {
  return name.replace(/-?\d+$/, "");
}

function safe<T>(fn: () => T): T | undefined {
  try {
    return fn();
  } catch {
    return undefined;
  }
}
