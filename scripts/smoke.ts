/**
 * End-to-end check against a running server over Streamable HTTP:
 *   bun run scripts/smoke.ts http://localhost:8787/mcp
 *   bun run scripts/smoke.ts https://mcp.musictheoryjs.com/mcp
 * Lists the tools and calls a few, printing timings. Exits 1 on any failure.
 */
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

const url = process.argv[2] ?? "http://localhost:8787/mcp";
const client = new Client({ name: "smoke", version: "1.0.0" });
await client.connect(new StreamableHTTPClientTransport(new URL(url)));

const { tools } = await client.listTools();
console.log(`${tools.length} tools at ${url}`);

// biome-ignore lint/suspicious/noExplicitAny: tool results are JSON
type Json = any;
const calls: [string, Record<string, unknown>, (r: Json) => boolean][] = [
  ["identify_chord", { notes: ["E4", "G4", "C5"] }, (r) => r.best === "C/E"],
  ["chord_info", { symbols: ["F#m7b5"], key: "E minor" }, (r) => r.chords[0].notes.length === 4],
  ["analyze_progression", { chords: "Cmaj7 | A7 | Dm7 | G7" }, (r) => r.key === "C major"],
  ["chord_shapes", { chords: ["Bm"] }, (r) => r.chords[0].shapes[0].frets === "x24432"],
  ["create_backing_track", { chords: "Dm7 | G7 | Cmaj7 | Cmaj7", groove: "swing", repeat: 4 }, (r) => r.bars === 16],
];
let failed = 0;
for (const [name, args, check] of calls) {
  const t = performance.now();
  const result: Json = await client.callTool({ name, arguments: args });
  const ms = (performance.now() - t).toFixed(0);
  const good = !result.isError && check(result.structuredContent);
  if (!good) failed++;
  console.log(
    `${good ? "ok  " : "FAIL"} ${name} ${ms} ms${good ? "" : ` ${JSON.stringify(result.content?.[0]).slice(0, 300)}`}`,
  );
}
await client.close();
process.exit(failed ? 1 : 0);
