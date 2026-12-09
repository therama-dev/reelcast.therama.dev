import { infiniteQueryOptions, keepPreviousData, queryOptions } from "@tanstack/react-query";
import {
  getActorAnnouncements,
  getAnnouncements,
  getAnnouncementById,
  getAnnouncementShortUrl,
  getAnnouncementTotals,
  getCities,
  getComingSoon,
  getNowShowing,
  getRelatedAnnouncements,
  searchAnnouncements,
} from "./movies.functions";
import type { ArticleStatus, ArticleTag } from "./movies.functions";
import { getAnalytics, getPublicStats, getStatus } from "./status.functions";
import type { AnalyticsDays } from "./status.types";

const STALE = 1000 * 60 * 30;

export const citiesQuery = () =>
  queryOptions({ queryKey: ["cities"], queryFn: () => getCities(), staleTime: STALE });

export const nowShowingQuery = (city: string) =>
  queryOptions({
    queryKey: ["now-showing", city],
    queryFn: () => getNowShowing({ data: { city } }),
    staleTime: STALE,
  });

export const comingSoonQuery = (city: string) =>
  queryOptions({
    queryKey: ["coming-soon", city],
    queryFn: () => getComingSoon({ data: { city } }),
    staleTime: STALE,
  });

export const NEWS_PER_PAGE = [12, 24, 48, 96] as const;
export const NEWS_DEFAULT_PER_PAGE = 24;

export const announcementsQuery = (status: ArticleStatus, page: number, perPage: number) =>
  queryOptions({
    queryKey: ["announcements", status, page, perPage],
    queryFn: () =>
      getAnnouncements({ data: { status, limit: perPage, offset: (page - 1) * perPage } }),
    // Don't hold onto the fallback for long when the API failed.
    staleTime: (q) => (q.state.data?.error ? 0 : 1000 * 60 * 5),
  });

export const announcementsInfiniteQuery = (
  perPage = NEWS_DEFAULT_PER_PAGE,
  tag?: ArticleTag,
) =>
  infiniteQueryOptions({
    queryKey: ["announcements-infinite", "done", perPage, tag ?? "all"],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      getAnnouncements({ data: { status: "done", limit: perPage, offset: pageParam, tag } }),
    getNextPageParam: (lastPage, _allPages, lastOffset) =>
      lastPage.data.length < perPage ? undefined : lastOffset + perPage,
    staleTime: (q) => (q.state.data?.pages.some((p) => p.error) ? 0 : 1000 * 60 * 5),
  });

export const featuredSpotlightQuery = () =>
  queryOptions({
    queryKey: ["featured-spotlight", "avengers-doomsday"],
    queryFn: () => {
      const twoWeeksAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
      const from = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", dateStyle: "short" })
        .format(twoWeeksAgo);
      return getAnnouncements({ data: { status: "done", limit: 24, offset: 0, tag: "featured", from } });
    },
    staleTime: (q) => (q.state.data?.error ? 0 : 1000 * 60 * 5),
  });

export const announcementQuery = (id: string) =>
  queryOptions({
    queryKey: ["announcement", id],
    queryFn: () => getAnnouncementById({ data: { id } }),
    staleTime: (q) => (q.state.data?.error ? 0 : 1000 * 60 * 5),
  });

export const announcementShortUrlQuery = (id: string) =>
  queryOptions({
    queryKey: ["announcement-short-url", id],
    queryFn: () => getAnnouncementShortUrl({ data: { id } }),
    staleTime: (q) => (q.state.data?.shortened ? 1000 * 60 * 60 * 24 : 1000 * 60 * 5),
  });

export const relatedAnnouncementsQuery = (id: string, limit = 6) =>
  queryOptions({
    queryKey: ["announcement-related", id, limit],
    queryFn: () => getRelatedAnnouncements({ data: { id, limit } }),
    staleTime: 1000 * 60 * 5,
  });

export const announcementSearchQuery = (query: string) =>
  queryOptions({
    queryKey: ["announcement-search", query.toLocaleLowerCase()],
    queryFn: () => searchAnnouncements({ data: { query } }),
    staleTime: (q) => (q.state.data?.error ? 0 : 1000 * 60 * 5),
  });

export const STATUS_REFRESH_MS = 30_000;

/** Hidden /status page: always fresh, refetched every 30 seconds while open. */
export const statusQuery = () =>
  queryOptions({
    queryKey: ["status"],
    queryFn: () => getStatus(),
    staleTime: 0,
    refetchInterval: STATUS_REFRESH_MS,
  });

export const analyticsQuery = (days: AnalyticsDays = "30") =>
  queryOptions({
    queryKey: ["status-analytics", days],
    queryFn: () => getAnalytics({ data: { days } }),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    refetchInterval: 60_000,
  });

export const publicStatsQuery = (days: AnalyticsDays = "30") =>
  queryOptions({
    queryKey: ["public-stats", days],
    queryFn: () => getPublicStats({ data: { days } }),
    placeholderData: keepPreviousData,
    staleTime: 1000 * 60 * 5,
  });

export const announcementTotalsQuery = () =>
  queryOptions({
    queryKey: ["announcement-totals"],
    queryFn: () => getAnnouncementTotals(),
    staleTime: (q) => (q.state.data == null ? 0 : 1000 * 60 * 5),
  });

export const actorAnnouncementsQuery = (
  tmdbId: number,
  page = 1,
  perPage = NEWS_DEFAULT_PER_PAGE,
  ottOnly = false,
) =>
  queryOptions({
    queryKey: ["actor-announcements", tmdbId, page, perPage, ottOnly],
    queryFn: () =>
      getActorAnnouncements({
        data: {
          tmdbId,
          limit: perPage,
          offset: (page - 1) * perPage,
          ...(ottOnly ? { ott: true } : {}),
        },
      }),
    placeholderData: keepPreviousData,
    staleTime: (q) => (q.state.data?.error ? 0 : 1000 * 60 * 5),
  });
