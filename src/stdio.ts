#!/usr/bin/env node
/**
 * The local server: `npx musictheoryjs-mcp`. Speaks MCP over stdio, reads and
 * writes files on this machine (MIDI, WAV, MusicXML), and adds the audio tools.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { createServer } from "./server.js";

const io = {
  local: true,
  readFile: async (path: string) => new Uint8Array(await readFile(resolve(path))),
  writeFile: async (path: string, bytes: Uint8Array) => {
    const full = resolve(path);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, bytes);
    return full;
  },
};

serveStdio(() => createServer(io), {
  onerror: (error) => console.error(`musictheoryjs-mcp: ${error.message}`),
});
