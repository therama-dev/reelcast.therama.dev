# Routes

TanStack Start uses **file-based routing**. Every `.tsx` file in this directory
defines a route. Do **not** create `src/pages/`, `src/routes/_app/index.tsx`, or
`app/layout.tsx` — those are Next.js / Remix conventions. The only root layout
is `src/routes/__root.tsx`.

## Conventions

| File | URL |
| --- | --- |
| `index.tsx` | `/` |
| `about.tsx` | `/about` |
| `users/index.tsx` | `/users` |
| `users/$id.tsx` | `/users/:id` (dynamic — bare `$`, no curly braces) |
| `posts/{-$category}.tsx` | `/posts/:category?` (optional segment) |
| `files/$.tsx` | `/files/*` (splat — read via `_splat` param, never `*`) |
| `_layout.tsx` | layout route (renders children via `<Outlet />`) |
| `__root.tsx` | app shell — wraps every page; preserve `<Outlet />` |

`routeTree.gen.ts` is auto-generated. Don't edit it by hand.

## SEO pages

| File | URL |
| --- | --- |
| `movie.$id.tsx`, `series.$id.tsx` | `/movie/{tmdbId}-{slug}`, `/series/{tmdbId}-{slug}` |
| `actor.$tmdbId.tsx` | `/actor/{tmdbId}-{slug}` (a bare id 301s to the slug) |
| `ott_.$platform.tsx` | `/ott/{platform}`, outside the `/ott` calendar layout |
| `sitemap[.]xml.ts`, `sitemaps.$file.ts` | `/sitemap.xml` and `/sitemaps/{name}.xml` |

Sitemaps must sit at the site root, so those two server routes are the one exception to "server routes live in
`src/routes/api/`". Head tags, JSON-LD and slugs come from `src/lib/seo.ts` and `src/lib/seo-pages.ts`.
