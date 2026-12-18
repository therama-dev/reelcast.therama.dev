# CLAUDE.md

Guidance for Claude Code and other agents working in this repository.
Overview and setup: [README.md](README.md). Project rules: [AGENTS.md](AGENTS.md). Routing conventions:
[src/routes/README.md](src/routes/README.md).

**Read AGENTS.md first.** Its rules on public copy, FeaturePlus and deployment apply to every change.

## What this repo is

The public Reelcast web app (TanStack Start on Vite and Nitro, React 19, Tailwind v4), plus `apps/admin`,
the internal operations dashboard (a separate Vite app, served by nginx in a container).

The data comes from the backend repository, `ott-ingest` (sibling checkout at `../../Private/ott-ingest`).
Three things are shared with it:
- `ANALYTICS_INGEST_TOKEN` (visitor analytics) and `REELCAST_REACTIONS_SECRET` (post reactions). Both must match the backend.
- The `reelcast-admin` container. The backend's Docker Compose builds it from this repo's `apps/admin/Dockerfile`
  (`REELCAST_UI_PATH`).
- The `/api/` path that the admin nginx config proxies to the backend's admin API.

## Commands

| Task | Command |
|---|---|
| Install | `npm ci` (CI uses npm and Node 24; `bun.lock` and `pnpm-lock.yaml` also exist) |
| Dev server | `npm run dev` |
| Unit tests | `npm test` (Vitest, jsdom, `maxWorkers: 2`) |
| One test file | `npx vitest run src/test/<file>.test.tsx` |
| Lint and format | `npm run lint`, `npm run format` |
| Production build | `npm run build` |
| E2E build and run | `npm run build:e2e && npm run test:e2e` (Playwright; needs `npx playwright install chromium` once) |

Run `npm test` and `npm run lint` before you call a change done. Run the E2E suite when you change a
route, the admin app, or anything a Playwright spec touches.

When you change dependencies, keep `package-lock.json` in step with `npm`, since CI installs from it.

## Deployment (critical)

- Production is moving to a **Cloudflare Worker**. Until the domain cutover, `reelcast.therama.dev` is still on
  **Vercel** (`.vercel/project.json`), which also keeps preview deployments. Details, env vars and the pipeline:
  [docs/cloudflare-deployment.md](docs/cloudflare-deployment.md).
- Build for Cloudflare with `NITRO_PRESET=cloudflare-module npm run build` (also the `vite.config.ts` default for `build`).
  `wrangler` commands use `.output/server/wrangler.json`.
- Production deploys should come from the GitHub Actions pipeline on `master`, not a laptop. Do not run
  `npx nitro deploy`. Run `npx wrangler deploy` only in an emergency, and only from `master`.
- `apps/admin/` is excluded from Vercel (`.vercelignore`). It ships only as the `reelcast-admin` container image.
- To redeploy the admin container, run from the backend checkout: `docker compose up -d --build --no-deps reelcast-admin`,
  **without `-f` flags**, so `COMPOSE_FILE` in its `.env` keeps the tunnel network.

## Architecture rules

**Data.** Movie and OTT data comes from server functions in `src/lib/movies.functions.ts`, which avoids CORS. Those
functions return `{ data, error }` and fall back on failure. Follow the same pattern for new data.
Keep article evidence, artwork and ratings attached to each OTT calendar item.

**Server and client boundary.**
- Server-only code goes in `*.server.ts` files, or under a `server/` directory. The Vite config treats a client import
  of `**/server/**` or `server-only` as a build error. Do not work around this.
- Secrets are read from `process.env` only on the server. Never prefix them with `VITE_`.
- `src/lib/ott-origin.server.ts` signs backend requests when `OTT_API_ORIGIN_SECRET` is set, and sends none when it is
  unset. Server code that calls the backend should use its headers helper, not build requests by hand.

**Routing.** TanStack file-based routing: each `.tsx` file in `src/routes/` is a route (see `src/routes/README.md`).
- Do not add `src/pages/`, `app/layout.tsx` or other Next.js or Remix conventions.
- `routeTree.gen.ts` is generated. Do not edit it by hand.
- `__root.tsx` is the only root layout. Keep its `<Outlet />`.
- Server routes live in `src/routes/api/`.

**API contract (mandatory).** `openapi.yaml` describes every server route in `src/routes/api/`. Updating it is part
of every API change, never a follow-up:
- New route: add its path and method with summary, request body schema, parameters and every status code it returns.
- Changed route: update the entry in the same commit (fields, status codes, headers, caching, auth or origin checks).
- Removed route: delete its entry.
- A route that relays to the backend names the backend route in its summary. If the backend route is new or changed,
  update the backend's own `openapi.yaml` in `ott-ingest` too (its CLAUDE.md has the same rule).
- `src/test/api-contract.test.ts` fails when a route file and `openapi.yaml` disagree. Run it, and make sure the
  file still parses, before you call API work done.

**Middleware.** `src/start.ts` sets the request and server-function middleware. **Append** to its arrays and never
replace them. Keep the CSRF middleware on server functions.

**Calendar state.** View, date and platform are URL search params. All are optional, with defaults set in the component.
Keep them in the URL so links stay shareable.

**Posters.** Render every poster through `src/components/Poster.tsx`, which falls back to a title card when an image
fails. Do not render raw poster `<img>` tags.

**Hosting compresses responses.** Never gzip, brotli or `CompressionStream` a body, never set `content-encoding`,
and never add compression middleware. The body would be encoded twice and render as garbage.

**Build config.** Never set `ssr.external` or `resolve.external` in `vite.config.ts`. The Worker output has no runtime
module resolution, so the build breaks.

**Errors.** `src/server.ts` turns swallowed SSR errors into the branded error page. Keep that path.

## Email digest signup (`DigestSignup`)

`src/components/digest/DigestSignup.tsx` is the only email digest signup in the app. Use it wherever a reader
might want more of what they just read, and never build another signup form or call `/api/digests/signup` directly.

- **Variants:** `card` (default; end of an article or a page section), `banner` (wide strip for list pages such as
  news, calendar, OTT and now showing, placed after the main list), `inline` (one row for the footer and tight spaces).
- **Props:** `title` and `description` (reader-facing copy only, no provider names), `defaultFrequencies`
  (`daily`, `weekly`, `monthly`; card and banner default to weekly, inline to daily), `showFrequencies`, `className`.
- It owns the whole flow: cadence choice, the request, the "check your inbox" message with Resend, and errors.
  Each instance keeps its own state, so several can share a page. The request logic is `useDigestSignup`
  in `use-digest-signup.ts`.
- **Where it already is:** under every article (`src/routes/article.$id.tsx`, card, before related articles) and in
  the footer (`DigestSubscribeForm`, inline).
- **When to add it:** new article-like pages (originals, roundups, actor or title pages) get a `card` at the end of
  the content; new list or hub pages get one `banner` after the main content. Use at most one card or banner per
  page besides the footer, and keep it out of the admin app, the `/digest/*` link pages, error pages and dialogs.
- If you change what it sends, update `openapi.yaml` and `src/test/digest-signup.test.tsx`.

## Content rules (from AGENTS.md)

- User-facing copy must **not** name upstream data providers, API names or endpoints. This covers public articles,
  FeaturePlus drafts, social copy, share cards, and user-facing documentation. Describe coverage and refresh timing
  in reader terms instead.
- **FeaturePlus** is an internal label for Reelcast originals. Those articles go in the existing Featured feed. Keep
  the word out of public titles, articles, share cards, social copy and labels.
- Developer documentation (this file, `README.md`, code comments) may name the backend and environment variables.

## The admin app (`apps/admin`)

- Its own Vite config (`apps/admin/vite.config.mts`) shares `src/` through the `@` alias. Its tests run from the root Vitest config.
- The admin nginx config (`apps/admin/nginx.conf`) proxies `/api/` and `/api/v2/editorial/videos/...` (with a 27 MB body
  limit) to the backend's `reelcast-admin-api` service. Keep those routes in step with the backend.
- The landing page is controlled by `REELCAST_ADMIN_DEFAULT` (`v2` or `legacy`) through an nginx template.
- It is marked `noindex, nofollow`. Do not add public pages to it.

## Tests

- Unit tests sit beside the code in `src/` (`*.test.ts(x)`), or in `src/test/`. `src/test/setup.ts` runs before each file.
- E2E specs are in `e2e/` and match the project names `reelcast` and `admin`. `e2e/catalog.mjs` is a stub API for them.
  Do not point E2E tests at the live backend.
- Test reports go to `reports/` (JUnit, LCOV, Playwright HTML), and `test-results/` is generated output. Neither goes in git.

## Git hygiene

- Never commit `.env*` (except `.env.example`), `.vercel/` contents, `.output/`, `.wrangler/`, `reports/`, `test-results/`,
  `.claude/` or `node_modules/`. The `.gitignore` covers these, so do not force-add them.
- Do not commit secrets or real keys in `.env.example`. Leave its values blank.
