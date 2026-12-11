import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { ChevronRight, ExternalLink, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminLink } from "./AdminLink";
import { ReportDateFilters, ReportPeriodLabel } from "./ReportDateFilters";
import { ReportTrend } from "./ReportTrend";
import { contentFilters, type ContentFilter, type ContentItem, type ContentReport, type ContentSearch, type CountReport } from "./content-types";
import { api } from "./queries";
import { completeDays } from "./report-period";
import { contentRoute, type createAdminRouter } from "./router";

const route = "/v2/analytics/content" as const;
type AdminRouter = ReturnType<typeof createAdminRouter>;
const number = new Intl.NumberFormat("en-IN");
const dayFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" });
const indiaTimestamp = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
const filterLabels: Record<ContentFilter, string> = { publisher: "Publisher", article: "Article", platform: "Platform", city: "City" };
const trendLabels = {
  publishing: "Published articles", originals: "ReelCast-authored articles", views: "Article views",
  visitors: "Article visitors", ott: "OTT release entries", theatrical: "Theatrical titles",
} as const;

function refine(search: ContentSearch, key: ContentFilter, value?: string) {
  const next = { ...search };
  if (key === "publisher") delete next.article;
  if (value) next[key] = value;
  else delete next[key];
  return next;
}

function FilterLink({ search, filter, value, children }: {
  search: ContentSearch; filter: ContentFilter; value: string; children: ReactNode;
}) {
  return (
    <AdminLink to={route} search={refine(search, filter, value)}
      className="inline-flex items-center gap-1 break-words text-primary hover:underline">
      <span>{children}</span><ChevronRight aria-hidden="true" className="size-3 shrink-0" />
    </AdminLink>
  );
}

function MetricTile({ label, current, previous }: { label: string; current: number; previous?: number | null }) {
  return (
    <section aria-label={label} className="space-y-1 rounded-xl border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="font-display text-3xl font-semibold tabular-nums">{number.format(current)}</p>
      {previous != null && <p className="text-sm text-muted-foreground">Previous {number.format(previous)}</p>}
    </section>
  );
}

function ContentTrend({ report, selectedArticle }: { report: ContentReport; selectedArticle: boolean }) {
  const [metric, setMetric] = useState<keyof typeof trendLabels>(selectedArticle ? "views" : "publishing");
  const points = metric === "views" || metric === "visitors"
    ? report.reach.daily.map(({ day, previousDay, current, previous }) => ({
      day, previousDay, current: current[metric], previous: previous?.[metric] ?? null,
    }))
    : report[metric === "originals" ? "publishing" : metric].daily.map(({ day, previousDay, current, previous }) => ({
      day, previousDay, current: current[metric === "originals" ? "originals" : "count"],
      previous: previous?.[metric === "originals" ? "originals" : "count"] ?? null,
    }));
  return (
    <ReportTrend points={points} label={trendLabels[metric]} compare={Boolean(report.previous)}>
      <select className="rounded-md border bg-background px-2 py-1.5" value={metric}
        onChange={(event) => setMetric(event.target.value as keyof typeof trendLabels)}>
        {(Object.keys(trendLabels) as (keyof typeof trendLabels)[]).map((key) => <option key={key} value={key}>{trendLabels[key]}</option>)}
      </select>
    </ReportTrend>
  );
}

function ArticleReach({ report, search }: { report: ContentReport; search: ContentSearch }) {
  const { reach, previous } = report;
  const period = { from: report.current.from, to: report.current.to, ...(search.compare && { compare: search.compare }) };
  return (
    <section aria-label="Traffic by article" className="min-w-0 space-y-3 rounded-xl border bg-card p-4">
      <h2 className="font-display text-lg font-semibold">Traffic by article</h2>
      <p className="text-sm text-muted-foreground">Top 20 by views in the selected period. Older articles can still earn views.</p>
      {reach.article && (
        <div className="space-y-1 rounded-lg border p-3">
          <h3 className="font-semibold">{reach.article.title}</h3>
          <p className="text-sm text-muted-foreground">
            {reach.article.publisher}{reach.article.publishedAt && " · Published " + indiaTimestamp.format(new Date(reach.article.publishedAt))}
          </p>
          <div className="flex flex-wrap gap-3 text-sm">
            <AdminLink to="/v2/analytics/audience" search={{ ...period, page: "/article/" + reach.article.id }}
              className="text-primary underline">Explore this article in Audience</AdminLink>
            <a href={reach.article.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary underline">
              Open article <ExternalLink className="size-3" aria-hidden="true" />
            </a>
          </div>
        </div>
      )}
      {reach.articles.length === 0 ? <p className="text-sm text-muted-foreground">No matching article views.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b text-xs text-muted-foreground">
              <th className="py-2 text-left">Article</th><th className="px-2 text-right">Visitors</th><th className="px-2 text-right">Views</th>
              {previous && <th className="text-right">Previous views</th>}
            </tr></thead>
            <tbody>
              {reach.articles.map((article) => (
                <tr key={article.id} className="border-b last:border-0">
                  <th scope="row" className="py-2 pr-2 text-left font-medium">
                    <FilterLink search={search} filter="article" value={article.id}>{article.title}</FilterLink>
                    <p className="text-xs font-normal text-muted-foreground">{article.publisher}</p>
                  </th>
                  <td className="px-2 text-right tabular-nums">{number.format(article.current.visitors)}</td>
                  <td className="px-2 text-right tabular-nums">{number.format(article.current.views)}</td>
                  {previous && <td className="text-right tabular-nums">{number.format(article.previous?.views ?? 0)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function ItemList({ items, showPrevious, render }: {
  items: ContentItem[]; showPrevious: boolean; render: (item: ContentItem) => ReactNode;
}) {
  const [bucket, setBucket] = useState<ContentItem["bucket"]>("current");
  const active = showPrevious ? bucket : "current";
  const visible = items.filter((item) => item.bucket === active);
  return (
    <div className="space-y-2 border-t pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Latest 12 in period</h3>
        {showPrevious && (
          <div role="group" aria-label="Records period" className="flex gap-1">
            {(["current", "previous"] as const).map((key) => (
              <Button key={key} variant={active === key ? "secondary" : "ghost"} size="sm" className="capitalize"
                aria-pressed={active === key} onClick={() => setBucket(key)}>{key}</Button>
            ))}
          </div>
        )}
      </div>
      {!visible.length && <p className="text-sm text-muted-foreground">No matching records in this period.</p>}
      <ul className="divide-y">
        {visible.map((item) => <li key={item.id} className="space-y-1 py-2 text-sm">{render(item)}</li>)}
      </ul>
    </div>
  );
}

function CoveragePanel({ mode, report, search }: {
  mode: "publishing" | "ott" | "theatrical"; report: ContentReport; search: ContentSearch;
}) {
  const results: CountReport = report[mode];
  const compare = Boolean(report.previous);
  const publishing = mode === "publishing";
  const streaming = mode === "ott";
  const title = publishing ? "Publishing by publisher" : streaming ? "OTT coverage by platform" : "Theatrical coverage by city";
  const filter = publishing ? "publisher" : streaming ? "platform" : "city";
  const current = results.totals.current;
  const selected = search[filter];
  const calendar = publishing ? null : new URL(streaming ? "/ott" : "/calendar", report.siteUrl);
  if (calendar) {
    calendar.searchParams.set("date", report.current.from);
    calendar.searchParams.set("view", "day");
    if (selected) calendar.searchParams.set(filter, selected);
  }
  return (
    <section aria-label={title} className="min-w-0 space-y-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold">{title}</h2>
        {calendar && <a href={calendar.href} target="_blank" rel="noreferrer" className="text-sm text-primary underline">Open calendar</a>}
      </div>
      <p className="text-sm text-muted-foreground">
        {publishing ? number.format(current.originals) + " ReelCast-authored articles in the current window."
          : number.format(current.matched) + " matched to TMDB" + (streaming ? " · " + number.format(current.needsReview) + " need review" : "")}
      </p>
      {mode === "theatrical" && <p className="text-sm text-muted-foreground">A title can appear in several cities. The overall total counts it once.</p>}
      {results.groups.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b text-xs text-muted-foreground">
              <th className="py-2 text-left">{filterLabels[filter]}</th>
              <th className="px-2 text-right">Current</th>
              {compare && <th className="px-2 text-right">Previous</th>}
              {streaming && <th className="px-2 text-right">Needs review</th>}
            </tr></thead>
            <tbody>
              {results.groups.map((group) => (
                <tr key={group.key} className="border-b last:border-0">
                  <th scope="row" className="py-2 text-left font-medium">
                    <FilterLink search={search} filter={filter} value={group.key}>{group.label}</FilterLink>
                  </th>
                  <td className="px-2 text-right tabular-nums">{number.format(group.current.count)}</td>
                  {compare && <td className="px-2 text-right tabular-nums">{number.format(group.previous?.count ?? 0)}</td>}
                  {streaming && <td className="px-2 text-right tabular-nums">{number.format(group.current.needsReview)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ItemList items={results.items} showPrevious={compare} render={(item) => {
        const dayLink = calendar ? new URL(calendar) : null;
        if (dayLink) {
          dayLink.searchParams.set("date", item.day);
          if (item.key) dayLink.searchParams.set(filter, item.key);
        }
        return (
          <>
            {publishing ? <FilterLink search={search} filter="article" value={item.id}>{item.title}</FilterLink>
              : <span className="font-medium">{item.title}</span>}
            <p className="text-xs text-muted-foreground">
              {[
                dayFormat.format(new Date(item.day)), item.label,
                publishing ? (item.original ? "ReelCast-authored" : null) : item.type === "tv" ? "Series" : item.type,
                item.review ? "Needs date review" : null,
              ].filter(Boolean).join(" · ")}
              {dayLink && <a href={dayLink.href} target="_blank" rel="noreferrer"
                className="ml-2 text-primary underline" aria-label={"Open calendar for " + item.title}>Calendar</a>}
            </p>
          </>
        );
      }} />
    </section>
  );
}

export function ContentReach() {
  const search = contentRoute.useSearch<AdminRouter>();
  const navigate = useNavigate();
  const dates = search.from && search.to ? { from: search.from, to: search.to } : completeDays(30);
  const filters = { ...search, ...dates };
  const active = contentFilters.filter((key) => search[key]);
  const queryString = new URLSearchParams({ ...filters, compare: search.compare === "off" ? "off" : "previous" }).toString();
  const query = useQuery({
    queryKey: ["admin", "content", queryString],
    queryFn: ({ signal }) => api<ContentReport>("v2/analytics/content?" + queryString, { signal }),
    staleTime: 30_000,
  });
  const report = query.data;

  return (
    <main className="mx-auto max-w-7xl space-y-5 px-4 py-7 sm:px-6">
      <h1 className="font-display text-3xl font-semibold sm:text-4xl">Content &amp; Reach</h1>
      <ReportDateFilters search={search} onChange={(period) => {
        const next = { ...filters, ...period };
        if (!period.compare) delete next.compare;
        void navigate({ href: route + "?" + new URLSearchParams(next) });
      }} />
      {active.length > 0 && (
        <nav aria-label="Active content filters" className="flex flex-wrap gap-2">
          {active.map((key) => {
            const value = key === "article" ? report?.reach.article?.title
              : key === "city" ? report?.theatrical.groups.find((group) => group.key === search.city)?.label
              : key === "platform" ? report?.ott.groups.find((group) => group.key === search.platform)?.label : null;
            return (
              <AdminLink key={key} to={route} search={refine(filters, key)} aria-label={"Clear " + filterLabels[key] + " filter"}
                className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-sm hover:bg-muted">
                {filterLabels[key]} · {value ?? search[key]}<X aria-hidden="true" className="size-3" />
              </AdminLink>
            );
          })}
        </nav>
      )}
      {query.isPending && <p role="status" className="text-sm text-muted-foreground">Loading content analytics…</p>}
      {query.isError && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-sm text-destructive">{query.error.message}</p>
          <Button size="sm" variant="outline" onClick={() => void query.refetch()}>Retry</Button>
        </div>
      )}
      {report && (
        <>
          <div className="space-y-1 text-sm text-muted-foreground">
            <ReportPeriodLabel {...report} />
            <p>Publishing uses article publication time. Reach uses view time. Release coverage uses whole calendar days and the latest stored dates.</p>
            {report.previous && report.reach.firstRecordedAt && !report.reach.comparisonCovered && (
              <p>Article traffic coverage starts after the beginning of the comparison. Earlier views may be missing.</p>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <MetricTile label="Published articles" current={report.publishing.totals.current.count} previous={report.publishing.totals.previous?.count ?? null} />
            <MetricTile label="Article views" current={report.reach.totals.current.views} previous={report.reach.totals.previous?.views ?? null} />
            <MetricTile label="OTT release entries" current={report.ott.totals.current.count} previous={report.ott.totals.previous?.count ?? null} />
            <MetricTile label="Theatrical titles" current={report.theatrical.totals.current.count} previous={report.theatrical.totals.previous?.count ?? null} />
          </div>
          <ContentTrend key={search.article ?? "all"} report={report} selectedArticle={Boolean(search.article)} />
          <div className="grid items-start gap-4 xl:grid-cols-2">
            <CoveragePanel mode="publishing" report={report} search={filters} />
            <ArticleReach report={report} search={filters} />
            <CoveragePanel mode="ott" report={report} search={filters} />
            <CoveragePanel mode="theatrical" report={report} search={filters} />
          </div>
        </>
      )}
    </main>
  );
}
