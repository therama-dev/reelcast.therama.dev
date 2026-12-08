# Reelcast

City-wise Indian theatrical movie listings, OTT release calendars, live release statistics, and AI-summarized film & streaming news — live at [reelcast.therama.dev](https://reelcast.therama.dev).

## Features

- **Articles (`/`, `/article/:id`, `/search`)**: Browse entertainment news articles with AI-generated summaries, mentioned titles, actor chips, related articles, full-text search, and a **Share** dropdown (`ArticleShareMenu`) supporting **Copy link**, native Web Share (`navigator.share`), **WhatsApp**, **Telegram**, **X**, **Facebook**, **Threads**, **Bluesky**, and **Reddit** using shortened `r.therama.dev` URLs resolved via `ott-api`.
- **Now Showing (`/now-showing`)**: City-wise theatrical movie listings with language filtering, posters, certificates, durations, trailers, and IMDb / Rotten Tomatoes ratings (enriched server-side via MDBList).
- **Theatre Calendar (`/calendar`)**: Day, week, and month release calendar for theatrical titles by city.
- **OTT Releases (`/ott`)**: Streaming release calendar filterable by platform, media type (movies/series), and date view, complete with publisher evidence and TMDB artwork.
- **Public Statistics (`/stats`)**: Live overview and charts (Recharts) for theatrical releases, OTT titles by platform and language, and news volume across 7d / 14d / 30d / 90d / all-time windows.
- **Operations Dashboard (`/status`, `/admin/login`)**: Session-gated (`noindex`) ops dashboard for monitoring `ott-api` health, ingest runs, AI queue metrics, and analytics.

## Tech Stack

- **Framework**: [TanStack Start](https://tanstack.com/start) + [TanStack Router](https://tanstack.com/router) + [TanStack Query](https://tanstack.com/query)
- **UI**: React 19, TypeScript, Tailwind CSS v4, Radix UI / shadcn/ui, Recharts, Lucide Icons
- **Build & Runtime**: Vite, Nitro (`cloudflare-module` preset for Cloudflare Workers), Bun
- **Testing**: Vitest + Testing Library (`jsdom`)

## Getting Started

```bash
bun install
cp .env.example .env
bun run dev
```

### Environment Variables

See [`.env.example`](.env.example) for server-side configuration (never prefix secrets with `VITE_`):

| Variable | Required | Description |
| --- | --- | --- |
| `OTT_API_BASE_URL` | No | Upstream API base URL (defaults to `https://ott-api.therama.dev`). |
| `MDBLIST_API_KEY` | No | Optional server-side MDBList API key to enrich theatrical listings with IMDb and Rotten Tomatoes ratings. |
| `ADMIN_USERNAME` | For `/status` | Admin username for the operations dashboard and `ott-api` admin endpoints. |
| `ADMIN_PASSWORD` | For `/status` | Admin password matching the upstream `ott-api` basic-auth credentials. |
| `ADMIN_SESSION_SECRET` | For `/status` | Secret used to sign admin session cookies (`openssl rand -hex 32`). |

## Scripts

| Command | Description |
| --- | --- |
| `bun run dev` | Start the Vite development server |
| `bun run build` | Build the production bundle and Cloudflare Worker output via Nitro |
| `bun run preview` | Preview the production build locally |
| `bun run test` | Run the Vitest test suite |
| `bun run lint` | Run ESLint across the repository |
| `bun run format` | Format files with Prettier |

## License

MIT — see [LICENSE](LICENSE).
