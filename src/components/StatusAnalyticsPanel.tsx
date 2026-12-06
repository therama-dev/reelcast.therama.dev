import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from "recharts";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DAY_OPTIONS, Pill, Section, Tile as KpiCard } from "@/components/StatusPrimitives";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { analyticsQuery } from "@/lib/queries";
import { ago, type AnalyticsDays } from "@/lib/status.types";

function fmtCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function fmtDurationSec(sec: number | null): string {
  if (sec === null || Number.isNaN(sec)) return "—";
  if (sec < 1) return `${sec.toFixed(2)}s`;
  if (sec < 60) return `${sec.toFixed(1).replace(/\.0$/, "")}s`;
  if (sec < 3600) {
    const m = Math.floor(sec / 60);
    const s = Math.round(sec % 60);
    return s > 0 ? `${m}m ${s}s` : `${m}m`;
  }
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function fmtDayShort(day: string): string {
  const parts = day.split("-");
  return parts.length === 3 ? `${parts[1]}/${parts[2]}` : day;
}

function fmtHour(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

function formatLabel(value: string): string {
  return value.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

const trendConfig = {
  total: { label: "Total articles", color: "#60a5fa" },
  ott: { label: "OTT relevant", color: "#34d399" },
  failed: { label: "AI failed", color: "#f87171" },
} satisfies ChartConfig;

const categoryConfig = {
  count: { label: "Articles", color: "#60a5fa" },
  ottCount: { label: "OTT relevant", color: "#34d399" },
} satisfies ChartConfig;

const platformConfig = {
  movies: { label: "Movies", color: "#a78bfa" },
  tv: { label: "TV / Series", color: "#38bdf8" },
} satisfies ChartConfig;

const cityConfig = {
  nowShowing: { label: "Now showing", color: "#f59e0b" },
  upcoming: { label: "Upcoming", color: "#34d399" },
} satisfies ChartConfig;

const notifConfig = {
  slack: { label: "Slack", color: "#34d399" },
  telegram: { label: "Telegram", color: "#38bdf8" },
  failed: { label: "Failed", color: "#f87171" },
} satisfies ChartConfig;

const hourlyAnnConfig = {
  published: { label: "Published", color: "#60a5fa" },
  discovered: { label: "Ingested", color: "#a78bfa" },
  analyzed: { label: "AI analyzed", color: "#34d399" },
} satisfies ChartConfig;

const hourlyNotifConfig = {
  slack: { label: "Slack sent", color: "#34d399" },
  telegram: { label: "Telegram sent", color: "#38bdf8" },
} satisfies ChartConfig;

const tokensDailyConfig = {
  inputTokens: { label: "Input tokens", color: "#60a5fa" },
  outputTokens: { label: "Output tokens", color: "#f59e0b" },
} satisfies ChartConfig;

const scrapeDurationConfig = {
  durationSec: { label: "Duration (s)", color: "#a78bfa" },
  releasesStored: { label: "Stored", color: "#34d399" },
} satisfies ChartConfig;

const upcomingWaveConfig = {
  ottMovies: { label: "OTT Movies", color: "#a78bfa" },
  ottTv: { label: "OTT TV", color: "#38bdf8" },
  theatrical: { label: "Theatrical", color: "#f59e0b" },
} satisfies ChartConfig;

export function StatusAnalyticsPanel({ now }: { now: number }) {
  const [days, setDays] = useState<AnalyticsDays>("30");
  const { data, isLoading, isFetching, error } = useQuery(analyticsQuery(days));

  if (isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-28 animate-pulse rounded-lg border bg-muted/30" />
        ))}
      </div>
    );
  }

  if (error || data?.error || !data?.analytics) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Could not load analytics</AlertTitle>
        <AlertDescription>
          {data?.error ?? (error instanceof Error ? error.message : "Analytics API unavailable.")}
        </AlertDescription>
      </Alert>
    );
  }

  const a = data.analytics;
  const ov = a.overview;
  const ta = a.timeAnalytics;
  const windowLabel = days === "all" ? "all time" : `last ${days} days`;

  const ottPct = ov.totalAnnouncements
    ? Math.round((100 * ov.ottAnnouncements) / ov.totalAnnouncements)
    : 0;
  const aiSuccessPct = ov.totalAnnouncements
    ? ((100 * ov.announcementsDone) / ov.totalAnnouncements).toFixed(1)
    : "0";
  const totalTokens = ov.totalAiInputTokens + ov.totalAiOutputTokens;

  const totalNotifs = a.notifications.byDestination.reduce((s, d) => s + d.total, 0);
  const sentNotifs = a.notifications.byDestination.reduce((s, d) => s + d.sent, 0);
  const notifSuccessPct = totalNotifs ? ((100 * sentNotifs) / totalNotifs).toFixed(1) : "100";

  const categoryChartData = a.announcements.byCategory.map((c) => ({
    ...c,
    label: formatLabel(c.category),
  }));

  const topPlatforms = a.ottReleases.byPlatform.slice(0, 10);

  return (
    <div className="space-y-6">
      {/* Time-range selector bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background/40 px-4 py-2.5">
        <div className="text-xs text-muted-foreground">
          Time window for trends, timings & hourly charts:{" "}
          <span className="font-semibold text-foreground">{windowLabel}</span>
          {isFetching && <span className="ml-2 text-accent">Updating…</span>}
        </div>
        <div className="flex items-center gap-1">
          {DAY_OPTIONS.map((opt) => (
            <Button
              key={opt.value}
              size="sm"
              variant={days === opt.value ? "default" : "ghost"}
              className="h-7 px-2.5 text-xs"
              onClick={() => setDays(opt.value)}
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </div>

      {/* Executive KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <KpiCard
          label="Announcements"
          value={ov.totalAnnouncements.toLocaleString()}
          sub={`${ottPct}% OTT · ${aiSuccessPct}% AI done`}
        />
        <KpiCard
          label="AI tokens used"
          value={fmtCompact(totalTokens)}
          sub={`${fmtCompact(ov.totalAiInputTokens)} in · ${fmtCompact(ov.totalAiOutputTokens)} out`}
        />
        <KpiCard
          label="OTT releases"
          value={ov.totalOttReleases}
          sub={`${ov.ottMovies} movies · ${ov.ottTv} TV · ${ov.ottUpcoming} upcoming`}
        />
        <KpiCard
          label="Theatrical (PVR)"
          value={ov.nowShowingFilms + ov.upcomingMovies}
          sub={`${ov.nowShowingFilms} playing · ${ov.upcomingMovies} upcoming · ${ov.activeCities} cities`}
        />
        <KpiCard
          label="TMDB & ratings"
          value={ov.totalTmdbMatched}
          sub={`${ov.totalRatedTitles} rated · avg IMDb ${a.enrichment.ratingsSummary.movieAvgImdb ?? "—"}`}
        />
        <KpiCard
          label="Notifications sent"
          value={ov.totalNotificationsSent}
          sub={`${notifSuccessPct}% delivery · Slack & Telegram`}
        />
      </div>

      {/* Pipeline Timings & Latency (Min / Median / Mean / p95 / Max) */}
      <Section
        title="Pipeline timings & latency"
        note={`${windowLabel} · min / median / mean / p95 / max`}
      >
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pipeline stage</TableHead>
                <TableHead className="text-right">Samples</TableHead>
                <TableHead className="text-right">Min</TableHead>
                <TableHead className="text-right">Median (p50)</TableHead>
                <TableHead className="text-right">Mean (avg)</TableHead>
                <TableHead className="text-right">p95</TableHead>
                <TableHead className="text-right">Max</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ta.timings.map((t) => (
                <TableRow key={t.key}>
                  <TableCell className="font-medium">{t.label}</TableCell>
                  <TableCell className="text-right tabular-nums text-muted-foreground">
                    {t.sampleSize.toLocaleString()}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {fmtDurationSec(t.minSec)}
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums text-emerald-300">
                    {fmtDurationSec(t.medianSec)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {fmtDurationSec(t.avgSec)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-amber-300">
                    {fmtDurationSec(t.p95Sec)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-muted-foreground">
                    {fmtDurationSec(t.maxSec)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Section>

      {/* Hourly Activity Patterns (IST 00:00 - 23:00) */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Hourly news & AI activity" note={`IST (00–23h) · ${windowLabel}`}>
          <ChartContainer config={hourlyAnnConfig} className="h-60 w-full">
            <AreaChart data={ta.hourlyAnnouncements} margin={{ left: -12, right: 8 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis
                dataKey="hour"
                tickFormatter={fmtHour}
                tickLine={false}
                axisLine={false}
                interval={3}
              />
              <YAxis tickLine={false} axisLine={false} width={40} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Area
                type="monotone"
                dataKey="published"
                stroke="var(--color-published)"
                fill="var(--color-published)"
                fillOpacity={0.15}
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="discovered"
                stroke="var(--color-discovered)"
                fill="var(--color-discovered)"
                fillOpacity={0.12}
                strokeWidth={1.5}
              />
              <Area
                type="monotone"
                dataKey="analyzed"
                stroke="var(--color-analyzed)"
                fill="var(--color-analyzed)"
                fillOpacity={0.2}
                strokeWidth={2}
              />
            </AreaChart>
          </ChartContainer>
        </Section>

        <Section title="Hourly notification deliveries" note={`IST (00–23h) · ${windowLabel}`}>
          <ChartContainer config={hourlyNotifConfig} className="h-60 w-full">
            <BarChart data={ta.hourlyNotifications} margin={{ left: -12, right: 8 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis
                dataKey="hour"
                tickFormatter={fmtHour}
                tickLine={false}
                axisLine={false}
                interval={3}
              />
              <YAxis tickLine={false} axisLine={false} width={35} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar dataKey="slack" stackId="hn" fill="var(--color-slack)" />
              <Bar
                dataKey="telegram"
                stackId="hn"
                fill="var(--color-telegram)"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ChartContainer>
        </Section>
      </div>

      {/* 1. News & AI Classification + Daily Token Trend */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Article ingestion & OTT yield" note={`${windowLabel} (IST)`}>
          {a.announcements.dailyTrend.length > 0 ? (
            <ChartContainer config={trendConfig} className="h-64 w-full">
              <AreaChart data={a.announcements.dailyTrend} margin={{ left: -12, right: 8 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis
                  dataKey="day"
                  tickFormatter={fmtDayShort}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis tickLine={false} axisLine={false} width={40} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Area
                  type="monotone"
                  dataKey="total"
                  stroke="var(--color-total)"
                  fill="var(--color-total)"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="ott"
                  stroke="var(--color-ott)"
                  fill="var(--color-ott)"
                  fillOpacity={0.22}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="failed"
                  stroke="var(--color-failed)"
                  fill="var(--color-failed)"
                  fillOpacity={0.2}
                  strokeWidth={1.5}
                />
              </AreaChart>
            </ChartContainer>
          ) : (
            <p className="text-sm text-muted-foreground">No announcement trend data yet.</p>
          )}
        </Section>

        <Section title="Daily AI token consumption" note={`${windowLabel} (IST)`}>
          {ta.aiTokensDaily.length > 0 ? (
            <ChartContainer config={tokensDailyConfig} className="h-64 w-full">
              <AreaChart data={ta.aiTokensDaily} margin={{ left: -4, right: 8 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis
                  dataKey="day"
                  tickFormatter={fmtDayShort}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis tickFormatter={fmtCompact} tickLine={false} axisLine={false} width={48} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Area
                  type="monotone"
                  dataKey="inputTokens"
                  stroke="var(--color-inputTokens)"
                  fill="var(--color-inputTokens)"
                  fillOpacity={0.2}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="outputTokens"
                  stroke="var(--color-outputTokens)"
                  fill="var(--color-outputTokens)"
                  fillOpacity={0.22}
                  strokeWidth={2}
                />
              </AreaChart>
            </ChartContainer>
          ) : (
            <p className="text-sm text-muted-foreground">No AI token data for this window.</p>
          )}
        </Section>
      </div>

      {/* Category Breakdown + Upcoming Release Wave */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Section
          title="Articles by AI category"
          note={`${a.announcements.duplicates.duplicateClusters} syndicated clusters`}
        >
          {categoryChartData.length > 0 ? (
            <ChartContainer config={categoryConfig} className="h-64 w-full">
              <BarChart data={categoryChartData} layout="vertical" margin={{ left: 16, right: 12 }}>
                <CartesianGrid horizontal={false} strokeDasharray="3 3" />
                <XAxis type="number" tickLine={false} axisLine={false} />
                <YAxis
                  dataKey="label"
                  type="category"
                  tickLine={false}
                  axisLine={false}
                  width={120}
                  tick={{ fontSize: 11 }}
                />
                <ChartTooltip content={<ChartTooltipContent />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Bar dataKey="count" fill="var(--color-count)" radius={[0, 4, 4, 0]} />
                <Bar dataKey="ottCount" fill="var(--color-ottCount)" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ChartContainer>
          ) : (
            <p className="text-sm text-muted-foreground">No category data available.</p>
          )}
        </Section>

        <Section title="Upcoming release calendar wave" note="next 60 days">
          {ta.upcomingTimeline.length > 0 ? (
            <ChartContainer config={upcomingWaveConfig} className="h-64 w-full">
              <BarChart data={ta.upcomingTimeline} margin={{ left: -12, right: 8 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis
                  dataKey="day"
                  tickFormatter={fmtDayShort}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis tickLine={false} axisLine={false} width={35} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Bar dataKey="ottMovies" stackId="u" fill="var(--color-ottMovies)" />
                <Bar dataKey="ottTv" stackId="u" fill="var(--color-ottTv)" />
                <Bar
                  dataKey="theatrical"
                  stackId="u"
                  fill="var(--color-theatrical)"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ChartContainer>
          ) : (
            <p className="text-sm text-muted-foreground">
              No upcoming releases in the next 60 days.
            </p>
          )}
        </Section>
      </div>

      {/* AI Provider & Token Usage + Feed Leaderboard */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Section
          title="AI provider & token usage"
          note={`${a.announcements.duplicates.extraCopies} duplicate articles detected`}
        >
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Provider</TableHead>
                  <TableHead>Model</TableHead>
                  <TableHead className="text-right">Articles</TableHead>
                  <TableHead className="text-right">Input tokens</TableHead>
                  <TableHead className="text-right">Output tokens</TableHead>
                  <TableHead className="text-right">Avg / article</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {a.announcements.byAiProvider.map((row) => {
                  const avg = row.count
                    ? Math.round((row.inputTokens + row.outputTokens) / row.count)
                    : 0;
                  return (
                    <TableRow key={`${row.provider}-${row.model}`}>
                      <TableCell className="capitalize">{row.provider}</TableCell>
                      <TableCell className="font-mono text-xs">{row.model}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.count.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {fmtCompact(row.inputTokens)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {fmtCompact(row.outputTokens)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {avg.toLocaleString()}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </Section>

        <Section
          title="Announcement feeds leaderboard"
          note={`${a.announcements.bySource.length} sources`}
        >
          <div className="max-h-72 overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Source</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">OTT %</TableHead>
                  <TableHead className="text-right">Failed</TableHead>
                  <TableHead>Newest</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {a.announcements.bySource.map((s) => {
                  const pct = s.total ? Math.round((100 * s.ottCount) / s.total) : 0;
                  return (
                    <TableRow key={s.slug}>
                      <TableCell>
                        <div className="font-medium">{s.name}</div>
                        <div className="text-xs text-muted-foreground">{s.publisher}</div>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{s.total}</TableCell>
                      <TableCell className="text-right tabular-nums">{pct}%</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {s.failedCount > 0 ? <Pill tone="warn">{s.failedCount}</Pill> : "0"}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {ago(s.newest, now)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </Section>
      </div>

      {/* 2. OTT Releases & Scrape Duration Trend */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="OTT releases by platform" note="top 10 platforms">
          {topPlatforms.length > 0 ? (
            <ChartContainer config={platformConfig} className="h-64 w-full">
              <BarChart data={topPlatforms} margin={{ left: -12, right: 8 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis
                  dataKey="platformName"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11 }}
                  interval={0}
                  angle={-20}
                  textAnchor="end"
                  height={55}
                />
                <YAxis tickLine={false} axisLine={false} width={35} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Bar
                  dataKey="movies"
                  stackId="a"
                  fill="var(--color-movies)"
                  radius={[0, 0, 0, 0]}
                />
                <Bar dataKey="tv" stackId="a" fill="var(--color-tv)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ChartContainer>
          ) : (
            <p className="text-sm text-muted-foreground">No OTT platform data available.</p>
          )}
        </Section>

        <Section title="OTT scrape duration & yield" note="last 20 runs">
          {a.ottReleases.scrapeRuns.length > 0 ? (
            <ChartContainer config={scrapeDurationConfig} className="h-64 w-full">
              <LineChart data={a.ottReleases.scrapeRuns} margin={{ left: -8, right: 8 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis
                  dataKey="id"
                  tickFormatter={(v) => `#${v}`}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis tickLine={false} axisLine={false} width={45} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Line
                  type="monotone"
                  dataKey="durationSec"
                  stroke="var(--color-durationSec)"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="releasesStored"
                  stroke="var(--color-releasesStored)"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ChartContainer>
          ) : (
            <p className="text-sm text-muted-foreground">No OTT scrape runs recorded.</p>
          )}
        </Section>
      </div>

      {/* OTT Scrape Run Funnel History Table */}
      <Section title="OTT scrape run history" note="last 20 runs">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Run</TableHead>
                <TableHead>Trigger</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Started</TableHead>
                <TableHead className="text-right">Duration</TableHead>
                <TableHead className="text-right">Discovered</TableHead>
                <TableHead className="text-right">Scraped</TableHead>
                <TableHead className="text-right">Extracted</TableHead>
                <TableHead className="text-right">Stored</TableHead>
                <TableHead className="text-right">TMDB</TableHead>
                <TableHead className="text-right">Errors</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {a.ottReleases.scrapeRuns
                .slice()
                .reverse()
                .map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>#{r.id}</TableCell>
                    <TableCell className="capitalize">{r.trigger}</TableCell>
                    <TableCell>
                      <Pill
                        tone={
                          r.status === "success" ? "ok" : r.status === "failed" ? "bad" : "warn"
                        }
                      >
                        {r.status}
                      </Pill>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      {ago(r.startedAt, now)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {fmtDurationSec(r.durationSec)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.articlesDiscovered}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{r.articlesScraped}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.releasesExtracted}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.releasesStored}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.tmdbMatched}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.errors}</TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        </div>
      </Section>

      {/* 3. Theatrical (PVR) & Release Date Tracking */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Theatrical coverage by city" note="PVR active + upcoming">
          {a.theatrical.byCity.length > 0 ? (
            <ChartContainer config={cityConfig} className="h-60 w-full">
              <BarChart data={a.theatrical.byCity} margin={{ left: -12, right: 8 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis dataKey="name" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} width={35} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Bar dataKey="nowShowing" fill="var(--color-nowShowing)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="upcoming" fill="var(--color-upcoming)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ChartContainer>
          ) : (
            <p className="text-sm text-muted-foreground">No city coverage data.</p>
          )}
        </Section>

        <Section title="Theatrical lifecycle, languages & genres">
          <div className="space-y-4">
            {ta.theatricalDuration && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <KpiCard
                  label="Avg theatre run"
                  value={
                    ta.theatricalDuration.avgDaysInTheatres !== null
                      ? `${ta.theatricalDuration.avgDaysInTheatres}d`
                      : "—"
                  }
                  sub={`${ta.theatricalDuration.activeCount} active`}
                />
                <KpiCard
                  label="Median run"
                  value={
                    ta.theatricalDuration.medianDaysInTheatres !== null
                      ? `${ta.theatricalDuration.medianDaysInTheatres}d`
                      : "—"
                  }
                  sub={`${ta.theatricalDuration.deactivatedCount} ended`}
                />
                <KpiCard
                  label="Min run"
                  value={
                    ta.theatricalDuration.minDaysInTheatres !== null
                      ? `${ta.theatricalDuration.minDaysInTheatres}d`
                      : "—"
                  }
                />
                <KpiCard
                  label="Max run"
                  value={
                    ta.theatricalDuration.maxDaysInTheatres !== null
                      ? `${ta.theatricalDuration.maxDaysInTheatres}d`
                      : "—"
                  }
                />
              </div>
            )}
            <div>
              <div className="mb-2 text-xs font-medium text-muted-foreground">
                Languages (Now Showing / Upcoming)
              </div>
              <div className="flex flex-wrap gap-2">
                {a.theatrical.byLanguage.map((l) => (
                  <span
                    key={l.language}
                    className="inline-flex items-center gap-1.5 rounded-md border bg-background/50 px-2.5 py-1 text-xs"
                  >
                    <span className="font-medium">{l.language}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {l.nowShowing}/{l.upcoming}
                    </span>
                  </span>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-2 text-xs font-medium text-muted-foreground">
                Top genres (Now Showing)
              </div>
              <div className="flex flex-wrap gap-2">
                {a.theatrical.byGenre.map((g) => (
                  <span
                    key={g.genre}
                    className="inline-flex items-center gap-1.5 rounded-md border bg-background/50 px-2.5 py-1 text-xs"
                  >
                    <span>{g.genre}</span>
                    <span className="tabular-nums text-muted-foreground">{g.count}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </Section>
      </div>

      {/* 4. TMDB Enrichment & Ratings */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="TMDB matching & ratings coverage">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {a.enrichment.tmdbMappings.map((m) => (
                <KpiCard
                  key={m.status}
                  label={`TMDB ${formatLabel(m.status)}`}
                  value={m.count}
                  sub={
                    m.avgConfidence !== null
                      ? `avg confidence ${(m.avgConfidence * 100).toFixed(0)}%`
                      : undefined
                  }
                />
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <KpiCard
                label="Movies rated"
                value={a.enrichment.ratingsSummary.movieRated}
                sub={`IMDb ${a.enrichment.ratingsSummary.movieImdb} (avg ${a.enrichment.ratingsSummary.movieAvgImdb ?? "—"}) · RT ${a.enrichment.ratingsSummary.movieRt} (avg ${a.enrichment.ratingsSummary.movieAvgRt ?? "—"}%)`}
              />
              <KpiCard
                label="TV series rated"
                value={a.enrichment.ratingsSummary.tvRated}
                sub={`IMDb ${a.enrichment.ratingsSummary.tvImdb} (avg ${a.enrichment.ratingsSummary.tvAvgImdb ?? "—"}) · RT ${a.enrichment.ratingsSummary.tvRt} (avg ${a.enrichment.ratingsSummary.tvAvgRt ?? "—"}%)`}
              />
            </div>
            {a.enrichment.tmdbSuggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>AI disambiguation suggestions:</span>
                {a.enrichment.tmdbSuggestions.map((s) => (
                  <Pill key={s.status} tone={s.status === "pending" ? "warn" : "ok"}>
                    {s.status}: {s.count}
                  </Pill>
                ))}
              </div>
            )}
          </div>
        </Section>

        <Section title="Top rated movies in catalog" note="by IMDb score">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead className="text-right">IMDb</TableHead>
                <TableHead className="text-right">Tomatometer</TableHead>
                <TableHead className="text-right">Metacritic</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {a.enrichment.topRatedMovies.map((m) => (
                <TableRow key={m.tmdbId}>
                  <TableCell className="font-medium">{m.title}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {m.imdbRating.toFixed(1)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {m.tomatometer !== null ? `${m.tomatometer}%` : "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{m.metacritic ?? "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>
      </div>

      {/* 5. Notifications & Delivery */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Notification deliveries" note={`${windowLabel} (IST)`}>
          {a.notifications.dailyVolume.length > 0 ? (
            <ChartContainer config={notifConfig} className="h-56 w-full">
              <BarChart data={a.notifications.dailyVolume} margin={{ left: -12, right: 8 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis
                  dataKey="day"
                  tickFormatter={fmtDayShort}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis tickLine={false} axisLine={false} width={35} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Bar dataKey="slack" stackId="n" fill="var(--color-slack)" />
                <Bar
                  dataKey="telegram"
                  stackId="n"
                  fill="var(--color-telegram)"
                  radius={[4, 4, 0, 0]}
                />
                <Bar dataKey="failed" stackId="n" fill="var(--color-failed)" />
              </BarChart>
            </ChartContainer>
          ) : (
            <p className="text-sm text-muted-foreground">No notification deliveries recorded.</p>
          )}
        </Section>

        <Section title="Delivery channels & outbox events">
          <div className="space-y-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Destination</TableHead>
                  <TableHead className="text-right">Sent</TableHead>
                  <TableHead className="text-right">Pending</TableHead>
                  <TableHead className="text-right">Failed</TableHead>
                  <TableHead className="text-right">Avg tries</TableHead>
                  <TableHead>Last sent</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {a.notifications.byDestination.map((d) => {
                  const pct = d.total ? Math.round((100 * d.sent) / d.total) : 100;
                  return (
                    <TableRow key={d.destination}>
                      <TableCell className="font-medium capitalize">
                        {d.destination}
                        <Progress value={pct} className="mt-1 h-1.5 w-20" />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{d.sent}</TableCell>
                      <TableCell className="text-right tabular-nums">{d.pending}</TableCell>
                      <TableCell className="text-right tabular-nums">{d.failed}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {d.avgAttempts ?? "—"}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {ago(d.lastSentAt, now)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>

            <div className="flex flex-wrap gap-2">
              {a.notifications.byEventType.map((e) => (
                <span
                  key={e.eventType}
                  className="inline-flex items-center gap-1.5 rounded-md border bg-background/50 px-2.5 py-1 text-xs"
                >
                  <span className="font-mono">{e.eventType}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {e.sent}/{e.total}
                  </span>
                </span>
              ))}
            </div>
          </div>
        </Section>
      </div>
    </div>
  );
}
