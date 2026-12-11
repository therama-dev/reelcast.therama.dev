import { matches, parseReportSearch, type ReportPeriod, type ReportSearch } from "./report-period";

export const audienceFilters = ["source", "page", "country", "city", "campaign"] as const;
export type AudienceFilter = typeof audienceFilters[number];
export type AudienceSearch = Partial<Record<AudienceFilter, string>> & ReportSearch;
export type Metrics = { visitors: number; sessions: number; pageviews: number };
type MetricPair = { current: Metrics; previous: Metrics | null };
export type Breakdown = MetricPair & { key: string; label: string };

export type AudienceReport = {
  timeZone: string;
  current: ReportPeriod;
  previous: ReportPeriod | null;
  partial: boolean;
  firstRecordedAt: string | null;
  comparisonCovered: boolean;
  summary: MetricPair;
  daily: (MetricPair & { day: string; previousDay: string | null })[];
  breakdowns: Record<"sources" | "pages" | "countries" | "cities" | "campaigns", Breakdown[]>;
};

export function parseAudienceSearch(search: Record<string, unknown>): AudienceSearch {
  const source = search["source"];
  const page = search["page"];
  const country = search["country"];
  const city = search["city"];
  const campaign = search["campaign"];
  return {
    ...parseReportSearch(search),
    ...(matches(/^(direct|(?:utm|referrer):.{1,160})$/, source) && { source }),
    ...(matches(/^\/.{0,499}$/, page) && { page }),
    ...(matches(/^(?:[A-Z]{2}|unknown)$/, country) && { country }),
    ...(matches(/^(?:[A-Z]{2}|unknown)$/, country) && matches(/^.{1,120}$/, city) && { city }),
    ...(matches(/^(direct|(?:utm|referrer):.{1,160})$/, source) && matches(/^.{1,160}$/, campaign) && { campaign }),
  };
}
