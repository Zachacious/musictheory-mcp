// Starts the built bin under Node over stdio and calls a tool: what `npx` users get.
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const client = new Client({ name: "stdio-check", version: "1.0.0" });
await client.connect(new StdioClientTransport({ command: "node", args: ["dist/stdio.js"] }));
const { tools } = await client.listTools();
const result = await client.callTool({ name: "identify_chord", arguments: { notes: ["E4", "G4", "C5"] } });
console.log(`${tools.length} tools; identify_chord → ${result.structuredContent?.best}`);
await client.close();
if (tools.length !== 27 || result.structuredContent?.best !== "C/E") process.exit(1);
