import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ChevronRight, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AdminLink } from "./AdminLink";
import { ReportDateFilters, ReportPeriodLabel } from "./ReportDateFilters";
import { ReportTrend } from "./ReportTrend";
import { api } from "./queries";
import { completeDays } from "./report-period";
import { socialRoute, type createAdminRouter } from "./router";
import {
  outcomeLabels, platformLabels, socialLedgerKey, socialOutcomes, socialPlatforms, socialReportKey,
  type SocialLedger, type SocialOutcome, type SocialReport, type SocialSearch, type SocialStats,
} from "./social-types";

const route = "/v2/analytics/social" as const;
const endpoint = "v2/analytics/social";
type AdminRouter = ReturnType<typeof createAdminRouter>;
const number = new Intl.NumberFormat("en-IN");
const timestamp = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short",
});
const statLabels: Record<keyof SocialStats, string> = {
  posted: "Posted", queued: "New deliveries", ...outcomeLabels,
};
const trendKeys = ["posted", "queued", "failed", "uncertain"] as const;
type TrendKey = typeof trendKeys[number];
const platformColumns = ["posted", "queued", "sent", "pending", "sending", "failed", "uncertain"] as const;

function ledgerParams(search: SocialSearch, stat: keyof SocialStats, period: "current" | "previous") {
  const next: SocialSearch = { ...search };
  delete next.basis;
  delete next.period;
  delete next.outcome;
  if (stat === "posted") next.basis = "posted";
  else if (stat !== "queued") next.outcome = stat;
  if (period === "previous") next.period = "previous";
  return next;
}

function SocialTrend({ report }: { report: SocialReport }) {
  const [metric, setMetric] = useState<TrendKey>("posted");
  const points = report.daily.map((row) => ({
    day: row.day, previousDay: row.previousDay, current: row.current[metric], previous: row.previous?.[metric] ?? null,
  }));
  return (
    <ReportTrend points={points} label={statLabels[metric]} compare={Boolean(report.previous)}>
      <select className="rounded-md border bg-background px-2 py-1.5" value={metric}
        onChange={(event) => setMetric(event.target.value as TrendKey)}>
        {trendKeys.map((key) => <option key={key} value={key}>{statLabels[key]}</option>)}
      </select>
    </ReportTrend>
  );
}

function SocialTotals({ report, search }: { report: SocialReport; search: SocialSearch }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {(["posted", "queued", "failed", "uncertain"] as const).map((key) => (
        <section key={key} aria-label={statLabels[key]} className="space-y-1 rounded-xl border bg-card p-4">
          <p className="text-sm text-muted-foreground">{statLabels[key]}</p>
          <AdminLink to={route} search={ledgerParams(search, key, "current")} hash="social-deliveries"
            aria-label={"Inspect current " + statLabels[key].toLowerCase()}
            className="font-display text-3xl font-semibold tabular-nums text-primary hover:underline">
            {number.format(report.totals.current[key])}
          </AdminLink>
          {report.totals.previous && (
            <p className="text-sm text-muted-foreground">Previous {number.format(report.totals.previous[key])}</p>
          )}
        </section>
      ))}
    </div>
  );
}

function PlatformOutcomes({ report, search }: { report: SocialReport; search: SocialSearch }) {
  return (
    <section aria-labelledby="social-outcomes" className="space-y-2 rounded-xl border bg-card p-4 sm:p-5">
      <h2 id="social-outcomes" className="font-display text-lg font-semibold">Delivery outcomes by platform</h2>
      <p className="text-sm text-muted-foreground">
        Posted counts successful sends by send time. Each new delivery is counted by queue time and its latest recorded outcome.
      </p>
      {report.previous && <p className="text-sm text-muted-foreground">Each cell shows the current period and the previous period below it.</p>}
      {report.platforms.length === 0 ? <p className="py-2 text-sm text-muted-foreground">No destination data in these periods.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b text-xs text-muted-foreground">
              <th className="py-2 pr-4 text-left">Platform</th>
              {platformColumns.map((key) => <th key={key} className="px-2 text-right">{statLabels[key]}</th>)}
            </tr></thead>
            <tbody>
              {report.platforms.map(({ destination, configured, current, previous }) => {
                const label = platformLabels[destination];
                const scope = { ...search, platform: destination };
                return (
                  <tr key={destination} className="border-b last:border-0">
                    <th scope="row" className="py-2 pr-4 text-left">
                      <AdminLink to={route} search={scope} className="inline-flex items-center gap-1 text-primary hover:underline">
                        {label}<ChevronRight aria-hidden="true" className="size-3" />
                      </AdminLink>
                      {!configured && <p className="text-xs font-normal text-muted-foreground">Inactive destination</p>}
                    </th>
                    {platformColumns.map((metric) => (
                      <td key={metric} className="px-2 py-2 text-right tabular-nums">
                        <AdminLink to={route} search={ledgerParams(scope, metric, "current")} hash="social-deliveries"
                          aria-label={label + " current " + statLabels[metric].toLowerCase()} className="text-primary hover:underline">
                          {number.format(current[metric])}
                        </AdminLink>
                        {previous && (
                          <AdminLink to={route} search={ledgerParams(scope, metric, "previous")} hash="social-deliveries"
                            aria-label={label + " previous " + statLabels[metric].toLowerCase()}
                            className="block text-xs text-muted-foreground hover:underline">
                            {number.format(previous[metric])}
                          </AdminLink>
                        )}
                      </td>
                    ))}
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

function DeliveryLedger({ search, args, update }: {
  search: SocialSearch; args: string; update: (state: SocialSearch) => void;
}) {
  const query = useInfiniteQuery({
    queryKey: [...socialLedgerKey, args],
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) =>
      api<SocialLedger>(endpoint + "/deliveries?" + args + (pageParam ? "&cursor=" + encodeURIComponent(pageParam) : ""), { signal }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const rows = query.data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <section id="social-deliveries" aria-labelledby="social-ledger" className="scroll-mt-20 space-y-3 rounded-xl border bg-card p-4 sm:p-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="social-ledger" className="font-display text-lg font-semibold">Deliveries</h2>
        <Button variant="outline" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}>Refresh deliveries</Button>
      </header>
      <div className="flex flex-wrap gap-3">
        <label className="grid gap-1 text-sm">Date basis
          <select value={search.basis ?? "queued"} className="rounded-md border bg-background px-2 py-1.5"
            onChange={(event) => {
              const next = { ...search };
              if (event.target.value === "posted") {
                next.basis = "posted";
                delete next.outcome;
              } else delete next.basis;
              update(next);
            }}>
            <option value="queued">Time queued</option>
            <option value="posted">Time sent</option>
          </select>
        </label>
        {search.compare !== "off" && (
          <label className="grid gap-1 text-sm">Delivery period
            <select value={search.period ?? "current"} className="rounded-md border bg-background px-2 py-1.5"
              onChange={(event) => {
                const next = { ...search };
                if (event.target.value === "previous") next.period = "previous";
                else delete next.period;
                update(next);
              }}>
              <option value="current">Current</option>
              <option value="previous">Previous</option>
            </select>
          </label>
        )}
        {search.basis !== "posted" && (
          <label className="grid gap-1 text-sm">Outcome
            <select value={search.outcome ?? ""} className="rounded-md border bg-background px-2 py-1.5"
              onChange={(event) => {
                const next = { ...search };
                const value = socialOutcomes.find((key) => key === event.target.value);
                if (value) next.outcome = value;
                else delete next.outcome;
                update(next);
              }}>
              <option value="">All outcomes</option>
              {socialOutcomes.map((outcome: SocialOutcome) => <option key={outcome} value={outcome}>{outcomeLabels[outcome]}</option>)}
            </select>
          </label>
        )}
      </div>
      {query.isError && <p role="alert" className="text-sm text-destructive">{query.error.message}</p>}
      {query.isPending && <p role="status" className="text-sm text-muted-foreground">Loading deliveries…</p>}
      {query.isSuccess && rows.length === 0 && <p className="text-sm text-muted-foreground">No matching deliveries.</p>}
      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b text-xs text-muted-foreground">
              <th className="py-2 pr-3 text-left">Delivery</th><th className="px-2 text-left">Platform</th>
              <th className="px-2 text-left">Outcome</th><th className="px-2 text-left">Queued · IST</th><th className="pl-2 text-left">Sent · IST</th>
            </tr></thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b last:border-0">
                  <th scope="row" className="py-2 pr-3 text-left font-medium">
                    <AdminLink to="/v2/publishing/deliveries/$id" params={{ id: row.id }} search={{ ...search, origin: "social" }}
                      className="inline-flex items-center gap-1 text-primary hover:underline">
                      {row.title}<ChevronRight aria-hidden="true" className="size-3 shrink-0" />
                    </AdminLink>
                    <p className="text-xs font-normal text-muted-foreground">#{row.id} · {row.attempts} {row.attempts === 1 ? "attempt" : "attempts"}</p>
                  </th>
                  <td className="px-2">{platformLabels[row.destination]}</td>
                  <td className="px-2">{outcomeLabels[row.outcome]}</td>
                  <td className="px-2">{timestamp.format(new Date(row.createdAt))}</td>
                  <td className="pl-2">{row.sentAt ? timestamp.format(new Date(row.sentAt)) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {query.hasNextPage && (
        <Button size="sm" variant="outline" disabled={query.isFetching} onClick={() => void query.fetchNextPage()}>
          {query.isFetchingNextPage ? "Loading…" : "Load more deliveries"}
        </Button>
      )}
    </section>
  );
}

export function SocialAnalytics() {
  const search = socialRoute.useSearch<AdminRouter>();
  const navigate = useNavigate();
  const dates = search.from && search.to ? { from: search.from, to: search.to } : completeDays(30);
  const filters = { ...search, ...dates };
  const args = new URLSearchParams({ ...dates, compare: search.compare === "off" ? "off" : "previous",
    ...(search.platform && { platform: search.platform }),
  });
  const reportArgs = args.toString();
  const ledgerArgs = new URLSearchParams(args);
  if (search.basis) ledgerArgs.set("basis", search.basis);
  if (search.period) ledgerArgs.set("period", search.period);
  if (search.outcome) ledgerArgs.set("outcome", search.outcome);
  const query = useQuery({
    queryKey: [...socialReportKey, reportArgs],
    queryFn: ({ signal }) => api<SocialReport>(endpoint + "?" + reportArgs, { signal }),
    staleTime: 30_000,
  });
  function update(next: SocialSearch, focusDeliveries = false) {
    void navigate({ href: route + "?" + new URLSearchParams(next) + (focusDeliveries ? "#social-deliveries" : "") });
  }

  return (
    <main className="mx-auto max-w-7xl space-y-5 px-4 py-7 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-3xl font-semibold sm:text-4xl">Social</h1>
        <AdminLink to="/v2/analytics/social/performance" className="inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm font-medium hover:bg-muted">
          Post performance <ChevronRight className="size-4" />
        </AdminLink>
      </div>
      <ReportDateFilters search={search} onChange={(period) => {
        const next = { ...filters, ...period };
        if (!period.compare) delete next.compare;
        else delete next.period;
        update(next);
      }} />
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-sm">Platform
          <select value={search.platform ?? ""} className="rounded-md border bg-background px-2 py-1.5"
            onChange={(event) => {
              const next = { ...filters };
              const value = socialPlatforms.find((key) => key === event.target.value);
              if (value) next.platform = value;
              else delete next.platform;
              update(next);
            }}>
            <option value="">All platforms</option>
            {socialPlatforms.map((key) => <option key={key} value={key}>{platformLabels[key]}</option>)}
          </select>
        </label>
        {search.platform && (
          <Button size="sm" variant="ghost" aria-label="Clear platform filter" onClick={() => {
            const next = { ...filters }; delete next.platform; update(next);
          }}><X aria-hidden="true" className="size-4" /> Clear</Button>
        )}
      </div>
      {query.isPending && <p role="status" className="text-sm text-muted-foreground">Loading social analytics…</p>}
      {query.isError && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-sm text-destructive">{query.error.message}</p>
          <Button size="sm" variant="outline" onClick={() => void query.refetch()}>Retry report</Button>
        </div>
      )}
      {query.data && (
        <>
          <div className="text-sm text-muted-foreground"><ReportPeriodLabel {...query.data} /></div>
          <SocialTotals report={query.data} search={filters} />
          <SocialTrend report={query.data} />
          <PlatformOutcomes report={query.data} search={filters} />
        </>
      )}
      <DeliveryLedger search={filters} args={ledgerArgs.toString()} update={(next) => update(next, true)} />
    </main>
  );
}
