import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { apiGet } from "./movies.server";
import type { PageResult, PersonPage, PlatformPage, TitlePage } from "./seo.types";

const UNAVAILABLE = "This page is unavailable right now. Please try again shortly.";

/** One backend read for a page: a 404 is reported as notFound, anything else as an outage. */
async function pageGet<T>(path: string): Promise<PageResult<T>> {
  try {
    const res = await apiGet<{ data: T }>(path);
    return { data: res.data };
  } catch (e) {
    const message = e instanceof Error ? e.message : "";
    if (/HTTP (404|400)\b/.test(message)) return { data: null, notFound: true };
    console.error(e);
    return { data: null, error: UNAVAILABLE };
  }
}

export const getTitlePage = createServerFn({ method: "GET" })
  .inputValidator((d) =>
    z.object({ mediaType: z.enum(["movie", "tv"]), tmdbId: z.number().int().positive() }).parse(d),
  )
  .handler(({ data }) => pageGet<TitlePage>(`/api/v1/titles/${data.mediaType}/${data.tmdbId}`));

export const getPersonPage = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ tmdbId: z.number().int().positive() }).parse(d))
  .handler(({ data }) => pageGet<PersonPage>(`/api/v1/people/${data.tmdbId}`));

export const getPlatformPage = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ slug: z.string().regex(/^[a-z0-9-]{1,60}$/) }).parse(d))
  .handler(({ data }) => pageGet<PlatformPage>(`/api/v1/ott-platforms/${data.slug}/titles`));

/** Platforms that have a page, for crawlable links from the OTT calendar. Empty when unavailable. */
export const getPlatformLinks = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ slug: string; name: string }[]> => {
    try {
      const res = await apiGet<{ data: { id: string; name: string }[] }>(
        "/api/v1/seo/sitemap/platforms",
      );
      return res.data.map((p) => ({ slug: p.id, name: p.name }));
    } catch (e) {
      console.error(e);
      return [];
    }
  },
);
