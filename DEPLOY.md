# Deploying and releasing

Two things ship from this repo:

- **The Worker** at `https://mcp.musictheoryjs.com/mcp` (Cloudflare,
  Workers Free plan).
- **The npm package** `musictheoryjs-mcp`, which is the local server that
  `npx` runs.

Releases run through Changesets, like the library. `@changesets/cli` is pinned to
2.x on purpose: `changesets/action@v1` reads the CLI's output to tell whether
anything was published, and it doesn't recognize the 3.x format, so with 3.x
a release publishes to npm but skips the Worker deploy and the registry.
 Each change gets a
changeset (`bunx changeset`). Pushing to `main` opens a "Version Packages"
PR. Merging that PR publishes to npm with provenance and deploys the Worker,
so the hosted server and the package stay on the same version.

## One-time setup

Two steps need you, because they need your Cloudflare and npm logins.
Everything else runs from GitHub Actions.

### 1. Cloudflare API token (you)

In the Cloudflare dashboard, go to My Profile → API Tokens → Create Token,
and start from the **Edit Cloudflare Workers** template. Set **Account
Resources** to your account and **Zone Resources** to `musictheoryjs.com`,
then add two permissions:

- Zone → **Bot Management** → Edit (to turn off Bot Fight Mode)
- Zone → **Zone WAF** → Edit (for the rate-limiting rule)

Create the token and store it as the repo secret `MUSICTHEORYJS_MCP_CF_TOKEN`
(named for this project, since the account has other Cloudflare tokens). `gh` prompts for the value,
so it never lands in your shell history:

```sh
gh secret set MUSICTHEORYJS_MCP_CF_TOKEN -R Zachacious/musictheory-mcp
```

### 2. Cloudflare setup (automatic)

Run the **Cloudflare setup** workflow (`gh workflow run cloudflare-setup.yml`).
It's safe to re-run. It:

- deploys the Worker to `mcp.musictheoryjs.com`. Wrangler creates the DNS
  record and certificate, so don't add an `mcp` record by hand.
- turns off **Bot Fight Mode**. It challenges traffic that looks automated,
  which every MCP client is, and on the Free plan it can't be skipped for one
  hostname. Switching it off doesn't affect DDoS protection, which is always
  on.
- adds the zone's one free **rate-limiting rule**: 100 requests per 10
  seconds per IP on `mcp.musictheoryjs.com`, blocking for 10 seconds. If the
  zone already has a rate-limiting rule of its own, it leaves that alone and
  warns instead.
- smoke-tests production, including a request with a browser `Origin`.

The workflows look up the account ID from the zone, so no account secret is
needed.

Some MCP clients connect from their vendor's servers, where many users share a
few IPs. If **Security → Analytics → Events** shows `mcp.musictheoryjs.com`
requests being blocked, raise the rate. **Block AI bots** targets crawlers and
should leave MCP traffic alone, but check the same page after launch.

### 3. First npm publish (you)

npm trusted publishing can only be set up for a package that already exists,
so the name has to exist first. Either reserve it on npmjs.com and add
`release.yml` as its trusted publisher there (npm creates a `0.0.0-stage`
placeholder, and the Release workflow publishes the real first version), or
run:

```sh
bash scripts/first-publish.sh
```

It logs you in if needed, runs the checks, publishes the package, and links
it to `release.yml` with `npm trust`. Both steps ask for your 2FA code. After
that, merging a Version Packages PR publishes with provenance and needs no
token.

### 4. MCP Registry (automatic)

The **MCP Registry** workflow (`registry.yml`) publishes `server.json` to
registry.modelcontextprotocol.io. It signs in with GitHub OIDC, so it needs
no token. It runs after every release. For the first listing, run it by hand
once the npm package exists: `gh workflow run registry.yml`. The registry
checks that the npm package's `mcpName` matches `server.json`, and
`scripts/sync-version.ts` keeps both versions in step with `package.json`.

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
