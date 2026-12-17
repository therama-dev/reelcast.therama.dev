import { apiGet } from "./movies.server";
import type { Poll } from "./polls";
import type { TitlePage } from "./seo.types";

// Posters for poll options, by TMDB id. ReelCast's own backend answers for titles it already
// tracks; with TMDB_API_KEY set (a v3 key or a v4 read token) every other mapped title resolves
// straight from TMDB. Anything else gets the title-card fallback.
const HIT_TTL_MS = 12 * 60 * 60 * 1000;
const MISS_TTL_MS = 30 * 60 * 1000;
const cache = new Map<number, { url: string | null; expires: number }>();
const pending = new Map<number, Promise<string | null>>();

async function fromReelcast(tmdbId: number): Promise<string | null> {
  try {
    const res = await apiGet<{ data: TitlePage | null }>(
      `/api/v1/titles/movie/${tmdbId}`,
      {},
      5_000,
    );
    return res.data?.posterUrl ?? null;
  } catch {
    return null;
  }
}

async function fromTmdb(tmdbId: number): Promise<string | null> {
  const key = process.env["TMDB_API_KEY"]?.trim();
  if (!key) return null;
  const bearer = key.startsWith("eyJ");
  const url = new URL(`https://api.themoviedb.org/3/movie/${tmdbId}`);
  if (!bearer) url.searchParams.set("api_key", key);
  try {
    const res = await fetch(url, {
      headers: {
        accept: "application/json",
        ...(bearer ? { authorization: `Bearer ${key}` } : {}),
      },
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { poster_path?: string | null };
    return body.poster_path ? `https://image.tmdb.org/t/p/w500${body.poster_path}` : null;
  } catch {
    return null;
  }
}

export async function posterUrl(tmdbId: number): Promise<string | null> {
  const hit = cache.get(tmdbId);
  if (hit && hit.expires > Date.now()) return hit.url;
  let job = pending.get(tmdbId);
  if (!job) {
    job = (async () => (await fromReelcast(tmdbId)) ?? (await fromTmdb(tmdbId)))().then((url) => {
      cache.set(tmdbId, { url, expires: Date.now() + (url ? HIT_TTL_MS : MISS_TTL_MS) });
      pending.delete(tmdbId);
      return url;
    });
    pending.set(tmdbId, job);
  }
  return job;
}

// Titles with no hand-matched TMDB id (most Golden Globes nominees) are looked up by name, and
// only an exact title match from the last two years is trusted, so a near miss shows a title card.
const searched = new Map<string, { url: string | null; expires: number }>();

function tmdbFetch(path: string, params: Record<string, string>): Promise<Response> | null {
  const key = process.env["TMDB_API_KEY"]?.trim();
  if (!key) return null;
  const bearer = key.startsWith("eyJ");
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  if (!bearer) url.searchParams.set("api_key", key);
  return fetch(url, {
    headers: { accept: "application/json", ...(bearer ? { authorization: `Bearer ${key}` } : {}) },
    signal: AbortSignal.timeout(5_000),
  });
}

const norm = (t: string) =>
  t
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

async function searchPoster(title: string, media: "movie" | "tv"): Promise<string | null> {
  const cacheKey = `${media}:${title}`;
  const hit = searched.get(cacheKey);
  if (hit && hit.expires > Date.now()) return hit.url;
  let url: string | null = null;
  try {
    const res = await tmdbFetch(`/search/${media}`, { query: title, include_adult: "false" });
    if (res?.ok) {
      type Result = {
        title?: string;
        name?: string;
        poster_path?: string | null;
        release_date?: string;
        first_air_date?: string;
      };
      const body = (await res.json()) as { results?: Result[] };
      const wanted = norm(title);
      const match = (body.results ?? []).find((r) => {
        const year = Number((r.release_date ?? r.first_air_date ?? "").slice(0, 4));
        // TV series can have started years ago (The Bear, Slow Horses), so only films are dated.
        const recent = media === "tv" || year >= 2025;
        return norm(r.title ?? r.name ?? "") === wanted && recent && r.poster_path;
      });
      url = match?.poster_path ? `https://image.tmdb.org/t/p/w500${match.poster_path}` : null;
    }
  } catch {
    url = null;
  }
  searched.set(cacheKey, { url, expires: Date.now() + (url ? HIT_TTL_MS : MISS_TTL_MS) });
  return url;
}

/**
 * Image per option id: the poster or photo from the one-time TMDB map, else a live lookup for a
 * film or series the map hasn't matched yet; null leaves the title card.
 */
export async function optionImage(o: {
  image: string | null;
  film: string;
  media: "movie" | "tv" | null;
  tmdbId: number | null;
}): Promise<string | null> {
  if (o.image) return o.image;
  if (o.media === "movie" && o.tmdbId) return posterUrl(o.tmdbId);
  return o.media ? searchPoster(o.film, o.media) : null;
}

export async function pollPosters(poll: Poll): Promise<Record<string, string | null>> {
  const entries = await Promise.all(
    poll.options.map(async (o) => [o.id, await optionImage(o)] as const),
  );
  return Object.fromEntries(entries);
}

/** A smaller rendition of a TMDB poster, for drawing share images quickly. */
export function smallPoster(url: string, size = "w342"): string {
  return url.replace(/(image\.tmdb\.org\/t\/p\/)[^/]+\//, `$1${size}/`);
}
