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

### 1. First Worker deploy (from your machine)

The `musictheoryjs.com` zone is on Cloudflare, so wrangler creates the
`mcp` DNS record and its certificate itself.

```sh
npx wrangler login
npx wrangler deploy
bun run smoke https://mcp.musictheoryjs.com/mcp
```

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
Most tools take 1–10 ms. Two features help keep requests inside that
budget:

- **Per-isolate caches.** Chord shapes and capo searches are the most
  expensive calls, so their results are cached in memory. Common chords are
  served from the cache.
- **Input caps.** Request sizes are limited (`LIMITS` in `src/lib.ts`), and
  the remote server has no audio tools.

Watch **Workers → musictheoryjs-mcp → Metrics** for CPU time and for errors
that say a request exceeded its resource limits. If those show up regularly,
Workers Paid ($5 a month) raises the limit to 30 s of CPU per request with no
code changes. `bun run scripts/cpu.ts` estimates the per-call cost locally.
