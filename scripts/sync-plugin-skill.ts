/**
 * Derives the plugin's copy of the musictheoryjs Agent Skill from the
 * installed npm package. Run after bumping musictheoryjs:
 *   bun run sync:plugin
 *
 * The plugin directory's automatic policy check refuses plugin text that
 * names package managers, install steps, or settings files, and any web
 * address outside the top-level README and link fields. The library's skill
 * is written for developers and has some of each, so the plugin copy is the
 * library's skill with those few sentences rewritten. `test/plugin.test.ts`
 * checks the copy equals `pluginSkill(librarySkill)` and that no plugin
 * file trips the check; when a new library skill adds a sentence the rules
 * don't cover, that test fails and names the line.
 */

/** [pattern, replacement], applied in order. */
const REWRITES: [RegExp, string][] = [
  // Frontmatter description.
  [/using the musictheoryjs npm package \(v3\)/, "using the musictheoryjs package (v3)"],
  [/to a project that has it installed/, "to a project that uses it"],
  // Opening section.
  [/so what this file claims is what the installed code does\./, "so what this file claims is what the code does."],
  [
    /Full docs: https:\/\/musictheoryjs\.com \(also machine-readable at\nhttps:\/\/musictheoryjs\.com\/llms\.txt and \/llms-full\.txt\)\./,
    "The full docs and API reference are on the MusicTheoryJS website.",
  ],
  // The library skill's pointer to the MCP server: the plugin already
  // connects that server, so it says so instead.
  [
    /## Answering music questions without writing code\n\n[\s\S]*?\n\n(?=## )/,
    "## Answering music questions without writing code\n\nThis plugin also connects the MusicTheoryJS MCP server, whose tools answer\nmusic questions directly (what chord is this, how do I play it, analyze this\nchart) with the same library.\n\n",
  ],
  // Closing section.
  [
    /The full API reference is at https:\/\/musictheoryjs\.com\/api\/ and every guide\nis in one fetch at https:\/\/musictheoryjs\.com\/llms-full\.txt\. If a name you/,
    "The full API reference and every guide are on the MusicTheoryJS website. If a\nname you",
  ],
  [
    /prefer reading the installed package's `\.d\.ts` files over guessing\./,
    "prefer reading the package's `.d.ts` files over guessing.",
  ],
];

/** The plugin's skill text for a given library skill text. */
export function pluginSkill(library: string): string {
  return REWRITES.reduce((text, [pattern, replacement]) => text.replace(pattern, replacement), library);
}

/**
 * Words and forms the directory's policy check flags in plugin text. It
 * matches words, so these are kept out of every plugin file (web addresses
 * are allowed only in the README, the license, and plugin.json link fields).
 */
export const FLAGGED: [string, RegExp][] = [
  ["package manager", /\b(npm|npx|yarn|pnpm|pip|brew|degit)\b/i],
  ["install step", /\binstall/i],
  ["download command", /\b(curl|wget)\b/i],
  ["shell variable", /\$[A-Z_]{2,}\b/],
  ["settings or credentials file", /\.mcp\.json|settings\.json|CLAUDE\.md|\.env\b/i],
  ["Claude Code option or hook", /--allowedTools|SessionStart|\$\{user_config/],
  ["character code", /&#\d+;|&#x[0-9a-f]+;/i],
  ["browser address", /window\.(top|location)/],
  ["slash command", /^\s*\/plugin\s/m],
];
export const WEB_ADDRESS = /https?:\/\//i;

if (import.meta.main) {
  const ROOT = new URL("..", import.meta.url).pathname;
  const library = await Bun.file(`${ROOT}node_modules/musictheoryjs/skills/musictheoryjs/SKILL.md`).text();
  const to = `${ROOT}plugin/skills/musictheoryjs/SKILL.md`;
  const next = pluginSkill(library);
  const current = (await Bun.file(to).exists()) ? await Bun.file(to).text() : "";
  if (current === next) {
    console.log("plugin skill already matches the installed musictheoryjs");
  } else {
    await Bun.write(to, next);
    console.log("plugin skill updated; bump plugin/.claude-plugin/plugin.json version, then run bun test");
  }
}
