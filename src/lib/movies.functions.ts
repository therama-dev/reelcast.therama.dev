import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { apiGet } from "./movies.server";
import { enrichMoviesWithMdblist } from "./mdblist.server";
import type {
  ActorAnnouncementsResult,
  ActorProfile,
  Announcement,
  AwardEvent,
  BoxOfficeChart,
  City,
  Film,
  IndiaLeaderboardResponse,
  IndiaMovieModalData,
  ListResult,
  OttRelease,
  PublishedArticleVideo,
} from "./movies.types";

const FALLBACK_ERROR = "Movie listings are unavailable right now. Please try again shortly.";

export const getCities = createServerFn({ method: "GET" }).handler(
  async (): Promise<ListResult<City>> => {
    try {
      const r = await apiGet<{ data: City[] }>("/api/v1/cities");
      return { data: r.data.map((c) => ({ slug: c.slug, name: c.name })) };
    } catch (e) {
      console.error(e);
      return { data: [], error: FALLBACK_ERROR };
    }
  },
);

export const getNowShowing = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ city: z.string() }).parse(d))
  .handler(async ({ data }): Promise<ListResult<Film>> => {
    try {
      const r = await apiGet<{ data: Film[] }>(
        `/api/v1/movies/now-showing?city=${encodeURIComponent(data.city)}`,
      );
      return { data: await enrichMoviesWithMdblist(r.data) };
    } catch (e) {
      console.error(e);
      return { data: [], error: FALLBACK_ERROR };
    }
  });

export const getComingSoon = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ city: z.string() }).parse(d))
  .handler(async ({ data }): Promise<ListResult<Film>> => {
    try {
      const r = await apiGet<{ data: Film[] }>(
        `/api/v1/movies/coming-soon?status=all&city=${encodeURIComponent(data.city)}`,
      );
      return { data: await enrichMoviesWithMdblist(r.data) };
    } catch (e) {
      console.error(e);
      return { data: [], error: FALLBACK_ERROR };
    }
  });

/** Fetch every current OTT release row, including publisher evidence, TMDB artwork and ratings. */
export const getOttReleases = createServerFn({ method: "GET" }).handler(
  async (): Promise<ListResult<OttRelease>> => {
    const pageSize = 200;
    const releases: OttRelease[] = [];
    try {
      for (let offset = 0; offset < 2_000; offset += pageSize) {
        const page = await apiGet<{ data: OttRelease[] }>(
          "/api/v1/ott-releases?limit=" + pageSize + "&offset=" + offset,
        );
        releases.push(...page.data);
        if (page.data.length < pageSize) break;
      }
      return { data: releases };
    } catch (e) {
      console.error(e);
      return {
        data: [],
        error: "OTT release listings are unavailable right now. Please try again shortly.",
      };
    }
  },
);

export const ARTICLE_STATUSES = ["done", "pending"] as const;
export type ArticleStatus = (typeof ARTICLE_STATUSES)[number];
export const ARTICLE_TAGS = ["media", "featured", "box_office"] as const;
export type ArticleTag = (typeof ARTICLE_TAGS)[number];
/** Every list the article feed can ask for, including the Originals page. */
export const FEED_TAGS = [...ARTICLE_TAGS, "originals"] as const;
export type FeedTag = (typeof FEED_TAGS)[number];

/** done = AI analysis finished; pending = not analysed yet (queued, retrying or failed). */
const isDone = (a: Announcement) => a.ai.status === "done";

export const getAnnouncements = createServerFn({ method: "GET" })
  .inputValidator((d) =>
    z
      .object({
        limit: z.number().int().min(1).max(100),
        offset: z.number().int().min(0),
        status: z.enum(ARTICLE_STATUSES),
        tag: z.enum(FEED_TAGS).optional(),
        from: z.iso.date().optional(),
        includePinned: z.boolean().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<ListResult<Announcement>> => {
    try {
      const params = new URLSearchParams({
        status: data.status, limit: String(data.limit), offset: String(data.offset),
      });
      if (data.tag) params.set("tag", data.tag);
      if (data.from) params.set("from", data.from);
      if (data.includePinned) params.set("include_pinned", "true");
      const r = await apiGet<Announcement[]>(
        `/ott/announcements?${params}`,
      );
      // An ott-api build without the status filter ignores it; keep each tab to its own articles anyway.
      return { data: r.filter((a) => isDone(a) === (data.status === "done")) };
    } catch (e) {
      console.error(e);
      return { data: [], error: "Articles are unavailable right now. Please try again shortly." };
    }
  });

/** Search published announcements through the existing paginated API. */
export const searchAnnouncements = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ query: z.string().trim().min(1).max(120) }).parse(d))
  .handler(async ({ data }): Promise<ListResult<Announcement>> => {
    try {
      const terms = data.query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
      const matches = new Map<string, Announcement>();
      const limit = 100;
      const maxScan = 5_000;

      // Paginate directly without calling the auth-gated stats endpoint;
      // keep only completed articles in case an older deployment ignores status.
      for (let offset = 0; offset < maxScan && matches.size < 100; offset += limit) {
        const articles = await apiGet<Announcement[]>(
          `/ott/announcements?status=done&limit=${limit}&offset=${offset}`,
        );
        for (const article of articles) {
          if (!isDone(article)) continue;
          const searchable = [
            article.title,
            article.publisher,
            article.source_name,
            article.ai.summary ?? "",
            article.ai.category ?? "",
            ...article.ai.titles.map((title) => title.title),
          ]
            .join(" ")
            .toLocaleLowerCase();
          if (terms.every((term) => searchable.includes(term))) matches.set(article.id, article);
          if (matches.size >= 100) break;
        }
        if (articles.length < limit) break;
      }

      return {
        data: [...matches.values()].sort(
          (a, b) => Date.parse(b.published_at) - Date.parse(a.published_at),
        ),
      };
    } catch (e) {
      console.error(e);
      return { data: [], error: "Article search is unavailable right now. Please try again." };
    }
  });

/** Fetch one article for its first-party detail page. */
export const getAnnouncementById = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ id: z.string().min(1).max(200) }).parse(d))
  .handler(async ({ data }): Promise<{ data: Announcement | null; error?: string }> => {
    // Try a direct lookup when supported by the API deployment.
    for (const path of [
      `/ott/announcements/${encodeURIComponent(data.id)}`,
      `/api/v1/announcements/${encodeURIComponent(data.id)}`,
    ]) {
      try {
        const response = await apiGet<Announcement | { data: Announcement }>(path);
        const article = "data" in response ? response.data : response;
        if (article?.id === data.id) return { data: article };
      } catch {
        // Continue to the other supported API path.
      }
    }

    // Fall back to the paginated list endpoint used by the articles page, so
    // direct article URLs work without requiring a dedicated API detail route.
    try {
      const limit = 100;
      const maxScan = 5_000;
      for (const status of ARTICLE_STATUSES) {
        for (let offset = 0; offset < maxScan; offset += limit) {
          const articles = await apiGet<Announcement[]>(
            `/ott/announcements?status=${status}&limit=${limit}&offset=${offset}`,
          );
          const article = articles.find((candidate) => candidate.id === data.id);
          if (article) return { data: article };
          if (articles.length < limit) break;
        }
      }
    } catch (e) {
      console.error(e);
    }

    return { data: null, error: "This article is unavailable right now." };
  });

export type ShortUrlResult = {
  shortUrl: string;
  longUrl: string;
  shortened: boolean;
  platformUrls?: Partial<Record<string, string>>;
};

/** Resolve (or create) the shortened r.therama.dev share URL for an article, falling back to the canonical URL. */
export const getAnnouncementShortUrl = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }): Promise<ShortUrlResult> => {
    const fallbackUrl = `https://reelcast.therama.dev/article/${data.id}`;
    try {
      const result = await apiGet<ShortUrlResult>(
        `/api/v1/announcements/${encodeURIComponent(data.id)}/short-url?share=menu`,
      );
      if (typeof result?.shortUrl === "string" && /^https?:\/\//i.test(result.shortUrl)) {
        return result;
      }
    } catch (e) {
      console.error(e);
    }
    return { shortUrl: fallbackUrl, longUrl: fallbackUrl, shortened: false };
  });

/** Fetch related articles for an announcement detail page. */
export const getRelatedAnnouncements = createServerFn({ method: "GET" })
  .inputValidator((d) =>
    z
      .object({ id: z.string().min(1).max(200), limit: z.number().int().min(1).max(12).default(6) })
      .parse(d),
  )
  .handler(async ({ data }): Promise<ListResult<Announcement>> => {
    const qs = `?limit=${data.limit}`;
    for (const path of [
      `/ott/announcements/${encodeURIComponent(data.id)}/related${qs}`,
      `/api/v1/announcements/${encodeURIComponent(data.id)}/related${qs}`,
    ]) {
      try {
        const response = await apiGet<Announcement[] | { data: Announcement[] }>(path);
        const items = Array.isArray(response) ? response : response.data;
        if (Array.isArray(items)) return { data: items };
      } catch {
        // Continue to fallback path or fail gracefully with empty list.
      }
    }
    return { data: [] };
  });

/** Article counts per tab, from the API's per-status counts (the list endpoint has no total). */
export const getAnnouncementTotals = createServerFn({ method: "GET" }).handler(
  async (): Promise<Record<ArticleStatus, number> | null> => {
    try {
      const r = await apiGet<{ byStatus: { status: string; n: number }[] }>(
        "/api/v1/announcements/stats",
      );
      const totals = { done: 0, pending: 0 };
      for (const row of r.byStatus) totals[row.status === "done" ? "done" : "pending"] += row.n;
      return totals;
    } catch (e) {
      console.error(e);
      return null;
    }
  },
);

/** Fetch an actor's profile and all announcements they are tagged in. */
export const getActorAnnouncements = createServerFn({ method: "GET" })
  .inputValidator((d) =>
    z
      .object({
        tmdbId: z.number().int().positive(),
        limit: z.number().int().min(1).max(100).default(24),
        offset: z.number().int().min(0).default(0),
        ott: z.boolean().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<ActorAnnouncementsResult> => {
    const params = new URLSearchParams({
      limit: String(data.limit),
      offset: String(data.offset),
    });
    if (data.ott !== undefined) params.set("ott", String(data.ott));
    const qs = params.toString();

    for (const path of [
      `/api/v1/actors/${data.tmdbId}/announcements?${qs}`,
      `/ott/actors/${data.tmdbId}/announcements?${qs}`,
    ]) {
      try {
        const res = await apiGet<{
          actor: ActorProfile;
          count: number;
          total: number;
          data: Announcement[];
        }>(path);
        return {
          actor: res.actor,
          total: res.total ?? res.data.length,
          data: res.data,
        };
      } catch (e) {
        const message = e instanceof Error ? e.message : "";
        if (message.includes("HTTP 404")) {
          return { actor: null, total: 0, data: [], error: "Actor not found." };
        }
      }
    }
    return {
      actor: null,
      total: 0,
      data: [],
      error: "Actor articles are unavailable right now. Please try again shortly.",
    };
  });

export const getPublishedArticleVideo = createServerFn({ method: "GET" })
  .inputValidator((value) => z.object({ id: z.guid() }).parse(value))
  .handler(async ({ data }): Promise<PublishedArticleVideo | null> => {
    try {
      const response = await apiGet<{ data: PublishedArticleVideo | null }>(
        "/api/v1/article-videos/" + encodeURIComponent(data.id), { "cache-control": "no-cache" }, 4000,
      );
      return response.data;
    } catch {
      return null;
    }
  });

export const getBoxOfficeChart = createServerFn({ method: "GET" })
  .inputValidator((d) =>
    z
      .object({
        market: z.enum(["domestic", "worldwide"]).default("domestic"),
        limit: z.number().int().min(1).max(25).default(10),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<{ data: BoxOfficeChart | null; error?: string }> => {
    try {
      const params = new URLSearchParams({
        market: data.market,
        limit: String(data.limit),
      });
      const r = await apiGet<{ data: BoxOfficeChart }>(`/api/v1/box-office?${params}`);
      return { data: r.data };
    } catch (e) {
      console.error(e);
      return { data: null, error: "Box Office Mojo chart is unavailable right now." };
    }
  });

export const getIndiaBoxOfficeChart = createServerFn({ method: "GET" })
  .inputValidator((d) =>
    z
      .object({
        limit: z.number().int().min(1).max(50).default(10),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<{ data: IndiaLeaderboardResponse | null; error?: string }> => {
    try {
      const params = new URLSearchParams({ limit: String(data.limit) });
      const r = await apiGet<{ data: IndiaLeaderboardResponse }>(`/api/v1/box-office/india?${params}`);
      return { data: r.data };
    } catch (e) {
      console.error(e);
      return { data: null, error: "India box office data is unavailable right now." };
    }
  });

export const getIndiaMovieModal = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ cpid: z.number().int().positive() }).parse(d))
  .handler(async ({ data }): Promise<IndiaMovieModalData | null> => {
    try {
      const r = await apiGet<{ data: IndiaMovieModalData }>(
        `/api/v1/box-office/india/movies/${data.cpid}`,
      );
      return r.data;
    } catch {
      return null;
    }
  });

const AWARD_TOPICS = ["oscars", "golden-globes"] as const;

/** Nominations (or shortlists) for one awards season. */
export const getAwardEvent = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ topic: z.enum(AWARD_TOPICS) }).parse(d))
  .handler(async ({ data }): Promise<{ data: AwardEvent | null; error?: string }> => {
    try {
      const r = await apiGet<{ data: AwardEvent }>(`/api/v1/awards/${data.topic}`);
      return { data: r.data?.categories ? r.data : null };
    } catch (e) {
      console.error(e);
      return { data: null, error: "Nominations are unavailable right now. Please try again shortly." };
    }
  });

/** Stories tagged with an awards season, newest first; `title` narrows to headlines naming it. */
export const getAwardArticles = createServerFn({ method: "GET" })
  .inputValidator((d) =>
    z
      .object({
        topic: z.enum(AWARD_TOPICS),
        limit: z.number().int().min(1).max(100),
        offset: z.number().int().min(0),
        title: z.string().trim().max(120).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<ListResult<Announcement>> => {
    try {
      const params = new URLSearchParams({
        topic: data.topic, limit: String(data.limit), offset: String(data.offset),
      });
      if (data.title) params.set("q", data.title);
      return { data: await apiGet<Announcement[]>(`/ott/announcements?${params}`) };
    } catch (e) {
      console.error(e);
      return { data: [], error: "Articles are unavailable right now. Please try again shortly." };
    }
  });
