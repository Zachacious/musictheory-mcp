# MusicTheoryJS plugin for Claude

This plugin gives Claude real music theory. It bundles two things:

- **The MusicTheoryJS MCP server**, hosted at https://mcp.musictheoryjs.com/mcp.
  Claude calls its 25 tools to name chords from notes, spell chords and
  scales, analyze progressions (key, Roman numerals, secondary and borrowed
  chords, cadences), find guitar, bass, and ukulele shapes and capo
  positions, write tablature, and make MIDI backing tracks and MusicXML or
  ABC sheet music. Every answer is computed by the open-source
  [MusicTheoryJS](https://musictheoryjs.com) library, so chords come out
  spelled the way a musician writes them.
- **The `musictheoryjs` Agent Skill**, a reference for writing code with the
  MusicTheoryJS library (v3). When you ask Claude to build something with
  the library, the skill keeps it on the current API instead of the old v2
  one most models remember.

There's no account, sign-in, or key. If you already use the MusicTheoryJS
connector, the plugin points at the same server, so you see one set of
tools.

## What it runs, sends, and fetches

- Nothing in the plugin runs on your machine. It holds a manifest, a
  declaration of the hosted MCP server, one skill written in plain Markdown,
  and an icon.
- When Claude calls a tool, it sends that tool's arguments (for example the
  notes or chord chart you asked about) to the hosted server over HTTPS and
  gets the answer back. Nothing else is sent, and nothing is fetched from
  anywhere else.
- The server stores nothing you send. Cloudflare, which hosts it, logs each
  request's URL, headers (including your IP address), and status for up to
  7 days, but never request bodies, where tool arguments travel. Details:
  [privacy policy](https://musictheoryjs.com/privacy/).

## Links

- This plugin in Claude's directory: https://claude.ai/customize/plugins/id/dd7c300b-e70e-4946-8f0c-0c1fc2386507%40anthropic-plugin-directory
- The MusicTheoryJS connector (the server alone): https://claude.ai/plugins/id/plugin_016chf1UEty2RfEyFDcjR25C
- Guide: https://musictheoryjs.com/guides/mcp/
- Server source: https://github.com/Zachacious/musictheory-mcp
- Library: https://musictheoryjs.com
- Issues and support: https://github.com/Zachacious/musictheory-mcp/issues

The skill comes from the MusicTheoryJS library, where every code example in
it is tested on every commit. The plugin is MIT licensed.
