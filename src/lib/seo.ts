/**
 * Search helpers for the title, person and platform pages: canonical URLs, slugs, head tags and JSON-LD.
 * Pure functions, safe on the server and the client.
 */

export const SITE_URL = "https://reelcast.therama.dev";
export const SITE_NAME = "Reelcast";
export const DEFAULT_IMAGE = SITE_URL + "/fb_poster_v1.png";

export type MediaType = "movie" | "tv";

/** "Pushpa 2: The Rule" -> "pushpa-2-the-rule". Non-Latin titles keep their letters; empty input gives "". */
export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");
}

/** "{id}-{slug}", or just the id when the name has no usable letters. */
export function idSlug(id: number | string, name: string | null | undefined): string {
  const slug = name ? slugify(name) : "";
  return slug ? `${id}-${slug}` : String(id);
}

/** The leading positive integer of a "{id}-{slug}" path segment, or null. */
export function parseIdSlug(segment: string): number | null {
  const match = /^(\d{1,9})(?:-|$)/.exec(segment);
  if (!match) return null;
  const id = Number(match[1]);
  return id > 0 ? id : null;
}

export const titlePath = (mediaType: MediaType, tmdbId: number, title: string | null | undefined) =>
  `/${mediaType === "tv" ? "series" : "movie"}/${idSlug(tmdbId, title)}`;
export const personPath = (tmdbId: number, name: string | null | undefined) =>
  `/actor/${idSlug(tmdbId, name)}`;
export const platformPath = (slug: string) => `/ott/${slug}`;
export const absoluteUrl = (path: string) => SITE_URL + (path.startsWith("/") ? path : "/" + path);

/** Trim to roughly `max` characters on a word boundary, with an ellipsis when cut. */
export function clip(text: string | null | undefined, max = 160): string {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return (space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.-]+$/, "") + "…";
}

/** ISO 8601 duration for minutes: 142 -> "PT2H22M". */
export function isoDuration(minutes: number | null | undefined): string | undefined {
  if (!minutes || minutes <= 0) return undefined;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return "PT" + (h ? h + "H" : "") + (m ? m + "M" : "");
}

/** JSON for a <script type="application/ld+json">: escapes "<" so text can never close the script. */
export function jsonLdString(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/** Drop null, undefined, empty strings and empty arrays, recursively, so JSON-LD carries only real values. */
export function compact<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .map(compact)
      .filter((v) => v != null && v !== "" && !(Array.isArray(v) && !v.length)) as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      const c = compact(v);
      if (c == null || c === "" || (Array.isArray(c) && !c.length)) continue;
      out[k] = c;
    }
    return out as T;
  }
  return value;
}

export type Crumb = { name: string; path: string };

export function breadcrumbJsonLd(crumbs: Crumb[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: absoluteUrl(c.path),
    })),
  };
}

export type PageHeadInput = {
  title: string;
  description: string;
  path: string;
  image?: string | null;
  type?: "website" | "video.movie" | "video.tv_show" | "profile";
  jsonLd?: unknown[];
  noindex?: boolean;
};

/** Everything a route's head() returns for an indexable page. Title gets the site name appended. */
export function pageHead({
  title,
  description,
  path,
  image,
  type = "website",
  jsonLd = [],
  noindex,
}: PageHeadInput) {
  const fullTitle = title.endsWith(SITE_NAME) ? title : `${title} | ${SITE_NAME}`;
  const url = absoluteUrl(path);
  const img = image || DEFAULT_IMAGE;
  const desc = clip(description, 160);
  return {
    meta: [
      { title: fullTitle },
      { name: "description", content: desc },
      ...(noindex
        ? [{ name: "robots", content: "noindex, follow" }]
        : [{ name: "robots", content: "index, follow, max-image-preview:large" }]),
      { property: "og:title", content: fullTitle },
      { property: "og:description", content: desc },
      { property: "og:url", content: url },
      { property: "og:type", content: type },
      { property: "og:image", content: img },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: fullTitle },
      { name: "twitter:description", content: desc },
      { name: "twitter:image", content: img },
    ],
    links: [{ rel: "canonical", href: url }],
    scripts: jsonLd.map((data) => ({
      type: "application/ld+json",
      children: jsonLdString(compact(data)),
    })),
  };
}

/** Head for a page that has no content to index (unknown id, upstream down). */
export function missingHead(title: string) {
  return {
    meta: [{ title: `${title} | ${SITE_NAME}` }, { name: "robots", content: "noindex, follow" }],
  };
}

/** Cache headers for SSR pages: fresh at the edge for `seconds`, then served stale while it refreshes. */
export function edgeCacheHeaders(seconds: number) {
  return {
    "Cache-Control": `public, max-age=0, s-maxage=${seconds}, stale-while-revalidate=${seconds * 6}`,
  };
}

/** The XML for a sitemap index or a URL set. */
export function sitemapIndexXml(entries: { loc: string; lastmod?: string | null }[]): string {
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    entries
      .map((e) => `  <sitemap><loc>${xmlEscape(e.loc)}</loc>${lastmodTag(e.lastmod)}</sitemap>\n`)
      .join("") +
    "</sitemapindex>\n"
  );
}

export function urlsetXml(entries: { loc: string; lastmod?: string | null }[]): string {
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    entries
      .map((e) => `  <url><loc>${xmlEscape(e.loc)}</loc>${lastmodTag(e.lastmod)}</url>\n`)
      .join("") +
    "</urlset>\n"
  );
}

function lastmodTag(lastmod: string | null | undefined) {
  if (!lastmod) return "";
  const t = Date.parse(lastmod);
  return Number.isNaN(t) ? "" : `<lastmod>${new Date(t).toISOString().slice(0, 10)}</lastmod>`;
}

export function xmlEscape(value: string): string {
  return value.replace(
    /[<>&'"]/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!,
  );
}
