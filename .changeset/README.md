# Changesets

Each user-visible change gets a changeset: `bunx changeset`, pick the bump,
write what someone using the server would notice. Pushing to `main` opens a
"Version Packages" PR; merging it publishes to npm and redeploys the Worker.
