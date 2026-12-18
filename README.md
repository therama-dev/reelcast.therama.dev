# Reelcast

City-wise Indian theatrical movie listings, OTT release calendars, live release statistics, and AI-summarized film & streaming news — live at [reelcast.therama.dev](https://reelcast.therama.dev).

This repository is the public web app, plus an internal operations dashboard in `apps/admin`. The data behind both comes from the Reelcast backend, [`ott-ingest`](../../Private/ott-ingest), which is a separate repository.

## Features

- **Articles (`/`, `/article/:id`, `/search`)**: Entertainment news with AI-generated summaries, mentioned titles, actor chips, related articles, full-text search and a share menu. Sharing offers copy link, the native share sheet where available, and WhatsApp, Telegram, X, Facebook, Threads, Bluesky and Reddit, using short links.
- **Now Showing (`/now-showing`)**: City-wise theatrical listings with language filtering, posters, certificates, durations, trailers and ratings.
- **Theatre Calendar (`/calendar`)**: Day, week and month release calendar for theatrical titles, by city. Filters live in the URL.
- **OTT Releases (`/ott`)**: Streaming release calendar filterable by platform, media type (movies and series) and date view, with source evidence and artwork.
- **Box Office (`/box-office`)**: Box office charts and per-film detail.
- **Public Statistics (`/stats`)**: Charts for theatrical releases, OTT titles by platform and language, and news volume over 7, 14, 30 and 90 days and all time.
- **Awards polls (`/polls`, `/golden-globes`, `/oscars`, `/polls/:award/:category`)**: Reader polls for the Golden Globes and Oscars categories, with live results, until each ceremony. Votes and results live in the backend; this app only shows them.
- **Poll share images (`/og/polls/:id[-results][-post|-story].jpg`)**: Branded Reelcast Originals images for each poll, made on request in `src/routes/og.polls.$file.ts`. Three sizes: link card 1200×630, feed post 1080×1350 and story 1080×1920, all baseline JPEGs under 900 KB so Facebook, Instagram and Threads take them. Add `-results` for the current results. Ballot images are cached for a day at the CDN (10 minutes when a poster failed to load) and results images for 5 minutes. An unknown poll is a 404, and an image that can't be made is a 503. These are not under `src/routes/api`, so they are not in `openapi.yaml`. The admin app's Originals page uses them for the daily poll posts that `ott-ingest` sends.
- **Reader features**: Post reactions, the digest sign-up form, and article video playback.
- **Operations dashboard (`apps/admin`)**: Internal tooling for editorial, publishing, the data pipeline, subscriptions and quality reports. It is not part of the public site, and it is served from its own container.

## Tech stack

- **Framework**: [TanStack Start](https://tanstack.com/start), [TanStack Router](https://tanstack.com/router) and [TanStack Query](https://tanstack.com/query)
- **UI**: React 19, TypeScript, Tailwind CSS v4, Radix UI and shadcn/ui, Recharts, Lucide icons
- **Build**: Vite and Nitro. Production deploys to Vercel. See [Deployment](#deployment).
- **Testing**: Vitest with Testing Library (jsdom), and Playwright (Chromium) for end-to-end tests

## Getting started

Requirements: Node 24 (CI uses it) and npm, or Bun.

```bash
npm ci                 # matches CI; bun.lock is also committed, so `bun install` works too
cp .env.example .env   # optional: only needed to point at a local backend or enable reactions
npm run dev            # http://localhost:3000
```

The site reads its data through server functions in `src/lib/`, so it needs a reachable backend. Without
one, the pages show their fallback states. To point at a local backend, set `OTT_API_BASE_URL` in `.env`.

### Environment variables

Server-side only. Never prefix a secret with `VITE_`, because that exposes it to the browser bundle.

| Variable | Required | Description |
| --- | --- | --- |
| `OTT_API_BASE_URL` | No | Backend base URL for server functions. Defaults to the production backend. |
| `ANALYTICS_INGEST_TOKEN` | No | Shared token used to forward visitor analytics to the backend. |
| `REELCAST_REACTIONS_SECRET` | No | Shared with the backend. Blank disables post reactions. |
| `OTT_API_ORIGIN_SECRET` | No | Signs server-to-server requests to the backend. Unset means unsigned requests are never sent. |
| `MDBLIST_API_KEY` | No | Server-side key for enriching listings with ratings. Read from `.env` by the Vite config and never exposed to the client. |

`ADMIN_*` variables are read by the Vite config during local `serve` only, so the admin app can run locally.
Production credentials belong in the hosting provider's secret store, never in the build.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Production build (Vite, Nitro, Vercel output) |
| `npm run build:dev` | Development-mode build |
| `npm run build:e2e` | Build both the site (`node-server` preset) and the admin app, as the end-to-end tests need |
| `npm run preview` | Preview the production build locally |
| `npm test` | Run the Vitest unit suite once |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run test:e2e` | Run Playwright end-to-end tests (desktop and mobile, for both apps) |
| `npm run lint` | Run ESLint |
| `npm run format` | Format with Prettier |

Bun users can substitute `bun run` for `npm run`.

## Testing

- **Unit** (`src/**/*.test.*`, `apps/admin/src/**/*.test.*`): Vitest with jsdom. Covers components, routing, the
  calendar, ratings, share menus, video embeds, the catalog contracts, the poll share images
  (`src/test/poll-image.test.ts`) and the admin poll posts panel (`apps/admin/src/OriginalsAdmin.test.tsx`).
- **End-to-end** (`e2e/`): Playwright runs both apps at desktop (1440×900) and mobile (390×844) sizes. It starts a
  stub catalog server (`e2e/catalog.mjs`) on port 4185, the built site on 4183, and the admin app on 4184. Install
  the browser once with `npx playwright install chromium`, then run `npm run build:e2e && npm run test:e2e`.
  The "poll share images" tests check each image size, type and cache header against the stub catalog, and the
  admin "poll posts" test approves a day, skips a post and pauses posting through the panel.

CI (`.github/workflows/tests.yml`) runs the unit and end-to-end suites on every push and pull request. Reports
are uploaded as artifacts for 30 days.

## Project layout

```
src/
  routes/               file-based routes (see src/routes/README.md); __root.tsx is the app shell
    api/                server routes: reactions, analytics tracking, digest sign-up
  components/           page and UI components; ui/ holds the shadcn primitives
  lib/                  server functions (*.functions.ts), server-only helpers (*.server.ts), types and utilities
  test/                 Vitest setup and suites
  server.ts             SSR entry with error handling
  start.ts              TanStack Start middleware (error handling, CSRF for server functions)
  router.tsx            router setup
e2e/                    Playwright specs and the stub catalog server
apps/admin/             operations dashboard: its own Vite app, Dockerfile and nginx config
```

## Deployment

The public site is moving to a **Cloudflare Worker** for production. Until the domain cutover, it is still served
by **Vercel**, which also builds previews for branches and pull requests. See
[docs/cloudflare-deployment.md](docs/cloudflare-deployment.md) for the build, environment variables, pipeline and
cutover steps. The admin dashboard is not deployed to Vercel or Cloudflare. It is built into a container image from `apps/admin/Dockerfile`, and
the backend repository's Docker Compose stack runs it as `reelcast-admin`, with `REELCAST_UI_PATH` pointing
at this checkout.

Build for Cloudflare with `NITRO_PRESET=cloudflare-module npm run build`. Do not run `npx nitro deploy`. Run
`npx wrangler deploy` only in an emergency, and only from `master`.

## Contributing

Read [AGENTS.md](AGENTS.md) for project rules and [CLAUDE.md](CLAUDE.md) for coding conventions. In brief:
user-facing copy must not name upstream data sources or endpoints, and internal labels stay out of public
text.

## License

MIT. See [LICENSE](LICENSE).

<!-- Deploy gate test: production deploys wait for the Deploy gate check. -->
