import { describe, expect, test } from "bun:test";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const PLUGIN = join(ROOT, "plugin");
const read = (path: string) => Bun.file(join(ROOT, path)).text();

/** Every file under a directory, relative to it. */
function files(dir: string, base = dir): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? files(full, base) : [full.slice(base.length + 1)];
  });
}

describe("plugin", () => {
  test("manifest has the fields the directory checks, with valid names and URLs", async () => {
    const manifest = JSON.parse(await read("plugin/.claude-plugin/plugin.json"));
    expect(manifest.name).toMatch(/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/);
    expect(manifest.name).not.toMatch(/^(claude|anthropic|anthropics|cc-plugin)-/);
    for (const field of ["version", "description", "license", "icon"]) expect(manifest[field]).toBeTruthy();
    expect(manifest.author?.name).toBeTruthy();
    for (const field of ["homepage", "documentationUrl", "supportUrl", "privacyPolicyUrl"]) {
      expect(manifest[field]).toMatch(/^https:\/\//);
    }
    expect(await Bun.file(join(PLUGIN, manifest.icon)).exists()).toBe(true);
  });

  test("the MCP server is the production URL, the same one the connector listing uses", async () => {
    const mcp = JSON.parse(await read("plugin/.mcp.json"));
    const servers = Object.values(mcp.mcpServers) as { type: string; url: string }[];
    expect(servers).toEqual([{ type: "http", url: "https://mcp.musictheoryjs.com/mcp" }]);
  });

  test("the skill matches the installed musictheoryjs package (run `bun run sync:plugin`)", async () => {
    const shipped = await read("node_modules/musictheoryjs/skills/musictheoryjs/SKILL.md");
    const copy = await read("plugin/skills/musictheoryjs/SKILL.md");
    expect(copy).toBe(shipped);
    const front = copy.split("---")[1] ?? "";
    const name = /^name:\s*(.+)$/m.exec(front)?.[1]?.trim();
    const description = /^description:\s*(.+)$/m.exec(front)?.[1]?.trim() ?? "";
    expect(name).toBe("musictheoryjs");
    expect(description.length).toBeGreaterThan(20);
    expect(description.length).toBeLessThanOrEqual(1024);
  });

  test("README has at least 40 words outside code blocks; LICENSE is present", async () => {
    const readme = (await read("plugin/README.md")).replace(/```[\s\S]*?```/g, "");
    expect(readme.split(/\s+/).filter(Boolean).length).toBeGreaterThanOrEqual(40);
    expect(await read("plugin/LICENSE")).toContain("MIT License");
  });

  test("only text files and images, each small, and no OS junk files", () => {
    const list = files(PLUGIN);
    expect(list.length).toBeLessThan(512);
    for (const file of list) {
      expect(file).not.toMatch(/(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini|__MACOSX)/);
      const size = statSync(join(PLUGIN, file)).size;
      if (/\.(png|jpe?g|gif|webp|svg)$/.test(file)) expect(size).toBeLessThan(5 * 1024 * 1024);
      else expect(size).toBeLessThan(256 * 1024);
    }
  });

  test("marketplace lists the plugin from ./plugin under the same name", async () => {
    const market = JSON.parse(await read(".claude-plugin/marketplace.json"));
    const manifest = JSON.parse(await read("plugin/.claude-plugin/plugin.json"));
    expect(market.owner?.name).toBeTruthy();
    expect(market.plugins).toEqual([expect.objectContaining({ name: manifest.name, source: "./plugin" })]);
  });
});
