/** The page served at https://mcp.musictheoryjs.com/ for people who open it in a browser. */
export const LANDING = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MusicTheoryJS MCP server</title>
<meta name="description" content="An MCP server that gives AI assistants real music theory: chords, scales, keys, harmony analysis, voicings, guitar tab, MIDI backing tracks, and sheet music.">
<link rel="icon" href="https://musictheoryjs.com/favicon.svg">
<style>
  :root { color-scheme: light dark; --fg:#0f172a; --muted:#475569; --bg:#fff; --card:#f8fafc; --line:#e2e8f0; --accent:#6d28d9; }
  @media (prefers-color-scheme: dark) { :root { --fg:#f1f5f9; --muted:#a9a3ba; --bg:#0b0a10; --card:#16131f; --line:#292435; --accent:#a78bfa; } }
  * { box-sizing: border-box; }
  body { margin:0; font: 16px/1.6 ui-sans-serif, system-ui, sans-serif; color:var(--fg); background:var(--bg); }
  main { max-width: 44rem; margin: 0 auto; padding: 4rem 1.25rem; }
  h1 { font-size: 2.25rem; line-height:1.15; margin:0 0 .75rem; letter-spacing:-.02em; }
  h2 { font-size: 1.125rem; margin: 2.5rem 0 .75rem; }
  p { color: var(--muted); margin: 0 0 1rem; }
  code, pre { font: 14px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; }
  pre { background: var(--card); border:1px solid var(--line); border-radius:.75rem; padding:1rem; overflow-x:auto; }
  .url { display:inline-block; padding:.5rem .875rem; border-radius:.625rem; background:var(--card); border:1px solid var(--line); }
  a { color: var(--accent); }
  ul { padding-left: 1.25rem; color: var(--muted); }
  li { margin: .25rem 0; }
</style>
</head>
<body>
<main>
  <h1>MusicTheoryJS for AI assistants</h1>
  <p>An MCP server that lets Claude, ChatGPT, Cursor, and other assistants work out music theory with a real library instead of guessing. It spells chords correctly, names chords from notes, analyzes progressions in a key, finds guitar shapes and tab, and writes MIDI backing tracks and sheet music.</p>
  <p class="url"><code>https://mcp.musictheoryjs.com/mcp</code></p>

  <h2>Connect</h2>
  <p>In claude.ai or Claude Desktop, it's in Claude's connector directory: open the <a href="https://claude.ai/plugins/id/plugin_016chf1UEty2RfEyFDcjR25C">MusicTheoryJS listing</a> and click <strong>Connect</strong>. No account or key needed.</p>
  <p>In any other client, add the address above as a remote MCP server (Streamable HTTP). In Claude Code:</p>
  <pre>claude mcp add --transport http musictheory https://mcp.musictheoryjs.com/mcp</pre>
  <p>Or run it on your own machine, which adds audio analysis and reading and writing local files:</p>
  <pre>npx -y musictheoryjs-mcp</pre>

  <h2>Things to ask</h2>
  <ul>
    <li>What are the notes in F#m7b5, and what scales fit over it?</li>
    <li>What chord is E G C, and what about C E G A in A minor?</li>
    <li>Analyze "Cmaj7 | A7 | Dm7 | G7 | Fm6 | Cmaj7" and explain the borrowed chords.</li>
    <li>Give me guitar shapes for Bm7b5 and Eadd9, and where to put a capo for Eb Ab Bb Cm.</li>
    <li>Make a bossa backing track in F for "ii7 V7 Imaj7 VI7" at 130 BPM.</li>
    <li>Write this melody as MusicXML with chord symbols and a tab staff.</li>
  </ul>

  <h2>More</h2>
  <p>Setup for each client and the full tool list are in the <a href="https://musictheoryjs.com/guides/mcp/">MCP guide</a>. The server stores nothing you send; see the <a href="https://musictheoryjs.com/privacy/">privacy policy</a>. The server is open source: <a href="https://github.com/Zachacious/musictheory-mcp">github.com/Zachacious/musictheory-mcp</a>. It runs on <a href="https://musictheoryjs.com">MusicTheoryJS</a>.</p>
</main>
</body>
</html>`;
