#!/usr/bin/env bash
# The one npm step that can't run in CI: the first publish of
# musictheoryjs-mcp, then trusted publishing for release.yml, so every later
# release publishes from GitHub Actions with provenance and no token.
# Both steps need your npm login and 2FA, so run this in your own terminal:
#   bash scripts/first-publish.sh
set -euo pipefail
cd "$(dirname "$0")/.."

PKG=$(node -p 'require("./package.json").name')
VERSION=$(node -p 'require("./package.json").version')
REPO=Zachacious/musictheory-mcp

if ! npm whoami >/dev/null 2>&1; then
  echo "Log in to npm (a browser window opens):"
  npm login
fi
echo "npm user: $(npm whoami)"

if npm view "$PKG@$VERSION" version >/dev/null 2>&1; then
  echo "$PKG@$VERSION is already on npm; skipping the publish."
else
  bun install --frozen-lockfile
  bun run lint && bun run typecheck && bun test
  bun run build
  npm publish --access public
fi

# npm trust needs npm 11.15 or later; use the latest without installing it.
echo "Linking $PKG to $REPO's release.yml (trusted publishing)…"
npx -y npm@latest trust github "$PKG" --file release.yml --repo "$REPO" --allow-publish --yes

echo
echo "Done. $PKG@$VERSION is on npm, and release.yml can publish the next version."
