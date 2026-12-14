## Project rules
- Movie data comes from https://ott-api.therama.dev via server functions in src/lib/movies.functions.ts (avoids CORS; returns { data, error } fallback on failure).
- OTT releases come from /api/v1/ott-releases via the same server functions; keep article evidence, TMDB artwork and ratings attached to each calendar item.
- Calendar view/date/platform live in URL search params, all optional with defaults in the component.
- Posters go through components/Poster.tsx, which falls back to a title card when images fail to load.
- Public articles, FeaturePlus drafts, social copy, and user-facing documentation must omit upstream theatrical data providers, API names, and endpoints. Describe coverage and refresh timing in reader-facing terms.
- FeaturePlus is an internal label for Reelcast originals. Place those articles in the existing Featured feed. Keep FeaturePlus out of public titles, articles, share cards, social copy, and labels.
- When deploying `reelcast-admin` from `/Users/ramu/Documents/GitHub/Private/ott-ingest`, run `docker compose up -d --build --no-deps reelcast-admin` **without `-f` flags** so `COMPOSE_FILE` in `.env` (including `docker-compose.admin.tunnel.yml` / `therama-tunnel`) is preserved.
- **Deployment (Vercel, NOT Cloudflare):** `reelcast.therama.dev` is hosted on **Vercel** (`ramas-projects-7a5ef8ce/reelcast-therama-dev`, see `.vercel/project.json`). Pushing to `master` triggers Vercel's production build (or use `vercel --prod`). Never run `npx nitro deploy` or `npx wrangler deploy` — `vite.config.ts` uses `defaultPreset: "cloudflare-module"` only as a local fallback, and Vercel overrides `NITRO_PRESET` automatically.
