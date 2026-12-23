# MusicTheoryJS MCP server

An [MCP](https://modelcontextprotocol.io) server that lets AI assistants
answer music questions with a real theory library instead of guessing. Ask
Claude, Cursor, or any MCP client what chord E G C is, why a progression
works, how to play Bm7b5 on guitar, or for a bossa backing track in F, and
the answer comes from [MusicTheoryJS](https://musictheoryjs.com): correctly
spelled, checked, and backed by 2,000+ tests.

There are two ways to run it:

- **Hosted:** `https://mcp.musictheoryjs.com/mcp`. No install, no account.
- **Local:** `npx -y musictheoryjs-mcp`. Adds audio analysis and reading and
  writing files on your machine.

## Connect

### Claude Code

```sh
claude mcp add --transport http musictheory https://mcp.musictheoryjs.com/mcp
# or locally, with audio and file tools:
claude mcp add musictheory -- npx -y musictheoryjs-mcp
```

### Claude Desktop, Cursor, Windsurf, VS Code, and other clients

Most clients take a JSON entry. For the hosted server:

```json
{
  "mcpServers": {
    "musictheory": { "url": "https://mcp.musictheoryjs.com/mcp" }
  }
}
```

For the local server:

```json
{
  "mcpServers": {
    "musictheory": { "command": "npx", "args": ["-y", "musictheoryjs-mcp"] }
  }
}
```

In Claude.ai and Claude Desktop, open Customize → Connectors, click **+ Add**,
then **Add custom connector**, and paste the hosted URL.

## What it can do

| Area | Tools |
|---|---|
| Notes and intervals | `note_info` (spelling, MIDI, frequency in any tuning, enharmonics, solfège, a tuner), `interval_info`, `transpose` |
| Chords | `chord_info` (notes, long names, scales to play, function in a key), `identify_chord` (notes → ranked chord names, slash chords, set-class names), `voice_chords`, `reharmonize` |
| Scales and keys | `scale_info` (92 scales with chords and modes), `find_scales`, `key_info`, `detect_key` |
| Harmony | `analyze_progression` (Roman numerals, secondary and borrowed chords, cadences, Nashville numbers), `build_progression`, `suggest_next_chords` |
| Guitar, bass, ukulele | `chord_shapes`, `suggest_capo`, `tab` |
| Making music | `create_backing_track` (chords, bass, drums, melody → MIDI file), `write_notation` (MusicXML or ABC with chord symbols, lyrics, tab) |
| Reading music | `analyze_midi`, `read_notation` |
| Beyond 12 notes | `tuning` (EDOs, just intonation, maqamat, ragas, gamelan, custom), `set_theory`, `check_counterpoint`, `rhythm` |
| Local only | `analyze_audio` (tempo, key, chords, tuning, sections, melody of a WAV), `render_audio` |

It also serves reference resources (`musictheory://guide`, `chords`,
`scales`, `tunings`, `progressions`, `instruments`, `grooves`) and three
prompts: `analyze-song`, `backing-track`, and `learn-chord`.

## Things to ask

- "What are the notes in F#m7b5, and what scales fit over it?"
- "Analyze Cmaj7 | A7 | Dm7 | G7 | Fm6 | Cmaj7 and explain the Fm6."
- "Give me guitar shapes for Bm7b5 and Eadd9, and a capo position for
  Eb Ab Bb Cm."
- "Make a swing backing track for ii7 V7 Imaj7 VI7 in Bb at 160 BPM, four
  times through."
- "Write this melody as MusicXML with the chord symbols above it and a
  guitar tab staff."
- "What key is this MIDI file in, and what are the chords?"
- (local) "Find the tempo, key, and chords of ~/Music/demo.wav."

## Privacy

The hosted server keeps nothing: each request builds a fresh server, runs
the tool, and returns. There is no database, no account, and no logging of
tool arguments beyond Cloudflare's standard request metrics. Audio never
goes to the hosted server; audio tools exist only in the local one.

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
lives in `src/tools/`. See [ROADMAP.md](ROADMAP.md) for what's next and
[DEPLOY.md](DEPLOY.md) for releasing and hosting.

## License

MIT
