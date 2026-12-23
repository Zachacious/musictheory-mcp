---
"musictheoryjs-mcp": patch
---

`identify_chord` now reads bare note names in the order given, lowest
first: "E G C" is C/E. Before, names without octaves all landed in octave 4,
so E G C put C at the bottom and read as plain C. Lists with octaves or MIDI
numbers are unchanged.

The repo now also holds a Claude plugin (`plugin/`) that bundles the hosted
MCP server with the `musictheoryjs` Agent Skill. Claude Code users can
install it with `/plugin marketplace add Zachacious/musictheory-mcp` and
`/plugin install musictheoryjs@musictheoryjs`.
