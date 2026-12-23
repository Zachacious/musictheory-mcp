# Claude plugin directory submission

**Status: submitted** (December 2026), listing:
https://claude.ai/customize/plugins/id/dd7c300b-e70e-4946-8f0c-0c1fc2386507%40anthropic-plugin-directory

Once it's live, add the listing link to `plugin/README.md` (and bump the
plugin `version`), and connect the Claude GitHub App on the plugin's page so
pushes reach the directory in minutes. Don't push changes to `plugin/` while
the first version is in review.

For the `plugin/` folder in this repo. Submit at
https://claude.ai/directory/manage → **Submit new** → **Plugin bundle**.

The steps follow Anthropic's plugin docs (claude.com/docs/plugins/submit).
The live connector form turned out to differ from its docs, so if a screen
here doesn't match what you see, work from the screen.

## Before you submit

1. Commit and push the `plugin/` folder and `.claude-plugin/marketplace.json`
   to `main`. The directory reads the plugin from GitHub, so it must be
   pushed (the repo is already public).
2. Run `bun run validate:plugin`. It runs Claude Code's own directory checks
   (`claude plugin validate --profile directory`) and the strict checks; all
   must say **Validation passed**.
3. Run `bun test` (includes `test/plugin.test.ts`) and
   `bun run check:prod` (every tool on the live server).

## 1. Source

- **Repository:** `Zachacious/musictheory-mcp`
- **Plugin path:** `plugin`
- **Branch or tag:** leave empty (follows the default branch, `main`)
- Click **Validate**. Expect no blocking findings: the local directory
  profile reports none.

## 2. Listing details

Read from `plugin/.claude-plugin/plugin.json` and `plugin/README.md`:

- **Name:** `musictheoryjs` (shown as **MusicTheoryJS**)
- **Description:** "Music theory for Claude: the MusicTheoryJS MCP server
  (chord names, harmony analysis, guitar shapes and tab, MIDI backing tracks,
  sheet music) plus an Agent Skill that teaches Claude to write correct code
  with the musictheoryjs library."
- **Icon, documentation, support, privacy policy:** from plugin.json
  (`./icon.png`, the MCP guide, GitHub issues, musictheoryjs.com/privacy/).

If the portal says the name is taken (the connector listing may already
hold it), change `name` in both `plugin/.claude-plugin/plugin.json` and
`.claude-plugin/marketplace.json` to `musictheoryjs-plugin`, push, and
re-validate.

## 3. Data handling

- **Reads or stores personal data:** No. The plugin itself contains no code;
  its MCP server receives only tool arguments and stores nothing.
- **Sends data to services it doesn't declare:** No. The only service is
  the declared MCP server, `https://mcp.musictheoryjs.com/mcp`.
- **Retention:** nothing is retained by the plugin; the server's request
  logs (no bodies) are kept up to 7 days by Cloudflare, per
  https://musictheoryjs.com/privacy/.
- **Made for people under 18:** No (it's general-purpose, not directed at
  children).

## 4. Compliance

- **Contact email:** your email.
- Tick all four acknowledgements.

## 5. Review and submit

- **How new versions reach the directory:** **GitHub push webhook** (the
  default). Bump `version` in `plugin/.claude-plugin/plugin.json` whenever
  the plugin changes, or users stay on the old version.
- **Auto-publish:** your choice. Off means you click Publish after each
  approval; on publishes approved updates automatically.
- Click **Submit for review**.

## 6. Pair it with the connector

The connector and the plugin come from the same organization and point at
the same server URL, so the portal lets you pair the two listings. Do that
when it offers it, so people who install both see one set of tools.

## Keeping it current

When the library releases a new version: `bun add musictheoryjs@latest`,
`bun run sync:plugin`, bump the plugin `version`, run
`bun run validate:plugin && bun test`, then commit and push.
