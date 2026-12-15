import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { AlertTriangle, Globe, Lock, ShieldCheck, Sparkles, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { historyTime } from "./operations-types";
import { api } from "./queries";

type WindowOption = "7" | "14" | "30" | "90" | "all";

interface ApiInsightsData {
  window: string;
  generatedAt: string;
  summary: {
    publicApiCount: number;
    publicUniquePaths: number;
    privateApiCount: number;
    publicRequests: number;
    privateRequests: number;
    totalRequests: number;
    publicCacheHitRate: number;
    publicErrorRate: number;
    privateErrorRate: number;
    publicAvgMs: number;
    privateAvgMs: number;
    allTimeServed: number;
  };
  milestones: {
    stepSize: number;
    currentCount: number;
    nextThreshold: number;
    nextTitle: string;
    nextSubtitle: string;
    progressPct: number;
    snapshotChannels: {
      email: { configured: boolean; label: string };
      telegram: { configured: boolean; label: string };
      slack: { configured: boolean; label: string };
    };
    reached: Array<{
      milestoneNumber: number;
      thresholdCount: number;
      title: string;
      subtitle: string;
      totalServedAtReach: number;
      reachedAt: string;
      notifiedEmailAt: string | null;
      notifiedTelegramAt: string | null;
      notifiedSlackAt: string | null;
    }>;
    upcoming: Array<{
      milestoneNumber: number;
      thresholdCount: number;
      title: string;
      subtitle: string;
      remaining: number;
    }>;
  };
  dailyTrend: Array<{
    day: string;
    publicRequests: number;
    privateRequests: number;
    publicErrors: number;
    privateErrors: number;
    cacheHits: number;
    originReelcast?: number;
    originAdminrc?: number;
    originDirect?: number;
    originSuspicious?: number;
    originOther?: number;
    originUnknown?: number;
  }>;
  originBreakdown?: Array<{
    origin: string;
    trust: string;
    requests: number;
    errors: number;
    publicRequests: number;
    privateRequests: number;
  }>;
  suspiciousOrigins?: Array<{
    origin: string;
    method: string;
    route: string;
    requests: number;
    errors: number;
  }>;
  publicEndpoints: Array<{
    method: string;
    route: string;
    domain: string;
    origins?: Array<{ origin: string; trust?: string; requests: number }>;
    requests: number;
    errors: number;
    cacheHitRate: number;
    avgMs: number;
  }>;
  privateEndpoints: Array<{
    method: string;
    route: string;
    surface: string;
    domain: string;
    origins?: Array<{ origin: string; trust?: string; requests: number }>;
    requests: number;
    errors: number;
    avgMs: number;
  }>;
}

const count = new Intl.NumberFormat("en-IN");
const shortDay = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });

const trendChartConfig = {
  publicRequests: { label: "Public APIs", color: "var(--chart-1)" },
  privateRequests: { label: "Private Admin APIs", color: "var(--chart-3)" },
} satisfies ChartConfig;

const originTrendChartConfig = {
  originReelcast: { label: "reelcast", color: "var(--chart-1)" },
  originAdminrc: { label: "adminrc", color: "var(--chart-3)" },
  originDirect: { label: "direct", color: "var(--chart-2)" },
  originSuspicious: { label: "suspicious", color: "var(--destructive)" },
  originOther: { label: "other", color: "var(--chart-4)" },
  originUnknown: { label: "unknown (legacy)", color: "var(--muted-foreground)" },
} satisfies ChartConfig;

const WINDOWS: Array<{ value: WindowOption; label: string }> = [
  { value: "7", label: "7d" },
  { value: "14", label: "14d" },
  { value: "30", label: "30d" },
  { value: "90", label: "90d" },
  { value: "all", label: "All" },
];

function originBadgeClass(origin: string, trust?: string): string {
  if (trust === "suspicious") return "border-destructive/50 bg-destructive/10 text-destructive";
  if (origin === "adminrc") return "border-[var(--chart-3)]/40 bg-[var(--chart-3)]/10 text-[var(--chart-3)]";
  if (origin === "reelcast") return "border-[var(--chart-1)]/40 bg-[var(--chart-1)]/10 text-[var(--chart-1)]";
  return "border-border bg-muted/40 text-muted-foreground";
}

export function ApiInsights() {
  const [days, setDays] = useState<WindowOption>("30");
  const [originFilter, setOriginFilter] = useState<string>("all");
  const [includeUnknownTrend, setIncludeUnknownTrend] = useState(false);
  const [publicSearch, setPublicSearch] = useState("");
  const [privateSearch, setPrivateSearch] = useState("");

  const { data, isPending, isFetching, error, refetch } = useQuery({
    queryKey: ["admin", "api-insights", days],
    queryFn: () => api<ApiInsightsData>(`v2/system/api-insights?days=${days}`),
  });

  const filteredPublic = useMemo(() => {
    if (!data) return [];
    const q = publicSearch.trim().toLowerCase();
    return data.publicEndpoints.filter((e) => {
      if (originFilter !== "all" && !(e.origins ?? []).some((o) => o.origin === originFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        e.route.toLowerCase().includes(q) ||
        e.domain.toLowerCase().includes(q) ||
        (e.origins ?? []).some((o) => o.origin.toLowerCase().includes(q))
      );
    });
  }, [data, originFilter, publicSearch]);

  const filteredPrivate = useMemo(() => {
    if (!data) return [];
    const q = privateSearch.trim().toLowerCase();
    return data.privateEndpoints.filter((e) => {
      if (originFilter !== "all" && !(e.origins ?? []).some((o) => o.origin === originFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        e.route.toLowerCase().includes(q) ||
        e.domain.toLowerCase().includes(q) ||
        (e.origins ?? []).some((o) => o.origin.toLowerCase().includes(q))
      );
    });
  }, [data, originFilter, privateSearch]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">API Insights</h1>
          <p className="text-sm text-muted-foreground">
            Public-facing gateway APIs vs. private admin &amp; internal endpoints, daily trends, and 1M serve milestones.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border bg-card p-1" role="group" aria-label="Time window">
            {WINDOWS.map((w) => (
              <button
                key={w.value}
                type="button"
                onClick={() => setDays(w.value)}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  days === w.value
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>
          <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
            {isFetching ? "Refreshing..." : "Refresh"}
          </Button>
        </div>
      </div>

      {isPending && !data ? (
        <p className="text-sm text-muted-foreground">Loading API insights...</p>
      ) : error ? (
        <p className="text-sm text-destructive" role="alert">
          {error instanceof Error ? error.message : "Could not load API insights"}
        </p>
      ) : data ? (
        <>
          <p className="text-xs text-muted-foreground">
            Checked {historyTime(data.generatedAt)} · All-time API serves: {count.format(data.summary.allTimeServed)}
          </p>

          {/* KPI Summary Row */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border bg-card p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <Globe aria-hidden="true" className="size-3.5 text-[var(--chart-1)]" />
                Public-Facing APIs
              </div>
              <p className="mt-2 font-display text-2xl font-bold">{count.format(data.summary.publicApiCount)}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {count.format(data.summary.publicUniquePaths)} unique paths · 2 domains
              </p>
            </div>

            <div className="rounded-xl border bg-card p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <Globe aria-hidden="true" className="size-3.5 text-[var(--chart-1)]" />
                Public Requests ({data.window})
              </div>
              <p className="mt-2 font-display text-2xl font-bold">{count.format(data.summary.publicRequests)}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {data.summary.publicCacheHitRate}% cache hit · {data.summary.publicErrorRate}% errors · {data.summary.publicAvgMs} ms avg
              </p>
            </div>

            <div className="rounded-xl border bg-card p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <Lock aria-hidden="true" className="size-3.5 text-[var(--chart-3)]" />
                Private Admin APIs
              </div>
              <p className="mt-2 font-display text-2xl font-bold">{count.format(data.summary.privateApiCount)}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Internal :3012 + admin-authed :3000
              </p>
            </div>

            <div className="rounded-xl border bg-card p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <Lock aria-hidden="true" className="size-3.5 text-[var(--chart-3)]" />
                Private Requests ({data.window})
              </div>
              <p className="mt-2 font-display text-2xl font-bold">{count.format(data.summary.privateRequests)}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {data.summary.privateAvgMs} ms avg · {data.summary.privateErrorRate}% errors
              </p>
            </div>
          </div>

          {/* 1M Milestones Section */}
          <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
                  <Trophy aria-hidden="true" className="size-4 text-[var(--chart-1)]" />
                  1M Serve Milestones
                </h2>
                <p className="text-xs text-muted-foreground">
                  Every 1,000,000 API serves unlocks a milestone. Snapshot alerts for Email, Telegram &amp; Slack can be configured later.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {Object.entries(data.milestones.snapshotChannels).map(([key, ch]) => (
                  <span
                    key={key}
                    className="rounded-full border bg-muted/50 px-2.5 py-0.5 font-medium text-muted-foreground"
                  >
                    {ch.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="space-y-2 rounded-lg border bg-background/60 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="flex items-center gap-1.5 font-semibold">
                  <Sparkles aria-hidden="true" className="size-3.5 text-[var(--chart-1)]" />
                  Next: {data.milestones.nextTitle}
                </span>
                <span className="text-xs text-muted-foreground">
                  {count.format(data.milestones.currentCount)} / {count.format(data.milestones.nextThreshold)} ({data.milestones.progressPct}%)
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-[var(--chart-1)] transition-all"
                  style={{ width: `${Math.max(1, data.milestones.progressPct)}%` }}
                />
              </div>
              <p className="text-xs text-muted-foreground">{data.milestones.nextSubtitle}</p>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Reached ({data.milestones.reached.length})
                </h3>
                {data.milestones.reached.length ? (
                  <div className="space-y-2">
                    {data.milestones.reached.map((m) => (
                      <div key={m.milestoneNumber} className="flex items-center justify-between rounded-lg border bg-background/40 px-3 py-2 text-xs">
                        <div>
                          <p className="font-semibold text-foreground">
                            #{m.milestoneNumber} · {m.title}
                          </p>
                          <p className="text-muted-foreground">{m.subtitle}</p>
                        </div>
                        <div className="text-right text-muted-foreground">
                          <p className="font-medium text-[var(--chart-4)]">{count.format(m.thresholdCount)}</p>
                          <p>{historyTime(m.reachedAt)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-lg border border-dashed px-3 py-3 text-xs text-muted-foreground">
                    No 1M milestones reached yet — tracking is now active.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Upcoming Milestones
                </h3>
                <div className="space-y-2">
                  {data.milestones.upcoming.map((m) => (
                    <div key={m.milestoneNumber} className="flex items-center justify-between rounded-lg border bg-background/40 px-3 py-2 text-xs">
                      <div>
                        <p className="font-semibold text-foreground">
                          #{m.milestoneNumber} · {m.title}
                        </p>
                        <p className="text-muted-foreground">{m.subtitle}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-medium text-foreground">{count.format(m.thresholdCount)}</p>
                        <p className="text-muted-foreground">{count.format(m.remaining)} left</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Daily Trend Chart */}
          <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold">Daily API traffic trend (IST)</h2>
              <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="size-2.5 rounded-sm bg-[var(--chart-1)]" />
                  Public APIs
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="size-2.5 rounded-sm bg-[var(--chart-3)]" />
                  Private Admin APIs
                </span>
              </div>
            </div>

            {data.dailyTrend.length ? (
              <>
                <ChartContainer config={trendChartConfig} className="aspect-auto h-64 w-full" aria-label="Daily API traffic">
                  <BarChart data={data.dailyTrend} margin={{ left: 0, right: 12 }}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="day" tickFormatter={(d: string) => shortDay.format(new Date(d))} minTickGap={24} />
                    <YAxis allowDecimals={false} width={50} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Bar dataKey="publicRequests" fill="var(--color-publicRequests)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="privateRequests" fill="var(--color-privateRequests)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ChartContainer>
                <details>
                  <summary className="cursor-pointer text-sm text-primary">View daily totals</summary>
                  <div className="mt-2 max-h-64 overflow-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b text-muted-foreground">
                          <th className="py-1.5">Date (IST)</th>
                          <th>Public</th>
                          <th>Public errors</th>
                          <th>Cache hits</th>
                          <th>Private Admin</th>
                          <th>Private errors</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.dailyTrend.map((row) => (
                          <tr key={row.day} className="border-b">
                            <td className="py-1.5">{row.day}</td>
                            <td>{count.format(row.publicRequests)}</td>
                            <td>{count.format(row.publicErrors)}</td>
                            <td>{count.format(row.cacheHits)}</td>
                            <td>{count.format(row.privateRequests)}</td>
                            <td>{count.format(row.privateErrors)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </>
            ) : (
              <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                No daily API traffic recorded yet. Counts begin accumulating immediately as requests arrive.
              </p>
            )}
          </section>

          {/* Daily Origin Trend Chart */}
          <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-semibold">Daily requests by Origin (IST)</h2>
                <p className="text-xs text-muted-foreground">
                  Daily request volume split by verified/detected origin (`reelcast`, `adminrc`, `direct`, `suspicious`, `other`).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="size-2.5 rounded-sm bg-[var(--chart-1)]" />
                    reelcast
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="size-2.5 rounded-sm bg-[var(--chart-3)]" />
                    adminrc
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="size-2.5 rounded-sm bg-[var(--chart-2)]" />
                    direct
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="size-2.5 rounded-sm bg-[var(--destructive)]" />
                    suspicious
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="size-2.5 rounded-sm bg-[var(--chart-4)]" />
                    other
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIncludeUnknownTrend((v) => !v)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    includeUnknownTrend
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-background text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {includeUnknownTrend ? "Showing legacy unknown" : "Include legacy unknown"}
                </button>
              </div>
            </div>

            {data.dailyTrend.length ? (
              <>
                <ChartContainer config={originTrendChartConfig} className="aspect-auto h-64 w-full" aria-label="Daily requests by origin">
                  <BarChart data={data.dailyTrend} margin={{ left: 0, right: 12 }}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="day" tickFormatter={(d: string) => shortDay.format(new Date(d))} minTickGap={24} />
                    <YAxis allowDecimals={false} width={50} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Bar dataKey="originReelcast" stackId="origin" fill="var(--color-originReelcast)" isAnimationActive={false} />
                    <Bar dataKey="originAdminrc" stackId="origin" fill="var(--color-originAdminrc)" isAnimationActive={false} />
                    <Bar dataKey="originDirect" stackId="origin" fill="var(--color-originDirect)" isAnimationActive={false} />
                    <Bar dataKey="originOther" stackId="origin" fill="var(--color-originOther)" isAnimationActive={false} />
                    <Bar dataKey="originSuspicious" stackId="origin" fill="var(--color-originSuspicious)" isAnimationActive={false} />
                    {includeUnknownTrend ? (
                      <Bar dataKey="originUnknown" stackId="origin" fill="var(--color-originUnknown)" isAnimationActive={false} />
                    ) : null}
                  </BarChart>
                </ChartContainer>
                <details>
                  <summary className="cursor-pointer text-sm text-primary">View daily origin totals</summary>
                  <div className="mt-2 max-h-64 overflow-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b text-muted-foreground">
                          <th className="py-1.5">Date (IST)</th>
                          <th>reelcast</th>
                          <th>adminrc</th>
                          <th>direct</th>
                          <th>suspicious</th>
                          <th>other</th>
                          <th>unknown</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.dailyTrend.map((row) => (
                          <tr key={row.day} className="border-b">
                            <td className="py-1.5">{row.day}</td>
                            <td>{count.format(row.originReelcast ?? 0)}</td>
                            <td>{count.format(row.originAdminrc ?? 0)}</td>
                            <td>{count.format(row.originDirect ?? 0)}</td>
                            <td>{count.format(row.originSuspicious ?? 0)}</td>
                            <td>{count.format(row.originOther ?? 0)}</td>
                            <td className="text-muted-foreground">{count.format(row.originUnknown ?? 0)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </>
            ) : (
              <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                No daily origin traffic recorded yet.
              </p>
            )}
          </section>

          {/* Traffic by Origin */}
          {data.originBreakdown?.length ? (
            <section className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
                    Traffic by Origin ({data.window})
                    {data.suspiciousOrigins?.length ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-destructive/40 bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive">
                        <AlertTriangle aria-hidden="true" className="size-3" />
                        {count.format(data.suspiciousOrigins.length)} suspicious
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                        <ShieldCheck aria-hidden="true" className="size-3" />
                        No suspicious origins
                      </span>
                    )}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Verified HMAC callers, allowlisted browser origins, direct/SSR calls, and flagged suspicious origins. Click to filter below.
                  </p>
                </div>
                {originFilter !== "all" ? (
                  <Button variant="ghost" size="sm" onClick={() => setOriginFilter("all")}>
                    Clear filter
                  </Button>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setOriginFilter("all")}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    originFilter === "all"
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-background text-muted-foreground hover:text-foreground"
                  }`}
                >
                  All origins ({count.format(data.summary.totalRequests)})
                </button>
                {data.originBreakdown.map((o) => {
                  const active = originFilter === o.origin;
                  return (
                    <button
                      key={`${o.origin}:${o.trust}`}
                      type="button"
                      onClick={() => setOriginFilter(active ? "all" : o.origin)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : `${originBadgeClass(o.origin, o.trust)} hover:opacity-80`
                      }`}
                    >
                      <span className="font-mono font-semibold">{o.origin}</span>
                      <span className="ml-1 text-[10px] opacity-75">[{o.trust}]</span>
                      <span className="ml-1.5 opacity-80">· {count.format(o.requests)}</span>
                    </button>
                  );
                })}
              </div>

              {data.suspiciousOrigins?.length ? (
                <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-3">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold text-destructive">
                    <AlertTriangle aria-hidden="true" className="size-3.5" />
                    Suspicious / Unverified Origins ({data.window})
                  </h3>
                  <div className="mt-2 max-h-48 overflow-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-destructive/20 text-muted-foreground">
                          <th className="py-1 pr-2">Origin</th>
                          <th className="py-1 pr-2">Endpoint</th>
                          <th className="py-1 pr-2 text-right">Requests</th>
                          <th className="py-1 text-right">Errors</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-destructive/10">
                        {data.suspiciousOrigins.map((s) => (
                          <tr key={`${s.origin}:${s.method}:${s.route}`}>
                            <td className="py-1.5 pr-2 font-mono font-semibold text-destructive">{s.origin}</td>
                            <td className="py-1.5 pr-2 font-mono">
                              <span className="mr-1 text-muted-foreground">{s.method}</span>
                              {s.route}
                            </td>
                            <td className="py-1.5 pr-2 text-right font-medium">{count.format(s.requests)}</td>
                            <td className="py-1.5 text-right text-muted-foreground">{count.format(s.errors)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}

          {/* Separate Endpoint Breakdowns: Public vs Private Admin */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Public-Facing APIs */}
            <section className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold">Public-Facing APIs</h2>
                <span className="rounded-full border bg-muted/50 px-2.5 py-0.5 text-xs font-medium text-[var(--chart-1)]">
                  {count.format(filteredPublic.length)} endpoints · Gateway
                </span>
              </div>
              <input
                type="search"
                value={publicSearch}
                onChange={(e) => setPublicSearch(e.target.value)}
                placeholder="Filter public routes, domains, or origins..."
                aria-label="Filter public APIs"
                className="w-full rounded-md border bg-background px-3 py-1.5 text-sm placeholder:text-muted-foreground"
              />
              <div className="max-h-[28rem] overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b bg-card text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-2">Endpoint</th>
                      <th className="py-2 pr-2 text-right">Requests</th>
                      <th className="py-2 pr-2 text-right">Cache</th>
                      <th className="py-2 text-right">Avg</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredPublic.map((ep) => (
                      <tr key={`${ep.method}:${ep.route}`}>
                        <td className="py-2 pr-2">
                          <div className="font-mono font-semibold text-foreground">
                            <span className="mr-1.5 text-[var(--chart-1)]">{ep.method}</span>
                            {ep.route}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                            <span>{ep.domain}</span>
                            {(ep.origins ?? []).map((o) => (
                              <span
                                key={`${o.origin}:${o.trust ?? ""}`}
                                className={`rounded border px-1.5 py-0.2 font-mono text-[10px] ${originBadgeClass(o.origin, o.trust)}`}
                              >
                                {o.origin} · {count.format(o.requests)}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-2 pr-2 text-right font-medium">{count.format(ep.requests)}</td>
                        <td className="py-2 pr-2 text-right text-muted-foreground">{ep.cacheHitRate}%</td>
                        <td className="py-2 text-right text-muted-foreground">{ep.avgMs} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Private Admin APIs */}
            <section className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold">Private Admin APIs</h2>
                <span className="rounded-full border bg-muted/50 px-2.5 py-0.5 text-xs font-medium text-[var(--chart-3)]">
                  {count.format(filteredPrivate.length)} endpoints · Internal
                </span>
              </div>
              <input
                type="search"
                value={privateSearch}
                onChange={(e) => setPrivateSearch(e.target.value)}
                placeholder="Filter private admin routes or origins..."
                aria-label="Filter private admin APIs"
                className="w-full rounded-md border bg-background px-3 py-1.5 text-sm placeholder:text-muted-foreground"
              />
              <div className="max-h-[28rem] overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b bg-card text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-2">Endpoint</th>
                      <th className="py-2 pr-2 text-right">Requests</th>
                      <th className="py-2 pr-2 text-right">Errors</th>
                      <th className="py-2 text-right">Avg</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredPrivate.map((ep) => (
                      <tr key={`${ep.surface}:${ep.method}:${ep.route}`}>
                        <td className="py-2 pr-2">
                          <div className="font-mono font-semibold text-foreground">
                            <span className="mr-1.5 text-[var(--chart-3)]">{ep.method}</span>
                            {ep.route}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                            <span>{ep.domain}</span>
                            {(ep.origins ?? []).map((o) => (
                              <span
                                key={`${o.origin}:${o.trust ?? ""}`}
                                className={`rounded border px-1.5 py-0.2 font-mono text-[10px] ${originBadgeClass(o.origin, o.trust)}`}
                              >
                                {o.origin} · {count.format(o.requests)}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-2 pr-2 text-right font-medium">{count.format(ep.requests)}</td>
                        <td className="py-2 pr-2 text-right text-muted-foreground">{count.format(ep.errors)}</td>
                        <td className="py-2 text-right text-muted-foreground">{ep.avgMs} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
