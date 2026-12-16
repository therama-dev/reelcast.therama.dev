import { infiniteQueryOptions, keepPreviousData, queryOptions } from "@tanstack/react-query";
import {
  getActorAnnouncements,
  getAnnouncements,
  getAnnouncementById,
  getAnnouncementShortUrl,
  getAnnouncementTotals,
  getAwardArticles,
  getAwardEvent,
  getBoxOfficeChart,
  getCities,
  getComingSoon,
  getIndiaBoxOfficeChart,
  getIndiaMovieModal,
  getNowShowing,
  getRelatedAnnouncements,
  searchAnnouncements,
} from "./movies.functions";
import type { ArticleStatus, ArticleTag } from "./movies.functions";
import type { AwardTopic, BoxOfficeMarket } from "./movies.types";
import { getPublicStats } from "./status.functions";
import { getPersonPage, getPlatformLinks, getPlatformPage, getTitlePage } from "./seo.functions";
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
    queryKey: ["featured-spotlight"],
    queryFn: () => {
      const twoWeeksAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
      const from = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", dateStyle: "short" })
        .format(twoWeeksAgo);
      return getAnnouncements({ data: { status: "done", limit: 24, offset: 0, tag: "featured", from, includePinned: true } });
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

export const boxOfficeChartQuery = (market: BoxOfficeMarket = "domestic", limit = 10) =>
  queryOptions({
    queryKey: ["box-office-chart", market, limit],
    queryFn: () => getBoxOfficeChart({ data: { market, limit } }),
    staleTime: (q) => (q.state.data?.error ? 0 : 1000 * 60 * 30),
  });

export const indiaBoxOfficeChartQuery = (limit = 10) =>
  queryOptions({
    queryKey: ["india-box-office-chart", limit],
    queryFn: () => getIndiaBoxOfficeChart({ data: { limit } }),
    staleTime: (q) => (q.state.data?.error || !q.state.data?.data ? 0 : 1000 * 60 * 30),
  });

export const indiaMovieModalQuery = (cpid: number | null) =>
  queryOptions({
    queryKey: ["india-box-office-modal", cpid],
    queryFn: () => getIndiaMovieModal({ data: { cpid: cpid! } }),
    enabled: cpid != null && cpid > 0,
    staleTime: 1000 * 60 * 30,
  });

export const AWARD_ARTICLES_PER_PAGE = 20;

export const awardEventQuery = (topic: AwardTopic) =>
  queryOptions({
    queryKey: ["award-event", topic],
    queryFn: () => getAwardEvent({ data: { topic } }),
    staleTime: (q) => (q.state.data?.error ? 0 : STALE),
  });

export const awardArticlesQuery = (topic: AwardTopic, title?: string) =>
  infiniteQueryOptions({
    queryKey: ["award-articles", topic, title ?? ""],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      getAwardArticles({
        data: { topic, limit: AWARD_ARTICLES_PER_PAGE, offset: pageParam, ...(title ? { title } : {}) },
      }),
    getNextPageParam: (lastPage, _allPages, lastOffset) =>
      lastPage.data.length < AWARD_ARTICLES_PER_PAGE ? undefined : lastOffset + AWARD_ARTICLES_PER_PAGE,
    staleTime: (q) => (q.state.data?.pages.some((p) => p.error) ? 0 : 1000 * 60 * 5),
  });

const PAGE_STALE = 1000 * 60 * 10;

export const titlePageQuery = (mediaType: "movie" | "tv", tmdbId: number) =>
  queryOptions({
    queryKey: ["title-page", mediaType, tmdbId],
    queryFn: () => getTitlePage({ data: { mediaType, tmdbId } }),
    staleTime: (q) => (q.state.data?.error ? 0 : PAGE_STALE),
  });

export const personPageQuery = (tmdbId: number) =>
  queryOptions({
    queryKey: ["person-page", tmdbId],
    queryFn: () => getPersonPage({ data: { tmdbId } }),
    staleTime: (q) => (q.state.data?.error ? 0 : PAGE_STALE),
  });

export const platformPageQuery = (slug: string) =>
  queryOptions({
    queryKey: ["platform-page", slug],
    queryFn: () => getPlatformPage({ data: { slug } }),
    staleTime: (q) => (q.state.data?.error ? 0 : PAGE_STALE),
  });

export const platformLinksQuery = () =>
  queryOptions({
    queryKey: ["platform-links"],
    queryFn: () => getPlatformLinks(),
    staleTime: STALE,
  });
