# Roadmap to launch

The goal: a music theory MCP server that assistants reach for whenever music
comes up. It should give correct answers from a tested library, run hosted
for free, and work locally with audio and files. It also brings people to
MusicTheoryJS.

Status key: [x] done, [ ] to do.

## Phase 1: Server (done)

- [x] One server factory for both transports (`src/server.ts`), with tools
      grouped by area in `src/tools/`.
- [x] **Local server**: `npx musictheoryjs-mcp`, stdio, MCP SDK v2. It
      reads and writes local files and adds the audio tools.
- [x] **Remote server**: a stateless Cloudflare Worker using
      `createMcpHandler`, with no Durable Object, session or storage. It
      runs on the free plan and also serves a landing page at `/` and a
      health check at `/health`.
- [x] 25 tools, plus 2 local-only:
  - notes, intervals and transposition
  - chord info, identification, voicing and reharmonization
  - scales and scale search, keys and key detection
  - progression analysis, building and next-chord suggestions
  - chord shapes, capo suggestions and tab
  - MIDI backing tracks and MusicXML/ABC writing
  - MIDI and notation reading
  - tunings, set theory, counterpoint and rhythm
  - local only: audio analysis and audio rendering
- [x] 7 reference resources, including a tool guide written for models, and
      3 prompts.
- [x] Input caps on every tool. The library's own error messages come back
      as tool errors, without stack traces.
- [x] Chart key detection that scores each candidate key by chord function,
      so it isn't fooled by pooled chord tones (tested on 11 common charts).
- [x] Per-isolate caches for the expensive fretboard searches.
- [x] Tests:
  - all 50 run through a real MCP client, and assert on musical results
  - a Node stdio check of the built package
  - an HTTP smoke test against `wrangler dev` or production
  - a CPU estimate script
- [x] CI covering lint, typecheck, tests, the stdio check and a dry-run
      Worker build. Releases use changesets, with npm trusted publishing and
      a Worker deploy on each release.

## Phase 2: Library fixes (MusicTheoryJS 3.4.0)

Found while building the server. They were library bugs, so they were fixed
there, in the 3.4.0 release. The server needs `^3.4.0`: it uses
`detectProgressionKey`, which 3.3.0 doesn't have.

- [x] **`trackBeats` dropped beats at the edges of a recording**, so
      `detectAudioChords` lost the first and last chords. The server's
      `test.todo` is now a real test.
- [x] **`chordFunction` labelled a minor sixth chord `iv6`**, which in
      Roman numeral analysis means a first-inversion iv. It now agrees with
      `chordToRoman` (`ivm6`).
- [x] **`chordShapes` and `suggestCapo` speed**: about 3.5× and 4× faster.
- [x] **`analyzeHarmony` was quadratic**: 8,000 notes took about 850 ms;
      they now take about 15 ms. The remote server still windows the chord
      timeline (`summarizeStream` in `src/tools/files.ts`), because 15 ms is
      more than a Free-plan request gets.
- [x] **Chart key detection moved into the library** as
      `detectProgressionKey`. `analyze_progression` and `detect_key` use it.
      `detect_key` used to pool chord tones, which reads `C D7 G C` as G
      major.
- [x] `detectProgressionKey` skips `"N.C."` the way `parseProgression` does,
      instead of throwing.

### After 3.4.0 is published

1. `bun add musictheoryjs@^3.4.0` (updates `package.json` and `bun.lock`).
2. `bun run lint && bun run typecheck && bun test && bun run fuzz`.
3. Ship the server (DEPLOY.md). Until then, CI fails at typecheck: the
   code imports `detectProgressionKey`, which the 3.3.0 in the lockfile
   doesn't have.

## Phase 3: Hardening

- [x] Fuzz sweep (`bun run fuzz`, in CI): 3,685 hostile calls across every
      tool, with no throws, no hangs, and nothing over 50 ms.
- [x] Worker HTTP tests (`test/worker.test.ts`): routing, health, landing
      page, and MCP over HTTP with and without a browser `Origin`.
- [x] Fixed: the hosted server rejected every browser-origin request (the
      SDK's localhost-only DNS-rebinding guard). It now allows any origin.
- [x] Fixed: long MIDI and notation files took seconds of CPU on the remote
      server. Chord analysis is now windowed there.
- [x] Fixed: `analyze_audio` reported its tuning as null (it read fields
      `estimateTuning` doesn't have), and `read_notation` left out the meter,
      plus the key and tempo for MusicXML. The casts that hid these are gone,
      so the library's types now check every field the server reads.
- [x] `tools/list` cost about 10 ms per request, because the SDK converts
      every Zod schema to JSON Schema each time. The conversions are now
      cached per isolate (`memoizeToolSchemas` in `src/server.ts`), so it
      costs about 1.6 ms. Building the server costs about 2 ms more.
- [ ] Test in real clients: Claude Code, Claude Desktop, claude.ai custom
      connectors, Cursor, VS Code and Windsurf, both hosted and local. Check
      that the embedded MIDI and MusicXML resources come through usefully in
      each one.
- [ ] **Tool-choice evals.** Write about 40 realistic questions ("what
      scale do I solo with over Am7 D7?") and check that a model picks the
      right tool and arguments. Tighten tool descriptions where it doesn't.
- [ ] Rate limiting: the zone's one free WAF rate-limiting rule
      (cloudflare-setup.yml, DEPLOY.md §2).
- [ ] Production CPU check: run the smoke test against production, read the
      CPU times in Workers metrics, and confirm no tool regularly goes over
      10 ms. If one does, cap its input lower on the remote server or move
      to Workers Paid.
- [ ] A pass with the MCP Inspector against both transports.
- [ ] Response-size review: keep large outputs (MIDI analysis, long
      timelines) within sensible token budgets.

## Phase 4: Docs

- [x] A guide page at **musictheoryjs.com/guides/mcp/**: setup for each
      client, the tool list, example conversations and privacy notes.
      `package.json`, the landing page and the server info already link
      there.
- [x] Link the MCP from the library README, the docs landing page and the
      AI assistants guide. (Not yet: the Agent Skill.)
- [ ] A short demo: one GIF or video of an assistant writing a backing
      track and tab.

## Phase 5: Release

- [x] Hosted server live at mcp.musictheoryjs.com: Worker deployed, Bot Fight
      Mode off, rate limit set, production smoke-tested (DEPLOY.md §1–2).
- [x] npm: 0.1.0 by hand, 0.1.1 from CI with trusted publishing
      (DEPLOY.md §3).
- [x] Listed in the official MCP Registry as
      io.github.Zachacious/musictheory-mcp (DEPLOY.md §4).
- [ ] Submission to the major MCP directories, and PRs to the curated MCP
      server lists.

## Phase 6: Launch

- [ ] A launch kit with copy for each channel, using the plan from the
      promotion discussion:
  - a Show HN post and first comment
  - newsletter submissions
  - directory blurbs
  - an article on how an assistant does music theory with tools
- [ ] Announce on the library's What's new page and in the README, through
      a changeset in the library repo.

## After launch

- [ ] **Interactive UI in clients that support it:** chord diagrams, tab
      and sheet music rendered inline instead of returned as text.
- [ ] Audio on the hosted server, if there's demand. It would need a paid
      plan or a different host, because analysis uses seconds of CPU.
- [ ] More grooves and comping styles for backing tracks (from the
      library's sequence module).

## Not planned

- **A CLI.** The MCP server and the library cover it.
- **Accounts, OAuth or stored data.** The hosted server stays anonymous and
  stateless.
