# musictheoryjs-mcp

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
