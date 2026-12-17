import { apiGet } from "./movies.server";
import {
  absoluteUrl,
  personPath,
  platformPath,
  sitemapIndexXml,
  titlePath,
  urlsetXml,
} from "./seo";
import type { SitemapEntry } from "./seo.types";
import { awardPath, pollPath } from "./polls";
import { serverCatalog } from "./poll-store.server";

/** The sitemaps listed in /sitemap.xml, each served at /sitemaps/{name}.xml. */
export const SITEMAPS = ["pages", "movies", "series", "people", "platforms", "articles"] as const;
export type SitemapName = (typeof SITEMAPS)[number];

/** Indexable pages that are not built from an id. */
export const STATIC_PAGES = [
  "/",
  "/now-showing",
  "/ott",
  "/calendar",
  "/box-office",
  "/oscars",
  "/polls",
  "/golden-globes",
  "/stats",
  "/about",
];

const ARTICLE_LIMIT = 1_000;

const XML_HEADERS = { "Content-Type": "application/xml; charset=utf-8" };
const CACHED = {
  ...XML_HEADERS,
  "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
};

export function sitemapIndexResponse() {
  return new Response(
    sitemapIndexXml(SITEMAPS.map((name) => ({ loc: absoluteUrl(`/sitemaps/${name}.xml`) }))),
    {
      headers: CACHED,
    },
  );
}

async function entries(kind: "movies" | "series" | "people" | "platforms") {
  return (await apiGet<{ data: SitemapEntry[] }>(`/api/v1/seo/sitemap/${kind}`, {}, 30_000)).data;
}

async function articleUrls() {
  const urls: { loc: string; lastmod: string | null }[] = [];
  for (let offset = 0; offset < ARTICLE_LIMIT; offset += 100) {
    const page = await apiGet<{ id: string; published_at: string | null }[]>(
      `/ott/announcements?status=done&limit=100&offset=${offset}`,
    );
    urls.push(
      ...page.map((a) => ({ loc: absoluteUrl(`/article/${a.id}`), lastmod: a.published_at })),
    );
    if (page.length < 100) break;
  }
  return urls;
}

/** The URL set for one sitemap. Throws when the backend cannot be read. */
export async function sitemapUrls(
  name: SitemapName,
): Promise<{ loc: string; lastmod?: string | null }[]> {
  switch (name) {
    case "pages": {
      // The poll pages come from ott-ingest's catalog; without it the other pages still list.
      const catalog = await serverCatalog().catch(() => null);
      return [
        ...STATIC_PAGES,
        ...(catalog?.awards.map((a) => awardPath(a.id)) ?? []),
        ...(catalog?.polls.map((p) => pollPath(p)) ?? []),
      ].map((p) => ({
        loc: absoluteUrl(p),
      }));
    }
    case "movies":
    case "series": {
      const mediaType = name === "movies" ? "movie" : "tv";
      return (await entries(name)).map((e) => ({
        loc: absoluteUrl(titlePath(mediaType, Number(e.id), e.name)),
        lastmod: e.lastmod,
      }));
    }
    case "people":
      return (await entries("people")).map((e) => ({
        loc: absoluteUrl(personPath(Number(e.id), e.name)),
        lastmod: e.lastmod,
      }));
    case "platforms":
      return (await entries("platforms")).map((e) => ({
        loc: absoluteUrl(platformPath(e.id)),
        lastmod: e.lastmod,
      }));
    case "articles":
      return articleUrls();
  }
}

/**
 * /sitemaps/{name}.xml. An unknown name is a 404. A backend failure is a 503 with Retry-After, so crawlers keep
 * the last good copy instead of reading an empty sitemap.
 */
export async function sitemapResponse(file: string) {
  const name = file.replace(/\.xml$/, "") as SitemapName;
  if (!file.endsWith(".xml") || !SITEMAPS.includes(name)) {
    return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain" } });
  }
  try {
    return new Response(urlsetXml(await sitemapUrls(name)), { headers: CACHED });
  } catch (e) {
    console.error(e);
    return new Response("Sitemap temporarily unavailable", {
      status: 503,
      headers: { "Content-Type": "text/plain", "Retry-After": "600", "Cache-Control": "no-store" },
    });
  }
}
