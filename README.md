<p align="center">
  <a href="https://musictheoryjs.com"><img src="https://musictheoryjs.com/og.jpg" width="720" alt="MusicTheoryJS" /></a>
</p>

<h1 align="center">MusicTheoryJS MCP server</h1>

<p align="center">
  <a href="https://www.npmjs.com/package/musictheoryjs-mcp"><img src="https://img.shields.io/npm/v/musictheoryjs-mcp.svg?color=6d28d9" alt="npm" /></a>
  <a href="https://github.com/Zachacious/musictheory-mcp/actions/workflows/ci.yml"><img src="https://github.com/Zachacious/musictheory-mcp/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://mcp.musictheoryjs.com"><img src="https://img.shields.io/website?url=https%3A%2F%2Fmcp.musictheoryjs.com%2Fhealth&label=hosted%20server&up_message=online&down_message=offline" alt="hosted server status" /></a>
  <a href="https://registry.modelcontextprotocol.io/v0/servers?search=io.github.Zachacious/musictheory-mcp"><img src="https://img.shields.io/badge/MCP%20Registry-listed-6d28d9" alt="listed in the MCP Registry" /></a>
  <a href="https://musictheoryjs.com"><img src="https://img.shields.io/npm/v/musictheoryjs.svg?label=MusicTheoryJS&color=6d28d9" alt="built on MusicTheoryJS" /></a>
  <img src="https://img.shields.io/badge/tests-69%20passing-brightgreen" alt="69 tests passing" />
  <img src="https://img.shields.io/node/v/musictheoryjs-mcp.svg?color=lightgrey" alt="Node version" />
  <a href="LICENSE"><img src="https://img.shields.io/npm/l/musictheoryjs-mcp.svg?color=lightgrey" alt="MIT license" /></a>
</p>

<p align="center"><b>Real music theory for Claude, Cursor, VS Code, and any MCP client.</b></p>

> **Built on [MusicTheoryJS](https://musictheoryjs.com)**, the music theory
> library for JavaScript and TypeScript. Every answer this server gives comes
> from that library and its 2,300 tests. If you're writing code rather than
> chatting, use the library directly:
> [docs](https://musictheoryjs.com/guides/getting-started/) ·
> [GitHub](https://github.com/Zachacious/MusicTheoryJS) ·
> [npm](https://www.npmjs.com/package/musictheoryjs).

Ask a chat assistant to spell Bdim7 and there's a fair chance it says G#
where the answer is Ab. Language models are good at talking about music and
unreliable at working it out. This server gives them a real theory library
as tools, so the notes, chord names, Roman numerals, guitar shapes, and MIDI
files in the answer come from tested code instead of a guess.

- [Quick start](#quick-start)
- [Hosted or local](#hosted-or-local)
- [Connect your client](#connect-your-client)
- [Running locally](#running-locally)
- [What it can do](#what-it-can-do)
- [Things to ask](#things-to-ask)
- [Limits](#limits)
- [Privacy and security](#privacy-and-security)
- [Troubleshooting](#troubleshooting)
- [Develop](#develop)

## Quick start

**In claude.ai or Claude Desktop:** open the
[MusicTheoryJS listing](https://claude.ai/plugins/id/plugin_016chf1UEty2RfEyFDcjR25C) in Claude's
connector directory and click **Connect**. That's all; there's no sign-in.

**Anywhere else,** the hosted server needs no install, account, or key:

```
https://mcp.musictheoryjs.com/mcp
```

In Claude Code:

```sh
claude mcp add --transport http musictheory https://mcp.musictheoryjs.com/mcp
```

Then ask something like *"What are the notes in F#m7b5, and what scales fit
over it?"* The assistant calls the tools on its own when a question needs
them, so you don't have to name them.

## Hosted or local

Both have the same 25 theory tools. Start with the hosted server, and switch
to local when you want the assistant to open your files or save what it makes.

| | Hosted | Local |
|---|---|---|
| Address | `https://mcp.musictheoryjs.com/mcp` | `npx -y musictheoryjs-mcp` |
| Transport | Streamable HTTP | stdio |
| Install | Nothing | Node.js 20 or later |
| Account or key | None | None |
| Files | Passed inline: MIDI as base64, notation as text | Also read and write files on your machine by path |
| Audio analysis | No | Yes: tempo, key, chords, tuning, sections, and melody of a WAV |
| Rendering audio | No | Yes: hear an idea as a WAV |
| Long MIDI and notation files | Key and chord timeline from the opening; pitch-count key candidates cover the whole piece | Everything analyzed |

## Connect your client

### Claude Code

```sh
# hosted
claude mcp add --transport http musictheory https://mcp.musictheoryjs.com/mcp
# local, with files and audio
claude mcp add musictheory -- npx -y musictheoryjs-mcp
```

Or install the [MusicTheoryJS plugin](https://claude.ai/customize/plugins/id/dd7c300b-e70e-4946-8f0c-0c1fc2386507%40anthropic-plugin-directory)
from Claude's plugin directory, which adds the hosted server together with
the `musictheoryjs` Agent Skill (a reference that keeps Claude on the
library's current API when it writes code with it). From Claude Code:

```
/plugin marketplace add Zachacious/musictheory-mcp
/plugin install musictheoryjs@musictheoryjs
```

Add `--scope user` to make it available in every project.

### Claude.ai and Claude Desktop

**Hosted:** open the [MusicTheoryJS listing](https://claude.ai/plugins/id/plugin_016chf1UEty2RfEyFDcjR25C)
in Claude's connector directory and click **Connect**, or search for
MusicTheoryJS in Claude's connectors. To add it by hand instead, open
**Customize → Connectors**, click **+ Add**, then **Add custom connector**,
and paste `https://mcp.musictheoryjs.com/mcp`. No sign-in is needed.

Servers added in Claude Code (including Claude Code in WSL) don't carry over
to Claude Desktop; each app keeps its own list.

**Local:** add this to `claude_desktop_config.json` (Settings → Developer →
Edit Config), then restart Claude Desktop:

```json
{
  "mcpServers": {
    "musictheory": { "command": "npx", "args": ["-y", "musictheoryjs-mcp"] }
  }
}
```

### VS Code

Run **Chat: Open Customizations**, go to **MCP Servers → Add Server**, and
choose **HTTP** (hosted) or **Command** (local). Or add it to `.mcp.json` in
your workspace:

```json
{
  "mcpServers": {
    "musictheory": { "type": "http", "url": "https://mcp.musictheoryjs.com/mcp" }
  }
}
```

For the local server, use
`{ "type": "stdio", "command": "npx", "args": ["-y", "musictheoryjs-mcp"] }`.

### Cursor, Windsurf, and other clients

Most clients take an `mcpServers` entry like the ones above: a `url` for the
hosted server, or a `command` and `args` for the local one. The file name and
a few key names differ between clients and change between releases, so check
your client's MCP docs for the exact form. Any client that supports remote
MCP servers over Streamable HTTP can use the hosted URL, and browser-based
clients work too, since the server accepts requests from any origin.

## Running locally

The local server is the npm package
[`musictheoryjs-mcp`](https://www.npmjs.com/package/musictheoryjs-mcp). It
speaks MCP over stdio, so your client starts it; you don't run it in a
terminal yourself.

**Requirements:** Node.js 20 or later. Check with `node --version`.

**With npx (recommended).** Point your client at `npx -y musictheoryjs-mcp`,
as in the examples above. npx downloads the package on first use and keeps it
cached, so later starts are quick. To pin a version, use
`musictheoryjs-mcp@0.1.1`.

**Installed globally.** If you'd rather not go through npx each time:

```sh
npm install -g musictheoryjs-mcp
```

Then use `musictheoryjs-mcp` as the command, with no arguments.

**From source.** To run your own changes:

```sh
git clone https://github.com/Zachacious/musictheory-mcp
cd musictheory-mcp
bun install && bun run build
```

Then point your client at `node /path/to/musictheory-mcp/dist/stdio.js`.

### Files and paths

The local server reads MIDI and WAV files by path, and `create_backing_track`,
`write_notation`, and `render_audio` save to a path with `outputPath`. Ask in
plain language: *"save it to ~/Desktop/groove.mid"*, *"what key is
~/Music/demo.wav in?"*.

- Absolute paths and paths starting with `~` (your home folder) work as
  written.
- Relative paths resolve against the folder the client started the server
  in. Claude Code uses your project folder. Desktop apps often start servers
  in `/`, so there the home folder is used instead.
- To choose the folder yourself, set `MUSICTHEORYJS_MCP_DIR`:

  ```json
  {
    "mcpServers": {
      "musictheory": {
        "command": "npx",
        "args": ["-y", "musictheoryjs-mcp"],
        "env": { "MUSICTHEORYJS_MCP_DIR": "~/Music/theory" }
      }
    }
  }
  ```

Results always give the absolute path that was read or written. Folders are
created as needed. `analyze_audio` reads WAV only; convert MP3s first, for
example with `ffmpeg -i song.mp3 song.wav`.

## What it can do

| Area | Tools |
|---|---|
| Notes and intervals | `note_info` (spelling, MIDI, frequency in any tuning, enharmonics, solfège, a tuner), `interval_info`, `transpose` |
| Chords | `chord_info` (notes, long names, scales to play, function in a key), `identify_chord` (notes to ranked chord names, slash chords, set-class names), `voice_chords`, `reharmonize` |
| Scales and keys | `scale_info` (92 scales with chords and modes), `find_scales`, `key_info`, `detect_key` (chords read by function, melodies by pitch profile) |
| Harmony | `analyze_progression` (Roman numerals, secondary and borrowed chords, cadences, Nashville numbers, key candidates), `build_progression`, `suggest_next_chords` |
| Guitar, bass, ukulele | `chord_shapes`, `suggest_capo`, `tab` |
| Making music | `create_backing_track` (chords, bass, drums, melody as a MIDI file; rock, pop, funk, ballad, bossa, swing, shuffle, and waltz grooves), `write_notation` (MusicXML or ABC with chord symbols, lyrics, and tab) |
| Reading music | `analyze_midi`, `read_notation` |
| Beyond 12 notes | `tuning` (EDOs, just intonation, maqamat, ragas, gamelan, your own cents or ratios), `set_theory`, `check_counterpoint`, `rhythm` |
| Local only | `analyze_audio`, `render_audio` |

The server also gives assistants:

- **Resources:** a usage guide written for models (`musictheory://guide`),
  and reference lists of chords, scales, tunings, progressions, instruments,
  and grooves.
- **Prompts:** `analyze-song`, `backing-track`, and `learn-chord`. In clients
  that show prompts, they're a quick way to start.

The full tool reference, with what each tool takes and returns, is on the
[MCP server guide](https://musictheoryjs.com/guides/mcp/) at musictheoryjs.com.

## Things to ask

- "What are the notes in F#m7b5, and what scales fit over it?"
- "What chord is E G C? What about C E G A in A minor?"
- "Analyze Cmaj7 | A7 | Dm7 | G7 | Fm6 | Cmaj7 and explain the Fm6."
- "What key is C D7 G C in?"
- "Give me guitar shapes for Bm7b5 and Eadd9, and a capo position for
  Eb Ab Bb Cm."
- "Make a swing backing track for ii7 V7 Imaj7 VI7 in Bb at 160 BPM, four
  times through."
- "Write this melody as MusicXML with the chord symbols above it and a
  guitar tab staff."
- "Tab out E D C D E E E in eighth notes."
- "What are the frequencies of a C major scale in 31-EDO?"
- "What key is this MIDI file in, and what are the chords?"
- (local) "Find the tempo, key, and chords of ~/Music/demo.wav."
- (local) "Make a bossa track for Dm7 G7 Cmaj7 and save it to
  ~/Desktop/bossa.mid."

## Limits

- **Input sizes are capped:** 512 notes, 128 chords, and 256 bars per
  request, MIDI files up to 512 KB, and notation up to 512 KB of text.
- **Long files on the hosted server:** `analyze_midi` and `read_notation`
  read the key from the chords of the opening and build the chord timeline
  from there (the first 96 chord changes, which is all a result shows). The
  pitch-count key candidates still cover the whole piece, and the result says
  how far the analysis went (`harmonyAnalyzedToBeat`). The local server
  analyzes everything.
- **Audio** analysis needs seconds of CPU, so it's only on the local server.
- **Rate limit:** the hosted server allows 100 requests per 10 seconds from
  one IP address, far more than an assistant uses.

## Privacy and security

**Hosted.** The server stores nothing you send. Each request starts a fresh
server, runs the tool, and returns. There's no database and no account.
Cloudflare logs each request's URL, headers (including your IP address), and
status for up to 7 days; it doesn't log request bodies, which is where tool
arguments travel. The server can't reach your files, and audio never goes to
it. Full details: [privacy policy](https://musictheoryjs.com/privacy/).

**Local.** Nothing leaves your machine. The server runs as you, so it can
read and write any file your user account can, but only when the assistant
calls a tool with a path. Most clients ask you to approve tool calls, so you
see each path before it's used. Theory tools never touch the file system.

The source is all here. Please report security problems privately, through
the repository's
[Security tab](https://github.com/Zachacious/musictheory-mcp/security/advisories/new),
rather than in a public issue.

## Troubleshooting

**The tools don't show up.** Restart the client after changing its config,
and check its MCP log or status view. In Claude Code, run `/mcp`.

**`npx` isn't found, or the local server won't start.** Desktop apps don't
always see the `PATH` your terminal uses. Give the full path to `npx` (find
it with `which npx`, or `where npx` on Windows). On Windows, if a client
can't start `npx` directly, use `"command": "cmd"` with
`"args": ["/c", "npx", "-y", "musictheoryjs-mcp"]`.

**"Node 20 or later" errors.** Upgrade Node.js. Some desktop apps pick up an
older Node than your terminal; the full path to a newer `npx` fixes that.

**Files aren't found or are saved somewhere odd.** Use absolute paths or
`~/…`, or set `MUSICTHEORYJS_MCP_DIR` ([Files and paths](#files-and-paths)).
Every result reports the absolute path it used.

**The first local start is slow.** npx is downloading the package. Later
starts use its cache.

**Something else.** Check the hosted server with
`curl https://mcp.musictheoryjs.com/health`, and open an
[issue](https://github.com/Zachacious/musictheory-mcp/issues) with what you
asked and what came back.

## Develop

```sh
bun install
bun test               # every tool, through a real MCP client
bun run dev            # the Worker at http://localhost:8787/mcp
bun run dev:stdio      # the local server over stdio
bun run inspect        # MCP Inspector against the local server
bun run smoke http://localhost:8787/mcp   # end-to-end over HTTP
bun run fuzz           # every tool against hostile input
```

`src/server.ts` builds the server for both transports. `src/stdio.ts` is
the npm bin and `src/worker.ts` is the Cloudflare Worker. Each tool group
lives in `src/tools/`. Theory belongs in
[MusicTheoryJS](https://github.com/Zachacious/MusicTheoryJS): when a tool
gives a wrong answer, the fix usually goes there, and this server picks it up
with the next library release.

- [DEPLOY.md](DEPLOY.md): releasing, the hosted Worker, npm, and the MCP
  Registry.
- [ROADMAP.md](ROADMAP.md): what's done and what's next.
- [CHANGELOG.md](CHANGELOG.md): what changed in each version.

Each change gets a changeset (`bunx changeset`). Merging the Version Packages
PR publishes to npm, deploys the Worker, and updates the MCP Registry
listing.

## License

[MIT](LICENSE). MusicTheoryJS itself is
[ISC](https://github.com/Zachacious/MusicTheoryJS/blob/master/LICENSE.txt).
