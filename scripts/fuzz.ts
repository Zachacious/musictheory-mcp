/**
 * Robustness sweep: every tool gets hostile and edge-case input. Each call must
 * return (a result or a tool error), never throw, never hang, and stay fast.
 *   bun run scripts/fuzz.ts
 */
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createServer } from "../src/server.js";

const server = createServer();
const [a, b] = InMemoryTransport.createLinkedPair();
const client = new Client({ name: "fuzz", version: "1" });
await Promise.all([server.connect(b), client.connect(a)]);
const { tools } = await client.listTools();

const junk: unknown[] = [
  "",
  " ",
  "H#9",
  "Xmaj99",
  "C".repeat(5000),
  "💩",
  "<script>",
  "null",
  -1,
  1e308,
  Number.NaN,
  128,
  3.5,
  null,
  true,
  [],
  {},
  [""],
  ["H"],
  Array(600).fill("C4"),
  Array(200).fill("Cmaj7"),
  "C | | | G",
  "ii7 V7 I",
  "C major",
  "Q minor",
  "w",
  "0/0",
  "4.",
  "999",
  "x".repeat(40),
];

// Build arguments per tool from its input schema: for each property try each junk value.
type Schema = { properties?: Record<string, { type?: string }>; required?: string[] };
let calls = 0,
  threw = 0,
  slow = 0;
const slowList: string[] = [];
for (const tool of tools) {
  const schema = tool.inputSchema as Schema;
  const props = Object.keys(schema.properties ?? {});
  const variants: Record<string, unknown>[] = [{}];
  for (const p of props) for (const j of junk) variants.push({ [p]: j });
  // all props set to plausible-but-wrong values at once
  for (const j of junk) variants.push(Object.fromEntries(props.map((p) => [p, j])));
  for (const args of variants) {
    calls++;
    const t = performance.now();
    try {
      const r = await Promise.race([
        client.callTool({ name: tool.name, arguments: args }),
        new Promise((_, rej) => setTimeout(() => rej(new Error("timeout 5s")), 5000)),
      ]);
      if (!r || typeof r !== "object") throw new Error("no result");
    } catch (e) {
      threw++;
      console.log(`THREW ${tool.name} ${JSON.stringify(args).slice(0, 120)}: ${(e as Error).message.slice(0, 200)}`);
    }
    const ms = performance.now() - t;
    if (ms > 50) {
      slow++;
      slowList.push(`${ms.toFixed(0)}ms ${tool.name} ${JSON.stringify(args).slice(0, 100)}`);
    }
  }
}
console.log(
  slowList
    .sort((x, y) => parseInt(y) - parseInt(x))
    .slice(0, 25)
    .join("\n"),
);
console.log(`${tools.length} tools, ${calls} calls, ${threw} threw, ${slow} over 50 ms`);
await client.close();
process.exit(threw ? 1 : 0);
