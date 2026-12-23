/**
 * The Worker's HTTP surface, called the way Cloudflare calls it: routing,
 * health, the landing page, and MCP over Streamable HTTP from browser and
 * non-browser clients.
 */
import { describe, expect, test } from "bun:test";
import { VERSION as LIBRARY_VERSION } from "musictheoryjs";
import { VERSION } from "../src/version.js";
import worker from "../src/worker.js";

const BASE = "https://mcp.musictheoryjs.com";
const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const get = (path: string, init?: RequestInit) => worker.fetch(new Request(`${BASE}${path}`, init), {}, ctx);

function rpc(method: string, params: Record<string, unknown>, headers: Record<string, string> = {}) {
  return get("/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
}

/** Reads a JSON-RPC result from either a JSON or an SSE response body. */
async function result(response: Response) {
  const text = await response.text();
  const data = text.trimStart().startsWith("{")
    ? text
    : text
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5))
        .join("");
  return JSON.parse(data);
}

const INIT = {
  protocolVersion: "2025-06-18",
  capabilities: {},
  clientInfo: { name: "worker-test", version: "1.0.0" },
};

describe("worker", () => {
  test("/health reports both versions", async () => {
    const r = await get("/health");
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, server: VERSION, library: LIBRARY_VERSION });
  });

  test("/ serves the landing page", async () => {
    const r = await get("/");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toContain("text/html");
    expect(await r.text()).toContain("https://mcp.musictheoryjs.com/mcp");
  });

  test("unknown paths are 404s that point at /mcp", async () => {
    const r = await get("/nope");
    expect(r.status).toBe(404);
    expect(await r.text()).toContain("/mcp");
  });

  test("initialize works with no Origin (desktop and server-side clients)", async () => {
    const r = await rpc("initialize", INIT);
    expect(r.status).toBe(200);
    const body = await result(r);
    expect(body.result.serverInfo.name).toBe("musictheoryjs-mcp");
  });

  test("browser clients on any origin are accepted, with CORS", async () => {
    for (const origin of ["https://claude.ai", "https://inspector.example.com", "http://localhost:6274"]) {
      const pre = await get("/mcp", {
        method: "OPTIONS",
        headers: { origin, "access-control-request-method": "POST" },
      });
      expect(pre.status).toBeLessThan(300);
      expect(pre.headers.get("access-control-allow-origin")).toBe("*");
      const r = await rpc("initialize", INIT, { origin });
      expect(r.status).toBe(200);
    }
  });

  test("a tool call over HTTP returns the musical answer", async () => {
    const r = await rpc(
      "tools/call",
      { name: "identify_chord", arguments: { notes: ["E4", "G4", "C5"] } },
      { "mcp-protocol-version": "2025-06-18" },
    );
    expect(r.status).toBe(200);
    const body = await result(r);
    expect(body.result.structuredContent.best).toBe("C/E");
  });
});
