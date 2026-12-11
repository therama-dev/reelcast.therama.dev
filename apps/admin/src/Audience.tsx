import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowDownRight, ArrowUpRight, ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ReportTrend } from "./ReportTrend";
import { ReportDateFilters, ReportPeriodLabel } from "./ReportDateFilters";
import { completeDays } from "./report-period";
import { AdminLink } from "./AdminLink";
import {
  audienceFilters,
  type AudienceFilter, type AudienceReport, type AudienceSearch, type Breakdown, type Metrics,
} from "./audience-types";
import { api } from "./queries";
import { audienceRoute, type createAdminRouter } from "./router";

type AdminRouter = ReturnType<typeof createAdminRouter>;

const route = "/v2/analytics/audience" as const;
const number = new Intl.NumberFormat("en-IN");
const recordedDate = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short",
});
const countryNames = new Intl.DisplayNames(["en-IN"], { type: "region" });
const metricLabels = { visitors: "Visitors", sessions: "Sessions started", pageviews: "Pageviews" } as const;
const filterLabels: Record<AudienceFilter, string> = {
  source: "Source", page: "Page", country: "Country", city: "City", campaign: "Campaign",
};

function filterValue(filter: AudienceFilter, key: string) {
  if (filter === "country") return key === "unknown" ? "Unknown country" : countryNames.of(key) ?? key;
  if (filter === "source") {
    if (key === "direct") return "Direct / unknown";
    return key.slice(key.indexOf(":") + 1);
  }
  return key;
}

function MetricTiles({ report }: { report: AudienceReport }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {(Object.keys(metricLabels) as (keyof Metrics)[]).map((metric) => {
        const current = report.summary.current[metric];
        const previous = report.summary.previous?.[metric];
        const change = report.comparisonCovered && previous !== undefined && previous > 0
          ? Math.round((current - previous) / previous * 100) : null;
        return (
          <section key={metric} aria-label={metricLabels[metric]} className="space-y-1 rounded-xl border bg-card p-4">
            <p className="text-sm text-muted-foreground">{metricLabels[metric]}</p>
            <p className="font-display text-3xl font-semibold tabular-nums">{number.format(current)}</p>
            {previous !== undefined && (
              <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <span>Previous {number.format(previous)}</span>
                {change !== null && (
                  <span className={change >= 0 ? "inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-300" : "inline-flex items-center gap-1 text-rose-600 dark:text-rose-300"}>
                    {change > 0 && <ArrowUpRight aria-hidden="true" className="size-4" />}
                    {change < 0 && <ArrowDownRight aria-hidden="true" className="size-4" />}
                    {(change > 0 ? "+" : "") + change + "%"}
                  </span>
                )}
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}

function DailyTrend({ report }: { report: AudienceReport }) {
  const [metric, setMetric] = useState<keyof Metrics>("pageviews");
  const points = report.daily.map((row) => ({
    day: row.day, previousDay: row.previousDay, current: row.current[metric], previous: row.previous?.[metric] ?? null,
  }));
  return (
    <ReportTrend points={points} label={metricLabels[metric]} compare={Boolean(report.previous)}>
      <select value={metric} onChange={(event) => setMetric(event.target.value as keyof Metrics)}
        className="rounded-md border bg-background px-2 py-1.5">
        {(Object.keys(metricLabels) as (keyof Metrics)[]).map((key) => <option key={key} value={key}>{metricLabels[key]}</option>)}
      </select>
    </ReportTrend>
  );
}

function BreakdownTable({ title, dimension, rows, search, compare }: {
  title: string; dimension: AudienceFilter; rows: Breakdown[]; search: AudienceSearch; compare: boolean;
}) {
  return (
    <section className="min-w-0 overflow-hidden rounded-xl border bg-card" aria-label={title}>
      <h2 className="border-b px-4 py-3 font-display text-lg font-semibold">{title}</h2>
      {rows.length === 0 ? <p className="p-4 text-sm text-muted-foreground">No matching activity.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b text-xs text-muted-foreground">
              <th className="px-4 py-2 text-left">{filterLabels[dimension]}</th>
              <th className="px-2 py-2 text-right">Visitors</th>
              <th className="px-2 py-2 text-right">Sessions</th>
              <th className="px-2 py-2 text-right">Views</th>
              {compare && <th className="px-3 py-2 text-right">Previous views</th>}
            </tr></thead>
            <tbody>
              {rows.map((row) => {
                const next = { ...search, [dimension]: row.key };
                if (dimension === "source") delete next.campaign;
                if (dimension === "country") delete next.city;
                const label = dimension === "country" ? filterValue(dimension, row.key) : row.label;
                const sourceType = dimension === "source" && row.key !== "direct"
                  ? row.key.startsWith("utm:") ? "UTM" : "Referrer" : null;
                return (
                  <tr key={row.key} className="border-b last:border-0">
                    <th scope="row" className="px-4 py-2 text-left font-medium">
                      <AdminLink to={route} search={next} className="inline-flex items-center gap-1 break-all text-primary hover:underline">
                        <span>{label}{sourceType && <span className="ml-1 text-xs text-muted-foreground">· {sourceType}</span>}</span>
                        <ChevronRight aria-hidden="true" className="size-3 shrink-0" />
                      </AdminLink>
                    </th>
                    <td className="px-2 py-2 text-right tabular-nums">{number.format(row.current.visitors)}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{number.format(row.current.sessions)}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{number.format(row.current.pageviews)}</td>
                    {compare && <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{number.format(row.previous?.pageviews ?? 0)}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function Audience() {
  const search = audienceRoute.useSearch<AdminRouter>();
  const navigate = useNavigate();
  const applySearch = (next: AudienceSearch) => {
    void navigate({ href: route + "?" + new URLSearchParams(next) });
  };
  const dates = search.from && search.to ? { from: search.from, to: search.to } : completeDays(30);
  const compare = search.compare !== "off";
  const filters = { ...search, ...dates };
  const params = new URLSearchParams({ ...filters, compare: compare ? "previous" : "off" });
  const queryString = params.toString();
  const query = useQuery({
    queryKey: ["admin", "audience", queryString],
    queryFn: ({ signal }) => api<AudienceReport>("v2/analytics/audience?" + queryString, { signal }),
    staleTime: 30_000,
  });
  const report = query.data;
  const active = audienceFilters.filter((key) => search[key]);

  function clear(filter: AudienceFilter) {
    const next = { ...filters };
    delete next[filter];
    if (filter === "source") delete next.campaign;
    if (filter === "country") delete next.city;
    return next;
  }

  return (
    <main className="mx-auto max-w-7xl space-y-5 px-4 py-7 sm:px-6">
      <h1 className="font-display text-3xl font-semibold sm:text-4xl">Audience</h1>
      <ReportDateFilters search={search} onChange={(period) => {
        const next = { ...filters, ...period };
        if (!period.compare) delete next.compare;
        applySearch(next);
      }} />
      {active.length > 0 && (
        <nav aria-label="Active Audience filters" className="flex flex-wrap gap-2">
          {active.map((key) => (
            <AdminLink key={key} to={route} search={clear(key)} aria-label={"Clear " + filterLabels[key] + " filter"}
              className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-sm hover:bg-muted">
              {filterLabels[key]} · {filterValue(key, search[key] ?? "")}<X aria-hidden="true" className="size-3" />
            </AdminLink>
          ))}
        </nav>
      )}
      {query.isPending && <p role="status" className="text-sm text-muted-foreground">Loading audience analytics…</p>}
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
            {report.firstRecordedAt
              ? <p>Earliest recorded event · {recordedDate.format(new Date(report.firstRecordedAt))} IST</p>
              : <p>No audience events have been recorded.</p>}
            {report.previous && !report.comparisonCovered && report.firstRecordedAt && (
              <p>The comparison starts before the earliest recorded event. Percentage changes are hidden.</p>
            )}
            <p>Sessions start on a browser tab’s first recorded view or after more than 30 minutes of inactivity. Filtered session totals count starts that match the filter.</p>
          </div>
          <MetricTiles report={report} />
          <DailyTrend report={report} />
          <div className="grid items-start gap-4 xl:grid-cols-2">
            <BreakdownTable title="Traffic sources" dimension="source" rows={report.breakdowns.sources} search={filters} compare={compare} />
            <BreakdownTable title="Top pages" dimension="page" rows={report.breakdowns.pages} search={filters} compare={compare} />
            <BreakdownTable title="Countries" dimension="country" rows={report.breakdowns.countries} search={filters} compare={compare} />
            {search.country && <BreakdownTable title={"Cities in " + filterValue("country", search.country)}
              dimension="city" rows={report.breakdowns.cities} search={filters} compare={compare} />}
            {search.source && <BreakdownTable title="Campaigns" dimension="campaign"
              rows={report.breakdowns.campaigns} search={filters} compare={compare} />}
          </div>
        </>
      )}
    </main>
  );
}
