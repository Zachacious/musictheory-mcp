# musictheoryjs-mcp

## 0.1.6

### Patch Changes

- 1754391: The README links the MusicTheoryJS plugin in Claude's plugin directory.

## 0.1.5

### Patch Changes

- 6666e0e: `identify_chord` now reads bare note names in the order given, lowest
  first: "E G C" is C/E. Before, names without octaves all landed in octave 4,
  so E G C put C at the bottom and read as plain C. Lists with octaves or MIDI
  numbers are unchanged.

  The repo now also holds a Claude plugin (`plugin/`) that bundles the hosted
  MCP server with the `musictheoryjs` Agent Skill. Claude Code users can
  install it with `/plugin marketplace add Zachacious/musictheory-mcp` and
  `/plugin install musictheoryjs@musictheoryjs`.

## 0.1.4

### Patch Changes

- 6453efc: The server is in Claude's connector directory. The README and the server's
  landing page now start Claude setup with the
  [MusicTheoryJS listing](https://claude.ai/plugins/id/plugin_016chf1UEty2RfEyFDcjR25C):
  open it and click Connect.
- 82013b9: The README now links the repository's private security reporting form for
  reporting vulnerabilities.

## 0.1.3

### Patch Changes

- 7a81bf4: The server's landing page and README link the new privacy policy at
  https://musictheoryjs.com/privacy/, and the README now says exactly what
  Cloudflare logs (request URL, headers including IP address, and status, for
  up to 7 days; never request bodies, where tool arguments travel).

## 0.1.2

### Patch Changes

- eb4b5ae: The local server understands `~` in file paths ("save it to
  ~/Desktop/groove.mid" used to write into a folder named `~`). Relative paths
  resolve against the folder the client started the server in, or the home
  folder when that's `/`, as desktop apps often do; set
  `MUSICTHEORYJS_MCP_DIR` to choose the folder. The README now covers the
  hosted and local servers in full: setup for each client, running locally,
  files and paths, limits, privacy, and troubleshooting.

## 0.1.1

### Patch Changes

- a1a8fdc: The MCP Registry name is now `io.github.Zachacious/musictheory-mcp`. The
  registry matches the GitHub username's case, so it refused the lowercase
  name 0.1.0 shipped with.
