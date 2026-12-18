# Cloudflare deployment

Developer documentation for the public Reelcast web app (TanStack Start, Nitro) running as a Cloudflare Worker.
This file names the backend and environment variables on purpose. Do not copy its names into public copy.

## Hosting plan

| Environment | Host | How it deploys |
|---|---|---|
| Production (`reelcast.therama.dev`) | Cloudflare Workers | Push to `master` through GitHub Actions (target state, see [Deploy pipeline](#deploy-pipeline)) |
| Non-production (branches, pull requests) | Vercel preview deployments | Automatic per branch, as today |
| Worker test URL | `https://therama-dev-reelcast-therama-dev.therama.workers.dev` | Same as production, before the domain moves |
| Admin dashboard (`apps/admin`) | Container `reelcast-admin` | Unchanged. Backend Docker Compose, see [AGENTS.md](../AGENTS.md) |

**Current state (2026-12-18):**
- The Worker `therama-dev-reelcast-therama-dev` is deployed. Homepage, `/calendar`, `/now-showing` and `/robots.txt` return 200.
- It has no secrets yet, so reactions, analytics and backend-signed requests are not fully working there.
- `reelcast.therama.dev` still answers from Vercel (`server: Vercel`). The custom domain is not yet attached to the Worker.
- The Vercel project still builds `master` as production. Change that in the Vercel dashboard once the domain moves (see [Cutover](#cutover)).

## Build

```bash
NITRO_PRESET=cloudflare-module npm run build
```

- `vite.config.ts` already selects the `cloudflare-module` Nitro preset for `vite build`. Setting `NITRO_PRESET` makes it explicit.
- The output lands in `.output/`. Nitro writes `.output/server/wrangler.json`, which sets `main`, the `ASSETS` binding (`.output/public`), `nodejs_compat` and the Worker name.
- `.output/` is git-ignored, so CI must build before it deploys.
- Install with `npm ci`. `package-lock.json` is the lockfile CI uses. If `satori` is missing after install, the build fails with `Rolldown failed to resolve import "satori"`. Run `npm ci` again.

## Local checks before a deploy

```bash
npm run build                                          # NITRO_PRESET is set for you via the Vite config
npx wrangler dev --config .output/server/wrangler.json # local Worker on the built output
npm test && npm run lint
```

## Environment variables

Environment variables are not in the repository. Set them as Worker secrets (server-only). Never prefix them with `VITE_`.

### Transfer from Vercel

Vercel marks these as **Sensitive** (lock icon). Vercel does not show or export their values after they are created, so
`vercel env pull` cannot copy them. Take each value from its source of truth, not from Vercel:

| Name | Read in | Scope | Must match | Source of the value |
|---|---|---|---|---|
| `OTT_API_ORIGIN_SECRET` | `src/lib/ott-origin.server.ts` | Production | `ott-ingest` | The backend calls this value `REELCAST_ORIGIN_SECRET`: it is in the backend `.env` and read by `src/config.ts`. Use the same value under the name `OTT_API_ORIGIN_SECRET` on the Worker |
| `REELCAST_REACTIONS_SECRET` | `src/routes/api/reactions.ts`, `src/lib/poll-store.server.ts` | Production | `ott-ingest` | Same |
| `ANALYTICS_INGEST_TOKEN` | `src/routes/api/track.ts` | Production | `ott-ingest` | Same |
| `MDBLIST_API_KEY` | `src/lib/movies.server.ts` | Production, if used | MDBList account | MDBList account. It is not in the Vercel list in the screenshot, so check the Shared tab first |
| `OTT_API_BASE_URL` | `src/lib/movies.server.ts` | Optional | Defaults to `https://ott-api.therama.dev` | Not secret. Set only if the backend URL changes |
| `POLLS_SECRET`, `POLLS_API_URL` | Not read in `master` (see below) | Vercel Preview, branch `feature/awards-polls` | Feature branch only | Leave on Vercel Preview until that branch is merged |

Set each secret without putting the value in shell history:

```bash
printf '%s' "$VALUE" | npx wrangler secret put OTT_API_ORIGIN_SECRET --config .output/server/wrangler.json
```

Repeat for `REELCAST_REACTIONS_SECRET`, `ANALYTICS_INGEST_TOKEN` and `MDBLIST_API_KEY`. Check the list with
`npx wrangler secret list --config .output/server/wrangler.json` (names only).

Notes:
- `POLLS_SECRET` and `POLLS_API_URL` are referenced nowhere in `master`. Check the feature branch before moving them.
- Do not keep copies of secret values in the repo, in docs or in chat.
- `.env.local` holds local dev values. It is git-ignored. Do not use it as the production source without checking it matches the backend.

### Behaviour without secrets

- No `REELCAST_REACTIONS_SECRET`: post reactions are disabled, as the `.env.example` comment says.
- No `OTT_API_ORIGIN_SECRET`: backend requests are sent unsigned (`src/lib/ott-origin.server.ts`).
- No `ANALYTICS_INGEST_TOKEN`: analytics events are not accepted by the backend.

## Deploy pipeline

Options considered:

| Option | Pros | Cons |
|---|---|---|
| **GitHub Actions on push to `master` (recommended)** | Reuses the existing `tests.yml` gate. Secrets live in GitHub. Deploys are reproducible. | Needs a Cloudflare API token and account ID in GitHub secrets |
| Cloudflare Workers Builds (Git integration) | No workflow file | Runs outside the Deploy gate. Harder to require tests first |
| Push to Vercel only | Works today | Does not deploy to Cloudflare |
| Local CLI (`wrangler deploy`) | Fast for one-off fixes | No audit trail. Easy to deploy untested code. Use only as an emergency |

**Workflow:** [`.github/workflows/deploy-cloudflare.yml`](../.github/workflows/deploy-cloudflare.yml)

1. Push to `master` (or run the workflow manually from the Actions tab).
2. Three jobs run in parallel:
   - `unit`: `npm ci` and `npm test`, which includes the API contract check.
   - `e2e`: `npm run build:e2e` and `npm run test:e2e` (Playwright, Chromium). The report is uploaded on failure.
   - `build`: `npm run build` with `NITRO_PRESET=cloudflare-module`. It checks `.output/server/wrangler.json` exists, then uploads `.output` as the `worker-build` artifact.
3. `deploy` runs only when `unit`, `e2e` and `build` all pass. It runs in the `production` environment, downloads the `worker-build` artifact, and runs `cloudflare/wrangler-action@v3` with `deploy --config .output/server/wrangler.json`. It does not rebuild.
4. A `concurrency` group stops two production deploys from overlapping. A running deploy is not cancelled.

The existing [`tests.yml`](../.github/workflows/tests.yml) still runs on every push and pull request. The Cloudflare
workflow repeats the unit and E2E suites so a deploy never depends on a different run.

**One-time setup in GitHub** (Settings, then Secrets and variables, then Actions):
- Repository secret `CLOUDFLARE_API_TOKEN`: an API token scoped to this account, with Workers Scripts edit and
  Workers Routes edit (add Account Settings read if `wrangler` asks for it).
- Repository secret `CLOUDFLARE_ACCOUNT_ID`: the Cloudflare account ID.
- Optional: create a `production` environment and add a required reviewer before the deploy job runs.

Worker secrets (`OTT_API_ORIGIN_SECRET`, etc.) are not set by CI. They are set once with `wrangler secret put` and
survive redeploys.

Optional later: `wrangler versions upload` for pull-request previews on Cloudflare.

Local `wrangler deploy` should be used only when the pipeline is down, and the commit deployed must be on `master`.

## Cutover

When the production domain moves from Vercel to Cloudflare:

1. Attach `reelcast.therama.dev` to the Worker as a custom domain. This is a DNS and routing change, so confirm before doing it.
2. Check both hosts return the same content: homepage, `/calendar`, `/now-showing`, `/article/*`, `/api/reactions`, `/api/track`, `/robots.txt`, `/sitemap.xml`.
3. Confirm reactions, analytics and the digest signup work on the Worker (with secrets set).
4. In the Vercel dashboard, stop Vercel production deployments from `master` (switch the production branch or turn off production builds). Keep preview deployments.
5. Rollback: remove the custom domain from the Worker, and restore the Vercel production branch.

## Checks after each deploy

```bash
curl -sI https://reelcast.therama.dev/ | grep -i '^server'   # expect: cloudflare
npm test                                                     # includes src/test/api-contract.test.ts
```

Also check the homepage title, `/calendar`, and the reactions and analytics endpoints.

## Rules that still apply

- Do not gzip, brotli or add compression middleware. Hosting compresses at the edge.
- Do not set `ssr.external` or `resolve.external` in `vite.config.ts`.
- Server-only code stays in `*.server.ts` or `server/` directories.
- Keep the CSRF middleware in `src/start.ts`.
- Keep `openapi.yaml` in step with every route in `src/routes/api/`.
- The admin app stays on its container. Do not add public pages to it.
