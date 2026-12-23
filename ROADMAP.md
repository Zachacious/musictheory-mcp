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

## Phase 2: Library fixes (MusicTheoryJS 3.3.1)

Found while building the server. They are library bugs, so they get fixed
there, and the server picks them up through its `^3.3.0` dependency.

- [ ] **`trackBeats` drops beats at the edges of a recording.** On an
      8-second clip it returns beats only from 2 s to 6 s. `detectAudioChords`
      only labels the spans between beats, so the first and last chords go
      missing. The server has a `test.todo` for this.
- [ ] **`chordFunction` labels a minor sixth chord `iv6`.** In Roman
      numeral analysis `iv6` means a first-inversion iv chord, and
      `chordToRoman` already prints `ivm6` for the same chord. Make the two
      agree.
- [ ] **`chordShapes` and `suggestCapo` speed.** Shapes take 1–13 ms per
      chord and a four-chord capo search about 40 ms. That's the slowest part
      of the library and the most likely to exceed the free plan's 10 ms CPU
      limit. Aim for under 1 ms per chord.
- [ ] Consider moving the server's chart key detection into the library
      (`detectProgressionKey`), since every analysis app needs it.

## Phase 3: Hardening

- [ ] Test in real clients: Claude Code, Claude Desktop, claude.ai custom
      connectors, Cursor, VS Code and Windsurf, both hosted and local. Check
      that the embedded MIDI and MusicXML resources come through usefully in
      each one.
- [ ] **Tool-choice evals.** Write about 40 realistic questions ("what
      scale do I solo with over Am7 D7?") and check that a model picks the
      right tool and arguments. Tighten tool descriptions where it doesn't.
- [ ] Rate limiting on the Worker, using the Workers Rate Limiting binding
      or a WAF rule, so one client can't use up the free daily requests.
- [ ] Production CPU check: run the smoke test against production, read the
      CPU times in Workers metrics, and confirm no tool regularly goes over
      10 ms. If one does, cap its input lower on the remote server or move
      to Workers Paid.
- [ ] A pass with the MCP Inspector against both transports.
- [ ] Response-size review: keep large outputs (MIDI analysis, long
      timelines) within sensible token budgets.

## Phase 4: Docs

- [ ] A guide page at **musictheoryjs.com/guides/mcp/**: setup for each
      client, the tool list, example conversations and privacy notes.
      `package.json`, the landing page and the server info already link
      there.
- [ ] Link the MCP from the library README, the docs landing page and the
      Agent Skill.
- [ ] A short demo: one GIF or video of an assistant writing a backing
      track and tab.

## Phase 5: Release

- [ ] First Worker deploy, then smoke-test production (DEPLOY.md §1).
- [ ] GitHub secrets for deploys (DEPLOY.md §2).
- [ ] First npm publish by hand, then set up trusted publishing
      (DEPLOY.md §3).
- [ ] Listing in the official MCP Registry (DEPLOY.md §4).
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
