import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import {
  bassline,
  compChords,
  Key,
  melody,
  mergeStreams,
  parseMidi,
  romanToChord,
  sequenceToMidi,
  writeMidi,
} from "musictheoryjs";
import pkg from "../package.json";
import { toBase64 } from "../src/lib.js";
import { cachedSchemaKeys, createServer, REMOTE, type ServerIO } from "../src/server.js";
import { VERSION } from "../src/version.js";

async function connect(io: ServerIO = REMOTE) {
  const server = createServer(io);
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1.0.0" });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return client;
}

let client: Client;
// biome-ignore lint/suspicious/noExplicitAny: tool results are JSON
type Json = any;

async function call(name: string, args: Record<string, unknown>): Promise<Json> {
  const result = (await client.callTool({ name, arguments: args })) as Json;
  if (result.isError) throw new Error(result.content[0].text);
  return result.structuredContent;
}

async function callRaw(name: string, args: Record<string, unknown>): Promise<Json> {
  return client.callTool({ name, arguments: args });
}

beforeAll(async () => {
  client = await connect();
});

describe("server", () => {
  test("version matches package.json", () => {
    expect(VERSION).toBe(pkg.version);
  });

  test("the MCP Registry listing matches package.json", async () => {
    const listing = JSON.parse(await readFile(new URL("../server.json", import.meta.url), "utf8"));
    expect(listing.name).toBe(pkg.mcpName);
    expect(listing.version).toBe(pkg.version);
    expect(listing.packages[0].identifier).toBe(pkg.name);
    expect(listing.packages[0].version).toBe(pkg.version);
    expect(listing.description.length).toBeLessThanOrEqual(100);
  });

  test("remote server lists the theory tools and no local-only ones", async () => {
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name).sort();
    expect(names).toEqual(
      [
        "analyze_midi",
        "analyze_progression",
        "build_progression",
        "check_counterpoint",
        "chord_info",
        "chord_shapes",
        "create_backing_track",
        "detect_key",
        "find_scales",
        "identify_chord",
        "interval_info",
        "key_info",
        "note_info",
        "read_notation",
        "reharmonize",
        "rhythm",
        "scale_info",
        "set_theory",
        "suggest_capo",
        "suggest_next_chords",
        "tab",
        "transpose",
        "tuning",
        "voice_chords",
        "write_notation",
      ].sort(),
    );
    for (const tool of tools) {
      expect(tool.description?.length ?? 0).toBeGreaterThan(40);
      expect(tool.inputSchema.type).toBe("object");
    }
  });

  test("errors come back as tool errors with the library's message", async () => {
    const result = await callRaw("chord_info", { symbols: ["Cno7"] });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("no 7th");
  });

  test("tool schemas are converted once and stay correct", async () => {
    const schemaOf = async (c: Client, name: string) =>
      (await c.listTools()).tools.find((t) => t.name === name)?.inputSchema as Json;
    // A second remote server lists exactly what the first did.
    const again = await connect();
    expect((await again.listTools()).tools).toEqual((await client.listTools()).tools);
    // Remote and local schemas are cached apart: only local takes a path.
    const local = await connect({ local: true, readFile: async () => new Uint8Array() });
    expect((await schemaOf(client, "analyze_midi")).properties.path).toBeUndefined();
    expect((await schemaOf(local, "analyze_midi")).properties.path).toBeDefined();
    // Validation still runs through Zod.
    const bad = await callRaw("chord_info", { symbols: [] });
    expect(bad.isError).toBe(true);
    // Each tool is converted once per variant, then served from the cache.
    const { tools } = await again.listTools();
    const keys = cachedSchemaKeys();
    for (const t of tools) expect(keys).toContain(`remote:${t.name}:input`);
    expect(keys.filter((k) => k.startsWith("remote:"))).toHaveLength(tools.length);
  });

  test("resources and prompts are listed and readable", async () => {
    const { resources } = await client.listResources();
    expect(resources.map((r) => r.uri)).toContain("musictheory://guide");
    const guide = (await client.readResource({ uri: "musictheory://guide" })) as Json;
    expect(guide.contents[0].text).toContain("identify_chord");
    const chords = (await client.readResource({ uri: "musictheory://chords" })) as Json;
    expect(JSON.parse(chords.contents[0].text).length).toBe(114);
    const { prompts } = await client.listPrompts();
    expect(prompts.map((p) => p.name).sort()).toEqual(["analyze-song", "backing-track", "learn-chord"]);
  });
});

describe("notes and intervals", () => {
  test("note_info spells, converts, and names frequencies", async () => {
    const r = await call("note_info", { notes: ["Bb4", 61], frequencies: [440, 445], key: "F major" });
    expect(r.notes[0]).toMatchObject({ note: "Bb4", midi: 70, german: "B4", solfegeInKey: "fa", inKey: true });
    expect(r.notes[1].note).toBe("C#4");
    expect(r.frequencies[0]).toEqual({ frequency: 440, note: "A4", cents: 0 });
    expect(r.frequencies[1].cents).toBeCloseTo(19.6, 0);
  });

  test("note_info honours a tuning and reference pitch", async () => {
    const r = await call("note_info", { notes: ["A4"], a4: 432 });
    expect(r.notes[0].frequency).toBe(432);
  });

  test("interval_info from notes, names, and semitones", async () => {
    expect(await call("interval_info", { from: "C4", to: "F#4" })).toMatchObject({
      interval: "A4",
      longName: "augmented fourth",
      semitones: 6,
      inversion: "d5",
    });
    expect((await call("interval_info", { interval: "m10" })).longName).toBe("minor tenth");
    expect((await call("interval_info", { interval: 7 })).consonance).toBe("perfect-consonance");
  });

  test("transpose keeps spelling for notes and chords", async () => {
    const r = await call("transpose", { items: ["C4", "Dm7", "G7/B", 60], by: "M2" });
    expect(r.results.map((x: Json) => x.result)).toEqual(["D4", "Em7", "A7/C#", "D4"]);
    const down = await call("transpose", { items: ["Eb4", "F"], by: "-m3" });
    expect(down.results.map((x: Json) => x.result)).toEqual(["C4", "D"]);
  });
});

describe("chords", () => {
  test("chord_info spells, names, and explains in a key", async () => {
    const r = await call("chord_info", { symbols: ["F#m7b5", "D7", "C/E"], key: "C major" });
    const [half, secondary, slash] = r.chords;
    expect(half.notes).toEqual(["F#4", "A4", "C5", "E5"]);
    expect(half.longName).toBe("F sharp half-diminished seventh");
    expect(secondary.roman).toBe("V7/V");
    expect(secondary.function.kind).toBe("secondary-dominant");
    expect(slash.bass).toBe("E3");
    expect(slash.inversion).toBe(1);
    expect(half.scales.length).toBeGreaterThan(0);
  });

  test("identify_chord ranks readings and respects the key", async () => {
    const plain = await call("identify_chord", { notes: ["C4", "E4", "G4", "A4"] });
    expect(plain.best).toBe("C6");
    expect(plain.readings.map((x: Json) => x.symbol)).toContain("Am7/C");
    const minor = await call("identify_chord", { notes: ["C4", "E4", "G4", "A4"], key: "A minor" });
    expect(minor.best).toBe("Am7/C");
    expect((await call("identify_chord", { notes: ["E4", "G4", "C5"] })).best).toBe("C/E");
    expect((await call("identify_chord", { notes: [60, 64, 67] })).best).toBe("C");
  });

  test("identify_chord names non-chords by set class", async () => {
    const r = await call("identify_chord", { notes: ["C4", "F#4", "B4"] });
    expect(r.setClass.names).toContain("Viennese trichord");
  });

  test("voice_chords leads voices and drops", async () => {
    const led = await call("voice_chords", { chords: ["Dm7", "G7", "Cmaj7"] });
    expect(led.voicings).toHaveLength(3);
    expect(led.voicings[0].notes).toEqual(["D3", "F3", "C4", "A4"]);
    const drop = await call("voice_chords", { chords: ["Cmaj7"], style: "drop2" });
    expect(drop.voicings[0].notes).toEqual(["G3", "C4", "E4", "B4"]);
  });

  test("reharmonize gives the standard substitutes", async () => {
    const r = await call("reharmonize", { chord: "G7", key: "C major" });
    expect(r.tritoneSubstitute).toBe("Db7");
    expect(r.secondaryDominant.chord).toBe("D7");
    expect(r.negativeHarmony).toBe("Fm6");
    const triad = await call("reharmonize", { chord: "C" });
    expect(triad.neoRiemannian).toEqual({ P: "Cm", L: "Em", R: "Am" });
  });
});

describe("scales and keys", () => {
  test("scale_info spells, harmonizes, and names modes", async () => {
    const r = await call("scale_info", { scale: "D dorian", sevenths: true });
    expect(r.notes).toEqual(["D", "E", "F", "G", "A", "B", "C"]);
    expect(r.chords[0].chord).toBe("Dm7");
    expect(r.modes).toHaveLength(7);
    const chinese = await call("scale_info", { scale: "C gong", modes: false });
    expect(chinese.notes).toHaveLength(5);
  });

  test("find_scales by notes, exact set, and tag", async () => {
    const contains = await call("find_scales", { notes: ["D4", "F4", "G4"] });
    expect(contains.scales[0].scale).toContain("majorPentatonic");
    const exact = await call("find_scales", { notes: ["C4", "D4", "E4", "G4", "A4"], match: "exact" });
    expect(exact.scales[0].scale).toBe("C majorPentatonic");
    const tagged = await call("find_scales", { tag: "pentatonic" });
    expect(tagged.scales.length).toBeGreaterThan(3);
    const all = await call("find_scales", {});
    expect(all.scales).toHaveLength(92);
  });

  test("key_info covers signature, chords, and relatives", async () => {
    const r = await call("key_info", { key: "Eb major" });
    expect(r.signature).toEqual({ count: -3, accidentals: ["Eb", "Ab", "Bb"] });
    expect(r.chords.map((c: Json) => c.triad)).toEqual(["Eb", "Fm", "Gm", "Ab", "Bb", "Cm", "Ddim"]);
    expect(r.chords[4]).toMatchObject({ roman: "V", seventh: "Bb7", function: "D" });
    expect(r.relative).toBe("C minor");
    expect((await call("key_info", { signature: 2 })).major).toBe("D major");
    expect((await call("key_info", {})).circleOfFifths.length).toBeGreaterThan(11);
    const sharp = await call("key_info", { key: "G# major" });
    expect(sharp.practicalSpelling).toBe("Ab major");
  });

  test("key_info harmonizes harmonic minor on request", async () => {
    const r = await call("key_info", { key: "A minor", harmonicMinor: true });
    expect(r.chords[4].triad).toBe("E");
  });

  test("detect_key from notes and chords", async () => {
    expect((await call("detect_key", { notes: ["C4", "E4", "G4", "F4", "D4", "B3"] })).best).toBe("C major");
    expect((await call("detect_key", { chords: ["Am", "Dm", "E7", "Am"] })).best).toBe("A minor");
  });

  test("detect_key reads chords by function, not by pooled notes", async () => {
    // Pooling the chord tones calls both of these G major.
    for (const chords of [
      ["Cmaj7", "A7", "Dm7", "G7"],
      ["C", "D7", "G", "C"],
    ]) {
      const r = await call("detect_key", { chords });
      expect(r.best).toBe("C major");
      expect(r.method).toBe("chord functions");
    }
    const both = await call("detect_key", { chords: ["C", "D7", "G", "C"], notes: ["G4", "A4", "B4", "D5"] });
    expect(both.best).toBe("C major");
    expect(both.fromNotes[0].key).toBe("G major");
    expect((await call("detect_key", { notes: ["C4", "E4", "G4"] })).method).toBe("pitch profile");
  });
});

describe("harmony", () => {
  test("analyze_progression explains functions and cadences", async () => {
    const r = await call("analyze_progression", { chords: "Cmaj7 | A7 | Dm7 | G7 | Fm6 | Cmaj7", key: "C major" });
    expect(r.chords.map((c: Json) => c.roman)).toEqual(["Imaj7", "V7/ii", "ii7", "V7", "ivm6", "Imaj7"]);
    expect(r.chords[1].kind).toBe("secondary-dominant");
    expect(r.chords[4].kind).toBe("borrowed");
    expect(r.cadences.length).toBeGreaterThan(0);
  });

  test("analyze_progression detects the key when not given", async () => {
    const r = await call("analyze_progression", { chords: ["G", "D", "Em", "C"] });
    expect(r.key).toBe("G major");
    expect(r.keyGiven).toBe(false);
    expect(r.nashville).toBe("1 5 6m 4");
  });

  test("analyze_progression ranks key candidates and skips no-chord slots", async () => {
    const r = await call("analyze_progression", { chords: "N.C. | C | nc | D7 | G | C" });
    expect(r.key).toBe("C major");
    expect(r.keyCandidates[0].key).toBe("C major");
    expect(r.keyCandidates).toHaveLength(3);
    expect(r.chords.map((c: Json) => c.roman)).toEqual([null, "I", null, "V7/V", "V", "I"]);
    const given = await call("analyze_progression", { chords: "C | G", key: "C major" });
    expect(given.keyCandidates).toBeUndefined();
  });

  test("build_progression from numerals, presets, and Nashville numbers", async () => {
    const roman = await call("build_progression", { key: "Bb major", progression: "ii7 V7 Imaj7" });
    expect(roman.chart).toBe("Cm7 | F7 | Bbmaj7");
    expect(roman.chords[0].voicing).toHaveLength(4);
    const preset = await call("build_progression", { key: "C major", progression: "50s", voiced: false });
    expect(preset.chart).toBe("C | Am | F | G");
    const nashville = await call("build_progression", { key: "G major", progression: "1 4 5" });
    expect(nashville.chart).toBe("G | C | D");
  });

  test("suggest_next_chords ranks continuations", async () => {
    const r = await call("suggest_next_chords", { key: "C major", progression: "Dm7" });
    expect(r.suggestions[0]).toMatchObject({ chord: "G7", roman: "V7" });
  });
});

describe("fretted instruments", () => {
  test("chord_shapes gives standard forms first", async () => {
    const r = await call("chord_shapes", { chords: ["C", "F", "Bm"] });
    expect(r.chords.map((c: Json) => c.shapes[0].frets)).toEqual(["x32010", "133211", "x24432"]);
    const uke = await call("chord_shapes", { chords: ["G"], instrument: "ukulele", limit: 1 });
    expect(uke.chords[0].shapes[0].frets).toBe("0232");
  });

  test("chord_shapes accepts custom string lists", async () => {
    const r = await call("chord_shapes", { chords: ["D"], instrument: "D2 A2 D3 G3 B3 E4", limit: 1 });
    expect(r.chords[0].shapes[0].notes[0]).toBe("D2");
  });

  test("suggest_capo finds easy shapes", async () => {
    const r = await call("suggest_capo", { chords: ["Eb", "Ab", "Bb"] });
    expect(r.suggestions[0].capo).toBe(1);
    expect(r.suggestions[0].chords.map((c: Json) => c.shape)).toEqual(["D", "G", "A"]);
  });

  test("tab fingers a riff and renders text", async () => {
    const r = await call("tab", { notes: ["E2", "G2", "A2"] });
    expect(r.positions.map((p: Json) => p.notes[0].fret)).toEqual([0, 3, 0]);
    expect(r.tab).toContain("|");
    const timed = await call("tab", { notes: ["E4", "D4", "C4", "D4"], durations: "q" });
    expect(timed.positions.map((p: Json) => p.start)).toEqual([0, 1, 2, 3]);
  });
});

describe("composition and files", () => {
  test("create_backing_track returns a valid multi-track MIDI file", async () => {
    const raw = await callRaw("create_backing_track", {
      chords: "Dm7 | G7 | Cmaj7 | Cmaj7",
      bpm: 120,
      groove: "swing",
      melody: { notes: ["F4", "E4", "D4", null], durations: "q" },
    });
    expect(raw.isError).toBeFalsy();
    const summary = raw.structuredContent;
    expect(summary).toMatchObject({ bpm: 120, bars: 4, swing: true, bass: "walking" });
    expect(summary.tracks).toEqual(["Chords", "Bass", "Drums", "Melody"]);
    const file = raw.content.find((c: Json) => c.type === "resource");
    expect(file.resource.mimeType).toBe("audio/midi");
    const midi = parseMidi(Uint8Array.from(atob(file.resource.blob), (c) => c.charCodeAt(0)));
    expect(midi.tracks.length).toBe(4);
  });

  test("create_backing_track takes Roman numerals with a key", async () => {
    const r = await call("create_backing_track", {
      chords: "ii7 V7 Imaj7",
      key: "F major",
      groove: "bossa",
      repeat: 2,
    });
    expect(r.chords).toEqual(["Gm7", "C7", "Fmaj7", "Gm7", "C7", "Fmaj7"]);
    expect(r.bars).toBe(6);
  });

  test("create_backing_track refuses Roman numerals without a key", async () => {
    const raw = await callRaw("create_backing_track", { chords: "ii V I" });
    expect(raw.isError).toBe(true);
  });

  test("write_notation writes MusicXML with symbols, lyrics, and tab", async () => {
    const raw = await callRaw("write_notation", {
      title: "Test",
      key: "G major",
      events: [
        { notes: ["G4"], duration: "q", symbol: "G", lyric: "la" },
        { notes: ["B4"], duration: "q" },
        { notes: ["D5"], duration: "h", symbol: "D/F#" },
      ],
      tab: "guitar",
    });
    const xml = raw.content.find((c: Json) => c.type === "resource").resource.text as string;
    expect(xml).toContain("<harmony");
    expect(xml).toContain("<lyric");
    expect(xml).toContain("TAB");
    const read = await call("read_notation", { text: xml });
    expect(read.format).toBe("musicxml");
    expect(read.parts[0].harmony).toEqual(["G", "D/F#"]);
    expect(read.title).toBe("Test");
    expect(read.key).toBe("G major");
    expect(read.meter).toBe("4/4");
    expect(read.parts[0].lyrics).toBe("la");
  });

  test("write_notation writes ABC that reads back", async () => {
    const raw = await callRaw("write_notation", {
      format: "abc",
      events: [{ notes: ["C4"] }, { notes: ["E4"] }, { notes: ["G4"], duration: "h" }],
    });
    const abc = raw.content.find((c: Json) => c.type === "resource").resource.text as string;
    expect(abc).toContain("K:");
    const read = await call("read_notation", { text: abc });
    expect(read.analysis.notes).toBe(3);
  });

  test("read_notation reports an ABC tune's header", async () => {
    const r = await call("read_notation", {
      text: 'X:1\nT:Waltz\nM:3/4\nQ:1/4=96\nK:D\n"D"DFA|"A7"GEC|"D"D3|',
    });
    expect(r.title).toBe("Waltz");
    expect(r.meter).toBe("3/4");
    expect(r.tempo).toBe(96);
    expect(r.key).toContain("D");
    expect(r.harmony).toEqual(["D", "A7", "D"]);
  });

  test("analyze_midi reads tracks, tempo, key, and chords", async () => {
    const stream = melody(
      ["C4", "E4", "G4", "C5", "F4", "A4", "C5", "F5", "G4", "B4", "D5", "G5", "C4", "E4", "G4", "C5"],
      "8",
    );
    const bytes = writeMidi(sequenceToMidi(stream, { bpm: 90, name: "Piano" }));
    const r = await call("analyze_midi", { base64: toBase64(bytes) });
    expect(r.tracks[0].name).toBe("Piano");
    expect(r.tempo[0].bpm).toBe(90);
    expect(r.analysis.key).toBe("C major");
    expect(r.analysis.chords.length).toBeGreaterThan(0);
  });

  test("long pieces: the remote server windows the chord analysis and stays fast", async () => {
    // 4,000 notes. Unwindowed, analyzeHarmony takes ~300 ms on this.
    const text = `X:1\nK:G\n${"GABc dBGA|".repeat(500)}`;
    const t = performance.now();
    const r = await call("read_notation", { text });
    expect(performance.now() - t).toBeLessThan(250);
    expect(r.analysis.notes).toBe(4000);
    expect(r.analysis.key).toBe("G major");
    expect(r.analysis.chords).toHaveLength(96);
    expect(r.analysis.chordsTruncated).toBe(true);
    expect(r.analysis.harmonyAnalyzedToBeat).toBeGreaterThan(0);
    // Short pieces are analyzed whole, with no window marker.
    const short = await call("read_notation", { text: "X:1\nK:C\nCEGc|" });
    expect(short.analysis.harmonyAnalyzedToBeat).toBeUndefined();
    expect(short.analysis.chordsTruncated).toBe(false);
  });
});

describe("advanced", () => {
  test("tuning: lists, EDOs, named, and custom", async () => {
    expect((await call("tuning", {})).tunings.length).toBe(34);
    const edo = await call("tuning", { tuning: "31-EDO", degrees: [0, 31] });
    expect(edo.size).toBe(31);
    expect(edo.degrees[1].frequency).toBeCloseTo(edo.degrees[0].frequency * 2, 2);
    const rast = await call("tuning", { tuning: "rast" });
    // The library's rast preset puts the neutral third at 350 cents.
    expect(rast.degreeCents[2]).toBe(350);
    const just = await call("tuning", { tuning: "Just", notes: ["E4"] });
    expect(just.notes[0].frequency).toBeCloseTo(330, 0);
    const custom = await call("tuning", { cents: [0, 200, 400], degrees: [1] });
    expect(custom.size).toBe(3);
  });

  test("set_theory names sets and builds row matrices", async () => {
    const r = await call("set_theory", { notes: ["C4", "E4", "G4"] });
    expect(r.forte).toBe("3-11");
    expect(r.intervalVector).toEqual([0, 0, 1, 1, 1, 0]);
    const row = await call("set_theory", { notes: [0, 11, 7, 8, 3, 1, 2, 10, 6, 5, 4, 9], row: true });
    expect(row.matrix).toHaveLength(12);
  });

  test("check_counterpoint flags parallel fifths", async () => {
    const r = await call("check_counterpoint", { upper: ["C5", "D5"], lower: ["F4", "G4"] });
    expect(r.clean).toBe(false);
    expect(r.issues[0].type).toBe("parallel-fifths");
  });

  test("rhythm: euclidean patterns and meter grouping", async () => {
    expect((await call("rhythm", { steps: 8, hits: 3 })).pattern).toBe("x..x..x.");
    expect((await call("rhythm", { meter: "7/8" })).grouping).toEqual([3, 2, 2]);
  });
});

describe("local server", () => {
  let local: Client;
  let dir: string;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "mtjs-mcp-"));
    local = await connect({
      local: true,
      readFile: async (p) => new Uint8Array(await readFile(p)),
      writeFile: async (p, bytes) => {
        await Bun.write(p, bytes);
        return p;
      },
    });
  });

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  test("adds audio tools and file paths", async () => {
    const { tools } = await local.listTools();
    const names = tools.map((t) => t.name);
    expect(names).toContain("analyze_audio");
    expect(names).toContain("render_audio");
    const backing = tools.find((t) => t.name === "create_backing_track");
    expect(Object.keys(backing?.inputSchema.properties ?? {})).toContain("outputPath");
  });

  test("saves a backing track and renders and analyzes audio", async () => {
    const midiPath = join(dir, "track.mid");
    const saved = (await local.callTool({
      name: "create_backing_track",
      arguments: { chords: "C | G", outputPath: midiPath },
    })) as Json;
    expect(saved.structuredContent.savedTo).toBe(midiPath);
    expect(parseMidi(new Uint8Array(await readFile(midiPath))).tracks.length).toBeGreaterThan(1);

    const wavPath = join(dir, "idea.wav");
    const rendered = (await local.callTool({
      name: "render_audio",
      arguments: { outputPath: wavPath, chords: "C | C | F | G", bpm: 120 },
    })) as Json;
    expect(rendered.isError).toBeFalsy();
    const analyzed = (await local.callTool({
      name: "analyze_audio",
      arguments: { path: wavPath, analyses: ["key", "chords", "tempo", "tuning"] },
    })) as Json;
    expect(analyzed.isError).toBeFalsy();
    const keys = analyzed.structuredContent.key.map((k: Json) => k.key);
    expect(keys.slice(0, 2)).toContain("C major");
    const chords = analyzed.structuredContent.chords.map((c: Json) => c.chord);
    expect(chords).toContain("C");
    expect(chords).toContain("F");
    // The built-in synth plays at A = 440.
    expect(analyzed.structuredContent.tuning.a4).toBeCloseTo(440, 0);
    expect(Math.abs(analyzed.structuredContent.tuning.centsFrom440)).toBeLessThan(5);
  }, 60000);

  // Before MusicTheoryJS 3.4.0, trackBeats dropped beats near the edges of a
  // recording, so the opening C and closing G of this render went missing.
  test("analyze_audio finds the first and last chords of a recording", async () => {
    const wavPath = join(dir, "edges.wav");
    await local.callTool({
      name: "render_audio",
      arguments: { outputPath: wavPath, chords: "C | C | F | G", bpm: 120 },
    });
    const analyzed = (await local.callTool({
      name: "analyze_audio",
      arguments: { path: wavPath, analyses: ["chords"] },
    })) as Json;
    const chords = analyzed.structuredContent.chords.map((c: Json) => c.chord).filter((c: string) => c !== "N.C.");
    expect(chords[0]).toBe("C");
    expect(chords.at(-1)).toBe("G");
  }, 60000);
});

describe("chart key detection", () => {
  const cases: [string, string][] = [
    ["G | D | Em | C", "G major"],
    ["C | G | Am | F", "C major"],
    ["Cmaj7 | A7 | Dm7 | G7", "C major"],
    ["Dm7 | G7 | Cmaj7", "C major"],
    ["Am | F | C | G", "A minor"],
    ["Am | Dm | E7 | Am", "A minor"],
    ["Em | C | G | D", "E minor"],
    ["F | Bb | C7 | F", "F major"],
    ["Bbmaj7 | Gm7 | Cm7 | F7", "Bb major"],
    ["D | A/C# | Bm | G", "D major"],
    ["Cm | Ab | Eb | Bb", "C minor"],
  ];
  for (const [chart, expected] of cases) {
    test(`${chart} → ${expected}`, async () => {
      expect((await call("analyze_progression", { chords: chart })).key).toBe(expected);
    });
  }
});

describe("file analysis reads the key from the chords", () => {
  test("analyze_midi names I–vi–ii–V in its own key, not the dominant", async () => {
    for (const tonic of ["C", "Eb", "A", "Bb"]) {
      const key = Key.from(`${tonic} major`);
      const chords = ["I", "vi", "ii", "V", "I", "vi", "ii", "V"].map((r) => romanToChord(r, key));
      const stream = mergeStreams(
        compChords(chords, { beatsPerChord: 4 }),
        bassline(chords, { style: "roots", beatsPerChord: 4 }),
      );
      const r = await call("analyze_midi", { base64: toBase64(writeMidi(sequenceToMidi(stream, { bpm: 100 }))) });
      expect(r.analysis.key).toBe(key.toString());
      expect(r.analysis.chords.slice(0, 4).map((c: Json) => c.roman)).toEqual(["I", "vi", "ii", "V"]);
    }
  });
});

describe("identify_chord with bare note names", () => {
  test("stacks them upward in the order given, so the first is the bass", async () => {
    expect((await call("identify_chord", { notes: ["E", "G", "C"] })).best).toBe("C/E");
    expect((await call("identify_chord", { notes: ["G", "B", "D", "F"] })).best).toBe("G7");
    expect((await call("identify_chord", { notes: ["C", "E", "G", "A"] })).best).toBe("C6");
    expect((await call("identify_chord", { notes: ["A", "C", "E", "G"] })).best).toBe("Am7");
  });

  test("leaves notes with octaves and MIDI numbers as given", async () => {
    expect((await call("identify_chord", { notes: ["C5", "E4", "G4"] })).best).toBe("C/E");
    expect((await call("identify_chord", { notes: [64, 67, 72] })).best).toBe("C/E");
  });
});
