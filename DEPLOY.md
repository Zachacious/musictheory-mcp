# Deploying and releasing

Two things ship from this repo:

- **The Worker** at `https://mcp.musictheoryjs.com/mcp` (Cloudflare,
  Workers Free plan).
- **The npm package** `musictheoryjs-mcp`, which is the local server that
  `npx` runs.

Releases run through Changesets, like the library. Each change gets a
changeset (`bunx changeset`). Pushing to `main` opens a "Version Packages"
PR. Merging that PR publishes to npm with provenance and deploys the Worker,
so the hosted server and the package stay on the same version.

## One-time setup

### 0. MusicTheoryJS 3.4.0 first

The server needs MusicTheoryJS 3.4.0 (`detectProgressionKey`). Publish the
library, then run `bun add musictheoryjs@^3.4.0` here so `package.json` and
`bun.lock` pick it up, before the first deploy or publish below.

### 1. First Worker deploy (from your machine)

The `musictheoryjs.com` zone is on Cloudflare (nameservers
`angela`/`vern.ns.cloudflare.com`), so wrangler creates the `mcp` DNS record
and its certificate itself. Don't create an `mcp` DNS record by hand first:
the custom domain fails if a record already exists.

```sh
npx wrangler login
npx wrangler deploy
bun run smoke https://mcp.musictheoryjs.com/mcp
curl https://mcp.musictheoryjs.com/health
```

The certificate can take a few minutes to issue. If the smoke test fails
with a TLS error right after the first deploy, wait and retry.

### 1a. Check the zone's security settings

The Worker shares the zone's security settings with the docs site, and two
of them can block MCP clients. Check both in the Cloudflare dashboard for
`musictheoryjs.com`, under **Security → Settings**, filtered by **Bot
traffic**:

- **Bot Fight Mode must be off.** It challenges traffic that looks
  automated, which every MCP client is, and on the Free plan it can't be
  skipped for one hostname. If it's on, `mcp.musictheoryjs.com` will fail
  for clients in ways that are hard to diagnose. Switching it off doesn't
  affect DDoS protection, which is always on.
- **Block AI bots** is aimed at crawlers and should leave MCP traffic alone.
  After launch, check **Security → Analytics → Events** for blocked requests
  to `mcp.musictheoryjs.com`. If any appear, the **Service** field shows
  which feature blocked them.

### 1b. Rate limiting (Free plan: one rule)

So one client can't use up the 100,000 free requests a day, add the zone's
one free rate-limiting rule: **Security → Security rules → Create rule →
Rate limiting rules**.

- Name: `MCP per-IP limit`
- Expression: `(http.host eq "mcp.musictheoryjs.com")`
- Characteristics: IP (fixed on Free)
- Rate: **100 requests per 10 seconds**
- Action: Block, for 10 seconds (the only Free options)

A busy assistant session makes a handful of calls a second at most, so 100
in 10 seconds only stops scripts. Some MCP clients reach the server from
their vendor's backends, where many users share a few IPs. If Security
Events shows those being blocked, raise the rate.

### 2. Deploys from GitHub Actions

1. In the Cloudflare dashboard, go to My Profile → API Tokens and create a
   token from the **Edit Cloudflare Workers** template. Scope it to your
   account and the `musictheoryjs.com` zone.
2. In the GitHub repo, go to Settings → Secrets and variables → Actions and
   add:
   - `CLOUDFLARE_API_TOKEN`: the token from step 1.
   - `CLOUDFLARE_ACCOUNT_ID`: shown on the Workers overview page.
3. Run the **Deploy Worker** workflow once by hand to confirm the token
   works.

If the deploy fails on the custom domain with a permissions error, add
**Zone → DNS → Edit** for `musictheoryjs.com` to the token.

### 3. First npm publish (by hand)

npm trusted publishing can only be set up for a package that already exists,
so the very first version goes out from your machine:

```sh
npm login
bun run build
npm publish --access public
```

Then on npmjs.com, open the package → Settings → Trusted Publisher, choose
GitHub Actions, and enter repository `Zachacious/musictheory-mcp` and
workflow `release.yml`. From then on, merging the Version Packages PR
publishes with provenance and needs no token.

### 4. MCP Registry

The official registry at registry.modelcontextprotocol.io lists servers by
reverse-DNS name. `package.json` already carries
`"mcpName": "io.github.zachacious/musictheory-mcp"`, which the registry
uses to confirm that the npm package belongs to this server.

```sh
# install mcp-publisher (see the registry's quickstart), then:
mcp-publisher init        # writes server.json; add the remote URL too
mcp-publisher login github
mcp-publisher publish
```

Check the generated `server.json` against the registry's current schema
before publishing, and list both the npm package and the remote
`https://mcp.musictheoryjs.com/mcp` (Streamable HTTP).

## Running on the free plan

Workers Free allows 100,000 requests a day and 10 ms of CPU per request.
These keep requests inside that budget:

- **Cached tool schemas.** Every client calls `tools/list` when it
  connects. The SDK converts each tool's Zod schema to JSON Schema on every
  listing, which cost about 10 ms per request. The server converts once per
  isolate (`memoizeToolSchemas` in `src/server.ts`), so a listing costs
  about 1.6 ms.
- **Per-isolate caches.** Chord shapes and capo searches are the most
  expensive calls, so their results are cached in memory. Common chords are
  served from the cache.
- **Input caps.** Request sizes are limited (`LIMITS` in `src/lib.ts`), and
  the remote server has no audio tools.
- **Windowed file analysis.** On the remote server, `analyze_midi` and
  `read_notation` build the chord timeline, and read the key from its
  chords, over the first 96 onsets, which is all the result shows. The
  pitch-count key candidates still cover the whole file. MusicTheoryJS 3.4.0
  made `analyzeHarmony` linear, but 8,000 notes still take about 15 ms,
  more than a request gets.

Measured locally with MusicTheoryJS 3.4.0 (`bun run scripts/cpu.ts`,
December 2026): building the server costs 1–3 ms per request, and most tool
calls cost 0.5–1.5 ms on top, so a typical request uses 2–4 ms. Backing
tracks are the heaviest, at 8–10 ms for a long chart. Cloudflare allows
occasional overruns, but a Worker that runs over often gets error 1102.

Watch **Workers → musictheoryjs-mcp → Metrics** for CPU time and for errors
that say a request exceeded its resource limits. If those show up regularly,
Workers Paid ($5 a month) raises the limit to 30 s of CPU per request with no
code changes.
