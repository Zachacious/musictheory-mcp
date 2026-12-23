/**
 * Rough per-request CPU cost, as the Worker pays it: a fresh server per
 * request, then one tool call. Workers Free allows 10 ms CPU per request.
 *   bun run scripts/cpu.ts
 */
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createServer } from "../src/server.js";

const CASES: [string, Record<string, unknown>][] = [
  ["identify_chord", { notes: ["C4", "E4", "G4", "A4"] }],
  ["chord_info", { symbols: ["F#m7b5", "G7alt", "C/E"], key: "C major" }],
  ["key_info", { key: "Eb major" }],
  ["analyze_progression", { chords: "Cmaj7 | A7 | Dm7 | G7 | Em7 | A7 | Dm7 | G7 | Cmaj7" }],
  ["build_progression", { key: "Bb major", progression: "ii7 V7 Imaj7 VI7 ii7 V7 Imaj7" }],
  ["voice_chords", { chords: ["Dm7", "G7", "Cmaj7", "A7", "Dm7", "G7", "Cmaj7", "Cmaj7"] }],
  ["chord_shapes", { chords: ["C", "G", "Am", "F", "Bm7b5", "E7"] }],
  ["suggest_capo", { chords: ["Eb", "Ab", "Bb", "Cm"] }],
  ["tab", { notes: ["E4", "D4", "C4", "D4", "E4", "E4", "E4", "D4", "D4", "D4", "E4", "G4", "G4"], durations: "8" }],
  ["scale_info", { scale: "C melodic minor", sevenths: true }],
  ["create_backing_track", { chords: "Dm7 | G7 | Cmaj7 | Cmaj7", groove: "swing", repeat: 8 }],
  ["create_backing_track", { chords: "C | G | Am | F", groove: "funk", repeat: 16 }],
];

async function once(name: string, args: Record<string, unknown>) {
  const t0 = performance.now();
  const server = createServer();
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "cpu", version: "1" });
  await Promise.all([server.connect(b), client.connect(a)]);
  const t1 = performance.now();
  await client.callTool({ name, arguments: args });
  const t2 = performance.now();
  await client.close();
  return [t1 - t0, t2 - t1] as const;
}

const median = (xs: number[]) => [...xs].sort((x, y) => x - y)[Math.floor(xs.length / 2)] ?? 0;
for (const [name, args] of CASES) {
  for (let i = 0; i < 5; i++) await once(name, args); // warm
  const setup: number[] = [];
  const call: number[] = [];
  for (let i = 0; i < 15; i++) {
    const [s, c] = await once(name, args);
    setup.push(s);
    call.push(c);
  }
  console.log(`${name.padEnd(22)} setup ${median(setup).toFixed(2)} ms  call ${median(call).toFixed(2)} ms`);
}
