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

/** Poster URL per option id; null where the film has no TMDB match or no poster yet. */
export async function pollPosters(poll: Poll): Promise<Record<string, string | null>> {
  const entries = await Promise.all(
    poll.options.map(async (o) => [o.id, o.tmdbId ? await posterUrl(o.tmdbId) : null] as const),
  );
  return Object.fromEntries(entries);
}

/** A smaller rendition of a TMDB poster, for drawing share images quickly. */
export function smallPoster(url: string, size = "w342"): string {
  return url.replace(/(image\.tmdb\.org\/t\/p\/)[^/]+\//, `$1${size}/`);
}
