import { notFound, redirect } from "@tanstack/react-router";
import type { QueryClient } from "@tanstack/react-query";
import { personPageQuery, platformPageQuery, titlePageQuery } from "./queries";
import { edgeCacheHeaders, idSlug, parseIdSlug, type MediaType } from "./seo";

/** Pages that rendered real data are cached at the edge; outages and 404s are not. */
export const pageCacheHeaders = (ok: boolean) =>
  ok ? edgeCacheHeaders(900) : { "Cache-Control": "no-store" };

/**
 * Shared loader for "{id}-{slug}" pages: a 404 for bad ids or pages the backend does not have, and a 301 to
 * the canonical slug when the path's slug is missing or out of date. An outage returns the error to render.
 */
async function loadBySlug<T>(
  rawId: string,
  base: string,
  fetchPage: (id: number) => Promise<{ data: T | null; notFound?: boolean; error?: string }>,
  nameOf: (data: T) => string,
) {
  const id = parseIdSlug(rawId);
  if (!id) throw notFound();
  const result = await fetchPage(id);
  if (result.notFound) throw notFound();
  if (result.data) {
    const canonical = idSlug(id, nameOf(result.data));
    if (rawId !== canonical) throw redirect({ href: `${base}/${canonical}`, statusCode: 301 });
  }
  return result;
}

export function loadTitleRoute(queryClient: QueryClient, mediaType: MediaType, rawId: string) {
  return loadBySlug(
    rawId,
    mediaType === "tv" ? "/series" : "/movie",
    (id) => queryClient.ensureQueryData(titlePageQuery(mediaType, id)),
    (d) => d.title,
  );
}

export function loadPersonRoute(queryClient: QueryClient, rawId: string) {
  return loadBySlug(
    rawId,
    "/actor",
    (id) => queryClient.ensureQueryData(personPageQuery(id)),
    (d) => d.name,
  );
}

export async function loadPlatformRoute(queryClient: QueryClient, rawSlug: string) {
  const slug = rawSlug.toLowerCase();
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) throw notFound();
  if (slug !== rawSlug) throw redirect({ href: `/ott/${slug}`, statusCode: 301 });
  const result = await queryClient.ensureQueryData(platformPageQuery(slug));
  if (result.notFound) throw notFound();
  return result;
}
