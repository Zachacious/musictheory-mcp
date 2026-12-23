/**
 * Keeps src/version.ts and server.json (the MCP Registry listing) in step with
 * package.json; runs from `bun run version`.
 */
const ROOT = new URL("..", import.meta.url).pathname;
const pkg = (await Bun.file(`${ROOT}package.json`).json()) as { version: string };
await Bun.write(
  `${ROOT}src/version.ts`,
  `/** Kept in step with package.json; test/server.test.ts fails if they drift. */\nexport const VERSION = "${pkg.version}";\n`,
);
const server = await Bun.file(`${ROOT}server.json`).json();
server.version = pkg.version;
for (const p of server.packages ?? []) if (p.registryType === "npm") p.version = pkg.version;
await Bun.write(`${ROOT}server.json`, `${JSON.stringify(server, null, 2)}\n`);
console.log(`VERSION → ${pkg.version}`);
