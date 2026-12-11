import { matches, parseReportSearch, type ReportPeriod, type ReportSearch } from "./report-period";

export const contentFilters = ["publisher", "article", "platform", "city"] as const;
export type ContentFilter = typeof contentFilters[number];
export type ContentSearch = ReportSearch & Partial<Record<ContentFilter, string>>;
type Pair<T> = { current: T; previous: T | null };
export type Daily<T> = Pair<T> & { day: string; previousDay: string | null };
export type Counts = { count: number; originals: number; matched: number; needsReview: number };
export type Reach = { views: number; visitors: number };
export type CountGroup = Pair<Counts> & { key: string; label: string };
export type ContentItem = {
  id: string; key: string | null; label: string | null; day: string; title: string;
  bucket: "current" | "previous"; type: string | null;
  original: boolean; matched: boolean; review: boolean;
};
export type CountReport = { totals: Pair<Counts>; daily: Daily<Counts>[]; groups: CountGroup[]; items: ContentItem[] };
type Article = { id: string; title: string; url: string; publisher: string; publishedAt: string | null };
export type ContentReport = {
  siteUrl: string;
  current: ReportPeriod;
  previous: ReportPeriod | null;
  partial: boolean;
  publishing: CountReport;
  reach: {
    totals: Pair<Reach>;
    daily: Daily<Reach>[];
    articles: (Pair<Reach> & Article)[];
    article: Article | null;
    firstRecordedAt: string | null;
    comparisonCovered: boolean;
  };
  ott: CountReport;
  theatrical: CountReport;
};

export function parseContentSearch(search: Record<string, unknown>): ContentSearch {
  const { publisher, article, platform, city } = search;
  return {
    ...parseReportSearch(search),
    ...(matches(/^.{1,240}$/, publisher) && { publisher }),
    ...(matches(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i, article) && { article }),
    ...(matches(/^.{1,100}$/, platform) && { platform }),
    ...(matches(/^[a-z0-9-]{1,80}$/, city) && { city }),
  };
}
