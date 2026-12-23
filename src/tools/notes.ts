import type { McpServer } from "@modelcontextprotocol/server";
import {
  Chord,
  formatNoteIn,
  frequencyOfNote,
  getTuning,
  intervalConsonance,
  intervalLongName,
  intervalName,
  intervalSpellings,
  invertInterval,
  Note,
  noteSpellings,
  parseInterval,
  solfege,
  key as toKey,
} from "musictheoryjs";
import { z } from "zod";
import { handle, keyInput, LIMITS, notesInput, ok, READ_ONLY, round } from "../lib.js";

export function registerNoteTools(server: McpServer): void {
  server.registerTool(
    "note_info",
    {
      title: "Note info",
      description:
        "Describe notes: spelling, MIDI number, frequency (in any tuning and reference pitch), enharmonic spellings, German and solfège names, and the movable-do syllable in a key. Also converts frequencies in Hz to the nearest note with the cents offset (a tuner).",
      inputSchema: z.object({
        notes: notesInput.optional(),
        frequencies: z
          .array(z.number().positive().max(40000))
          .max(LIMITS.notes)
          .optional()
          .describe("Frequencies in Hz to name, like [440, 261.6]"),
        key: keyInput.optional().describe('A key for movable-do solfège, like "G major"'),
        tuning: z
          .string()
          .max(32)
          .optional()
          .describe('A tuning name like "12-TET", "Just", "24-EDO", "rast" (default 12-TET)'),
        a4: z.number().positive().max(2000).optional().describe("Reference pitch for A4 in Hz (default 440)"),
      }),
      annotations: READ_ONLY,
    },
    handle(({ notes = [], frequencies = [], key, tuning, a4 }) => {
      const tuned = tuning ? getTuning(tuning) : undefined;
      const anchor = a4 ? { frequency: a4 } : undefined;
      const described = notes.map((input) => {
        const n = Note.from(input);
        const hz = tuned || anchor ? frequencyOfNote(n, tuned ?? "12-TET", anchor) : n.frequency;
        return {
          input,
          note: n.toString(),
          letter: n.letter,
          alteration: n.alteration,
          octave: n.octave,
          midi: n.midi,
          pitchClass: n.pitchClass,
          frequency: round(hz, 3),
          spellings: noteSpellings(n).map(String),
          german: formatNoteIn(n, "german"),
          solfegeFixedDo: formatNoteIn(n, "solfege"),
          ...(key ? { solfegeInKey: solfege(n, key), inKey: toKey(key).scale.contains(n) } : {}),
        };
      });
      const named = frequencies.map((hz) => {
        const ref = a4 ?? 440;
        const midiFloat = 69 + 12 * Math.log2(hz / ref);
        const midi = Math.round(midiFloat);
        return {
          frequency: hz,
          note: Note.fromMidi(Math.max(0, Math.min(127, midi))).toString(),
          cents: round((midiFloat - midi) * 100, 1),
        };
      });
      return ok({ notes: described, frequencies: named });
    }),
  );

  server.registerTool(
    "interval_info",
    {
      title: "Interval info",
      description:
        'Name the interval between two notes, or describe an interval by name ("m3", "P5", "A4", "M9") or semitone count: long name, semitones, consonance class, inversion, and the other spellings of the same size.',
      inputSchema: z.object({
        from: z.union([z.string(), z.number()]).optional().describe("Lower note"),
        to: z.union([z.string(), z.number()]).optional().describe("Upper note"),
        interval: z
          .union([z.string().max(8), z.number().int().min(-48).max(48)])
          .optional()
          .describe('An interval name like "m3" or a semitone count'),
      }),
      annotations: READ_ONLY,
    },
    handle(({ from, to, interval }) => {
      let iv: ReturnType<typeof parseInterval>;
      if (from !== undefined && to !== undefined) {
        iv = Note.from(from).intervalTo(to);
      } else if (typeof interval === "string") {
        iv = parseInterval(interval);
      } else if (typeof interval === "number") {
        const spellings = intervalSpellings(interval).map(String);
        const first = spellings[0];
        if (!first) throw new RangeError(`no interval spans ${interval} semitones`);
        iv = parseInterval(first);
      } else {
        throw new TypeError('give "from" and "to" notes, or an "interval"');
      }
      const name = intervalName(iv);
      return ok({
        interval: name,
        longName: intervalLongName(name),
        semitones: iv.semitones,
        steps: iv.steps,
        consonance: intervalConsonance(name),
        inversion: intervalName(invertInterval(iv)),
        sameSizeSpellings: intervalSpellings(iv.semitones).map(String),
        ...(from !== undefined && to !== undefined
          ? { from: Note.from(from).toString(), to: Note.from(to).toString() }
          : {}),
      });
    }),
  );

  server.registerTool(
    "transpose",
    {
      title: "Transpose",
      description:
        'Transpose notes or chord symbols by an interval ("M2", "P4", "-m3") or a semitone count, keeping correct spelling. Mixed lists are fine: ["C4", "Dm7", "G7/B"].',
      inputSchema: z.object({
        items: z
          .array(z.union([z.string().max(32), z.number().int()]))
          .min(1)
          .max(LIMITS.notes),
        by: z
          .union([z.string().max(8), z.number().int().min(-48).max(48)])
          .describe('Interval name or semitones; prefix a name with "-" to go down'),
      }),
      annotations: READ_ONLY,
    },
    handle(({ items, by }) => {
      const out = items.map((item) => {
        const result =
          typeof item === "number" || isNoteName(item) ? Note.from(item).transpose(by) : Chord.from(item).transpose(by);
        return { input: item, result: result.toString() };
      });
      return ok({ by, results: out });
    }),
  );
}

/** "C#4" is a note; a bare "C#" reads as a chord symbol (it prints the same). */
function isNoteName(text: string): boolean {
  return /^[A-Ga-g](#{1,2}|b{1,2}|x|♯|♭)?-?\d+$/.test(text.trim());
}
