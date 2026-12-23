/**
 * The remote server on Cloudflare Workers: https://mcp.musictheoryjs.com/mcp.
 *
 * Stateless: `createMcpHandler` builds a fresh server per request, so there
 * is no Durable Object, session, or storage, and it runs on the free plan.
 * Tools here have no file access; audio tools are local-only because they
 * need far more CPU than a request gets.
 */
import { createMcpHandler } from "agents/mcp/server";
import { VERSION as LIBRARY_VERSION } from "musictheoryjs";
import { LANDING } from "./landing.js";
import { createServer, REMOTE } from "./server.js";
import { VERSION } from "./version.js";

// Any Origin is accepted. The default allowlist (localhost and workers.dev)
// guards local servers against DNS rebinding; this server is public, has no
// auth or cookies, and keeps no state, so the check would only lock out
// browser-based clients (web inspectors, in-browser assistants).
const mcp = createMcpHandler(() => createServer(REMOTE), { route: "/mcp", allowedOriginHostnames: "*" });

export default {
  async fetch(request: Request, env: unknown, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/mcp" || url.pathname.startsWith("/mcp/")) {
      return mcp(request, env, ctx);
    }
    if (url.pathname === "/health") {
      return Response.json({ ok: true, server: VERSION, library: LIBRARY_VERSION });
    }
    if (url.pathname === "/" && request.method === "GET") {
      return new Response(LANDING, {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=3600" },
      });
    }
    return new Response("Not found. The MCP endpoint is /mcp.", { status: 404 });
  },
} satisfies ExportedHandler;
