/**
 * Copies the musictheoryjs Agent Skill from the installed npm package into
 * the plugin, so the plugin always ships the skill of the library version
 * this repo depends on. Run after bumping musictheoryjs:
 *   bun run sync:plugin
 * test/plugin.test.ts fails if the copy drifts.
 */
const ROOT = new URL("..", import.meta.url).pathname;
const from = `${ROOT}node_modules/musictheoryjs/skills/musictheoryjs/SKILL.md`;
const to = `${ROOT}plugin/skills/musictheoryjs/SKILL.md`;
const text = await Bun.file(from).text();
const current = (await Bun.file(to).exists()) ? await Bun.file(to).text() : "";
if (current === text) {
  console.log("plugin skill already matches the installed musictheoryjs");
} else {
  await Bun.write(to, text);
  console.log("plugin skill updated from the installed musictheoryjs; bump plugin/.claude-plugin/plugin.json version");
}
