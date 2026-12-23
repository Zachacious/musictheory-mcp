/**
 * Checks the directory listing copy against the portal's character limits:
 *   bun run scripts/listing-check.ts
 */
const text = await Bun.file(new URL("../listing/claude-directory.md", import.meta.url)).text();

/** The quoted block after a "**Label** (max N):" line. */
function field(label: string): string {
  const start = text.indexOf(`**${label}**`);
  if (start < 0) throw new Error(`no "${label}" field`);
  const lines = text.slice(start).split("\n").slice(1);
  const quoted: string[] = [];
  for (const line of lines) {
    if (line.startsWith(">")) quoted.push(line.replace(/^> ?/, ""));
    else if (quoted.length && line.trim() !== "") break;
  }
  return quoted
    .join("\n")
    .replace(/\n{2,}/g, "\n\n")
    .trim();
}

const limits: [string, number][] = [
  ["Server name", 100],
  ["One-liner", 200],
  ["Description", 2000],
];
let over = false;
for (const [label, max] of limits) {
  const n = [...field(label)].length;
  console.log(`${label.padEnd(12)} ${String(n).padStart(4)} / ${max}${n > max ? "  OVER" : ""}`);
  if (n > max) over = true;
}
process.exit(over ? 1 : 0);
