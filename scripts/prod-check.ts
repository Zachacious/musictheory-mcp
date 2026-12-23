/**
 * Calls every tool, resource, and prompt on a running server over Streamable
 * HTTP, the way Claude does, and checks each answer is musically right (not
 * just that it didn't error). Run it before submitting to the directory and
 * after each deploy:
 *
 *   bun run scripts/prod-check.ts                      # https://mcp.musictheoryjs.com/mcp
 *   bun run scripts/prod-check.ts http://localhost:8787/mcp
 *
 * Exits 1 if anything fails, or if a tool on the server has no check here.
 */
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { bassline, compChords, mergeStreams, parseMidi, sequenceToMidi, writeMidi } from "musictheoryjs";
import { toBase64 } from "../src/lib.js";

const url = process.argv[2] ?? "https://mcp.musictheoryjs.com/mcp";
// biome-ignore lint/suspicious/noExplicitAny: tool results are JSON
type Json = any;

const client = new Client({ name: "prod-check", version: "1.0.0" });
await client.connect(new StreamableHTTPClientTransport(new URL(url)));

const midi = toBase64(
  writeMidi(
    sequenceToMidi(
      mergeStreams(
        compChords(["C", "Am", "Dm", "G", "C", "Am", "Dm", "G"], { beatsPerChord: 4 }),
        bassline(["C", "Am", "Dm", "G", "C", "Am", "Dm", "G"], { style: "roots", beatsPerChord: 4 }),
      ),
      { bpm: 100, name: "Keys" },
    ),
  ),
);
const abc = "X:1\nT:Scale\nM:4/4\nL:1/4\nK:G\nG A B c | d e f g |]";

/** [tool, arguments, check on structuredContent (and the raw result)]. */
const CASES: [string, Record<string, unknown>, (r: Json, raw: Json) => boolean][] = [
  [
    "note_info",
    { notes: ["Bb4", 61], frequencies: [440], key: "F major" },
    (r) =>
      r.notes[0].note === "Bb4" &&
      r.notes[0].midi === 70 &&
      r.notes[0].solfegeInKey === "fa" &&
      r.notes[1].note === "C#4" &&
      r.frequencies[0].note === "A4",
  ],
  [
    "interval_info",
    { from: "C4", to: "F#4" },
    (r) => r.interval === "A4" && r.longName === "augmented fourth" && r.semitones === 6,
  ],
  [
    "transpose",
    { items: ["C4", "Dm7", "G7/B"], by: "M2" },
    (r) => r.results.map((x: Json) => x.result).join(" ") === "D4 Em7 A7/C#",
  ],
  [
    "chord_info",
    { symbols: ["F#m7b5", "D7"], key: "C major" },
    (r) =>
      r.chords[0].notes.join(" ") === "F#4 A4 C5 E5" &&
      r.chords[0].longName === "F sharp half-diminished seventh" &&
      r.chords[1].roman === "V7/V",
  ],
  ["identify_chord", { notes: ["E4", "G4", "C5"] }, (r) => r.best === "C/E"],
  ["voice_chords", { chords: ["Cmaj7"], style: "drop2" }, (r) => r.voicings[0].notes.join(" ") === "G3 C4 E4 B4"],
  ["reharmonize", { chord: "G7", key: "C major" }, (r) => r.tritoneSubstitute === "Db7" && r.negativeHarmony === "Fm6"],
  ["scale_info", { scale: "D dorian" }, (r) => r.notes.join(" ") === "D E F G A B C" && r.modes.length === 7],
  [
    "find_scales",
    { notes: ["C4", "D4", "E4", "G4", "A4"], match: "exact" },
    (r) => r.scales[0].scale === "C majorPentatonic",
  ],
  [
    "key_info",
    { key: "Eb major" },
    (r) =>
      r.signature.accidentals.join(" ") === "Eb Ab Bb" && r.relative === "C minor" && r.chords[4].seventh === "Bb7",
  ],
  ["detect_key", { chords: ["C", "Am", "Dm", "G"] }, (r) => r.best === "C major"],
  [
    "analyze_progression",
    { chords: "Cmaj7 | A7 | Dm7 | G7 | Fm6 | Cmaj7" },
    (r) => r.key === "C major" && r.chords.map((c: Json) => c.roman).join(" ") === "Imaj7 V7/ii ii7 V7 ivm6 Imaj7",
  ],
  ["build_progression", { key: "Bb major", progression: "ii7 V7 Imaj7" }, (r) => r.chart === "Cm7 | F7 | Bbmaj7"],
  ["suggest_next_chords", { key: "C major", progression: "Dm7" }, (r) => r.suggestions[0].chord === "G7"],
  [
    "chord_shapes",
    { chords: ["C", "Bm"], limit: 1 },
    (r) => r.chords[0].shapes[0].frets === "x32010" && r.chords[1].shapes[0].frets === "x24432",
  ],
  [
    "suggest_capo",
    { chords: ["Eb", "Ab", "Bb"] },
    (r) => r.suggestions[0].capo === 1 && r.suggestions[0].chords.map((c: Json) => c.shape).join(" ") === "D G A",
  ],
  [
    "tab",
    { notes: ["E2", "G2", "A2"] },
    (r) => r.positions.map((p: Json) => p.notes[0].fret).join(" ") === "0 3 0" && r.tab.includes("|"),
  ],
  [
    "create_backing_track",
    { chords: "Dm7 | G7 | Cmaj7 | Cmaj7", groove: "swing", repeat: 2 },
    (r, raw) => {
      const file = raw.content.find((c: Json) => c.type === "resource");
      const tracks = parseMidi(Uint8Array.from(atob(file.resource.blob), (ch) => ch.charCodeAt(0))).tracks.length;
      return r.bars === 8 && r.swing === true && file.resource.mimeType === "audio/midi" && tracks === 3;
    },
  ],
  [
    "write_notation",
    {
      title: "Check",
      key: "G major",
      events: [
        { notes: ["G4"], symbol: "G", lyric: "la" },
        { notes: ["D5"], duration: "h" },
      ],
    },
    (_r, raw) => {
      const xml = raw.content.find((c: Json) => c.type === "resource")?.resource.text ?? "";
      return xml.includes("<harmony") && xml.includes("<lyric");
    },
  ],
  [
    "analyze_midi",
    { base64: midi },
    (r) =>
      r.tracks[0].name === "Keys" &&
      r.analysis.key === "C major" &&
      r.analysis.chords
        .slice(0, 4)
        .map((c: Json) => c.roman)
        .join(" ") === "I vi ii V",
  ],
  ["read_notation", { text: abc }, (r) => r.format === "abc" && r.analysis.notes === 8 && r.analysis.key === "G major"],
  [
    "tuning",
    { tuning: "31-EDO", degrees: [0, 31] },
    (r) => r.size === 31 && Math.abs(r.degrees[1].frequency - 2 * r.degrees[0].frequency) < 0.01,
  ],
  ["set_theory", { notes: ["C4", "E4", "G4"] }, (r) => r.forte === "3-11"],
  ["check_counterpoint", { upper: ["C5", "D5"], lower: ["F4", "G4"] }, (r) => r.issues[0]?.type === "parallel-fifths"],
  ["rhythm", { steps: 8, hits: 3, meter: "7/8" }, (r) => r.pattern === "x..x..x." && r.grouping.join("+") === "3+2+2"],
];

let failed = 0;
const report = (ok: boolean, label: string, ms: number, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${label.padEnd(28)} ${String(ms).padStart(5)} ms${detail ? `  ${detail}` : ""}`);
};

const { tools } = await client.listTools();
const checked = new Set(CASES.map(([name]) => name));
const unchecked = tools.map((t) => t.name).filter((n) => !checked.has(n));
console.log(`${url}: ${tools.length} tools\n`);

for (const [name, args, check] of CASES) {
  const t0 = performance.now();
  let ok = false;
  let detail = "";
  try {
    const raw: Json = await client.callTool({ name, arguments: args });
    ok = !raw.isError && check(raw.structuredContent, raw);
    if (!ok) detail = JSON.stringify(raw.structuredContent ?? raw.content?.[0]).slice(0, 240);
  } catch (error) {
    detail = (error as Error).message;
  }
  report(ok, name, Math.round(performance.now() - t0), detail);
}

// An error must come back as a readable tool error, not a protocol failure.
{
  const t0 = performance.now();
  const raw: Json = await client.callTool({ name: "chord_info", arguments: { symbols: ["Cno7"] } });
  report(
    raw.isError === true && /no 7th/.test(raw.content?.[0]?.text ?? ""),
    "error message (Cno7)",
    Math.round(performance.now() - t0),
  );
}

console.log("");
const { resources } = await client.listResources();
for (const resource of resources) {
  const t0 = performance.now();
  const read: Json = await client.readResource({ uri: resource.uri });
  const text = read.contents?.[0]?.text ?? "";
  report(text.length > 20, `resource ${resource.uri}`, Math.round(performance.now() - t0));
}

const PROMPT_ARGS: Record<string, Record<string, string>> = {
  "analyze-song": { chords: "C | Am | F | G" },
  "backing-track": { chords: "C | Am | F | G", style: "rock" },
  "learn-chord": { chord: "Bm7b5" },
};
const { prompts } = await client.listPrompts();
for (const prompt of prompts) {
  const t0 = performance.now();
  const got: Json = await client.getPrompt({ name: prompt.name, arguments: PROMPT_ARGS[prompt.name] ?? {} });
  report(
    (got.messages?.[0]?.content?.text ?? "").length > 20,
    `prompt ${prompt.name}`,
    Math.round(performance.now() - t0),
  );
}

await client.close();
if (unchecked.length) {
  failed++;
  console.log(`\nFAIL tools with no check here: ${unchecked.join(", ")}`);
}
console.log(
  `\n${failed ? `${failed} FAILED` : "all passed"}: ${CASES.length} tools, ${resources.length} resources, ${prompts.length} prompts`,
);
process.exit(failed ? 1 : 0);
