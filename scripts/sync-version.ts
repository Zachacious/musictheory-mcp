/** Keeps src/version.ts in step with package.json; runs from `bun run version`. */
const ROOT = new URL("..", import.meta.url).pathname;
const pkg = (await Bun.file(`${ROOT}package.json`).json()) as { version: string };
await Bun.write(
  `${ROOT}src/version.ts`,
  `/** Kept in step with package.json; test/server.test.ts fails if they drift. */\nexport const VERSION = "${pkg.version}";\n`,
);
console.log(`VERSION → ${pkg.version}`);
