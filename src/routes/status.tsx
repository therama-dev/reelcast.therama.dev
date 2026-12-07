import { createFileRoute, redirect, type ErrorComponentProps } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Activity, BarChart3, Clapperboard, Clock, Cpu, Globe, KeyRound, RefreshCw, Rss, Share2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Progress } from "@/components/ui/progress";
import { EmptyRow, Pill, Section, Tile, toneForStatus } from "@/components/StatusPrimitives";
import { cn } from "@/lib/utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { statusQuery, STATUS_REFRESH_MS } from "@/lib/queries";
import { aiHealth, ago, until, type IngestRun, type Tone } from "@/lib/status.types";
import { getAdminSession } from "@/lib/admin-auth.functions";
import { AdminSignOutButton } from "@/components/AdminSignOutButton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { OttStatusPanel } from "./ott-status";
import { StatusAnalyticsPanel } from "@/components/StatusAnalyticsPanel";
import { StatusSocialPanel } from "@/components/StatusSocialPanel";
import { StatusVisitorsPanel } from "@/components/StatusVisitorsPanel";
import type {
  AnnouncementStats,
  ConfiguredAiKey,
  DailyKeyMetric,
  HourlyProcessingRow,
} from "@/lib/status.types";

/**
 * Hidden operations page for ott-api (AI queue, Gemini/Ollama/Claude keys, feeds, movie ingest runs).
 * Not linked from the site, marked noindex, and gated by the server-verified admin session.
 */
export const Route = createFileRoute("/status")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { statusTab: "service" | "harvest" | "keys" | "analytics" | "visitors" | "social" } => ({
    statusTab:
      search["statusTab"] === "harvest" ||
      search["statusTab"] === "keys" ||
      search["statusTab"] === "analytics" ||
      search["statusTab"] === "visitors" ||
      search["statusTab"] === "social"
        ? search["statusTab"]
        : "service",
  }),
  beforeLoad: async ({ location }) => {
    const session = await getAdminSession();
    if (!session.authenticated) {
      throw redirect({ to: "/admin/login", search: { redirect: location.href } });
    }
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(statusQuery()),
  head: () => ({
    meta: [{ title: "Status — Reelcast" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: StatusPage,
  errorComponent: ({ error }: ErrorComponentProps) => (
    <p className="p-12 text-center text-muted-foreground">
      {error instanceof Error ? error.message : "Something went wrong."}
    </p>
  ),
});

function runTone(status: string): Tone {
  return toneForStatus(status);
}

/** Re-renders every few seconds so "3m ago" labels keep moving between refetches. */
function useNow(ms = 5000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

function StatusPage() {
  const { data, refetch, isFetching } = useSuspenseQuery(statusQuery());
  const now = useNow();
  const { statusTab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { stats, runs } = data;
  const q = stats?.queue;
  const health = q ? aiHealth(q, now) : null;
  const latestRun = runs[0];

  const overall: Tone =
    !stats || health?.tone === "bad" || latestRun?.status === "failed"
      ? "bad"
      : latestRun?.status === "partial"
        ? "warn"
        : "ok";
  const overallLabel = !stats
    ? "API unreachable"
    : overall === "ok"
      ? "All good"
      : overall === "warn"
        ? "Needs a look"
        : "Problem";

  const claudePct =
    stats && q?.claudeDailyLimit
      ? Math.min(100, Math.round((100 * stats.analysedTodayUtc.claude) / q.claudeDailyLimit))
      : 0;

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <p className="mb-2 text-sm font-semibold uppercase tracking-[0.25em] text-accent">
        Operations center
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-4xl font-bold">Service operations</h1>
        <Pill tone={overall}>{overallLabel}</Pill>
        <span className="flex-1" />
        <span className="text-sm text-muted-foreground">
          Updated {ago(data.fetchedAt, now)} · refreshes every {STATUS_REFRESH_MS / 1000}s
        </span>
        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={cn("size-4", isFetching && "animate-spin")} /> Refresh
        </Button>
        <AdminSignOutButton />
      </div>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        Monitor platform health, OTT harvesting, and daily AI provider reliability.
      </p>

      <div className="mt-6 space-y-5">
        {data.error && (
          <Alert variant="destructive">
            <AlertTitle>Could not load everything</AlertTitle>
            <AlertDescription>{data.error}</AlertDescription>
          </Alert>
        )}

        <Tabs
          value={statusTab}
          onValueChange={(value) => {
            if (
              value === "service" ||
              value === "harvest" ||
              value === "keys" ||
              value === "analytics" ||
              value === "visitors" ||
              value === "social"
            ) {
              void navigate({
                search: (current) => ({ ...current, statusTab: value }),
                replace: true,
              });
            }
          }}
        >
          <TabsList className="grid h-auto w-full grid-cols-2 gap-1 rounded-lg p-1 sm:grid-cols-3 lg:grid-cols-6">
            <TabsTrigger
              value="service"
              className="h-auto min-h-12 flex-col gap-0.5 py-2 sm:flex-row sm:gap-2"
            >
              <Activity className="size-4 shrink-0" />
              <span className="text-left">
                <span className="block">Platform health</span>
                <span className="hidden text-xs font-normal text-muted-foreground sm:block">
                  Queue · feeds · PVR
                </span>
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="harvest"
              className="h-auto min-h-12 flex-col gap-0.5 py-2 sm:flex-row sm:gap-2"
            >
              <Clapperboard className="size-4 shrink-0" />
              <span className="text-left">
                <span className="block">OTT harvesting</span>
                <span className="hidden text-xs font-normal text-muted-foreground sm:block">
                  Runs · sources · coverage
                </span>
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="keys"
              className="h-auto min-h-12 flex-col gap-0.5 py-2 sm:flex-row sm:gap-2"
            >
              <KeyRound className="size-4 shrink-0" />
              <span className="text-left">
                <span className="block">AI key reliability</span>
                <span className="hidden text-xs font-normal text-muted-foreground sm:block">
                  Daily errors · failures
                </span>
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="analytics"
              className="h-auto min-h-12 flex-col gap-0.5 py-2 sm:flex-row sm:gap-2"
            >
              <BarChart3 className="size-4 shrink-0" />
              <span className="text-left">
                <span className="block">Analytics</span>
                <span className="hidden text-xs font-normal text-muted-foreground sm:block">
                  All services · trends
                </span>
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="visitors"
              className="h-auto min-h-12 flex-col gap-0.5 py-2 sm:flex-row sm:gap-2"
            >
              <Globe className="size-4 shrink-0" />
              <span className="text-left">
                <span className="block">Visitors</span>
                <span className="hidden text-xs font-normal text-muted-foreground sm:block">
                  Global · geo · UTM
                </span>
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="social"
              className="h-auto min-h-12 flex-col gap-0.5 py-2 sm:flex-row sm:gap-2"
            >
              <Share2 className="size-4 shrink-0" />
              <span className="text-left">
                <span className="block">Social media</span>
                <span className="hidden text-xs font-normal text-muted-foreground sm:block">
                  Posts · hourly · status
                </span>
              </span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="service" className="mt-5 space-y-5">
            <PlatformHealthTab
              stats={stats}
              q={q}
              health={health}
              latestRun={latestRun}
              runs={runs}
              claudePct={claudePct}
              now={now}
            />
          </TabsContent>

          <TabsContent value="harvest" className="mt-5 space-y-4">
            <div>
              <h2 className="text-lg font-semibold">OTT harvesting</h2>
              <p className="text-sm text-muted-foreground">
                Scraper run results, source coverage, release processing, and model usage.
              </p>
            </div>
            <OttStatusPanel data={data} now={now} />
          </TabsContent>

          <TabsContent value="keys" className="mt-5 space-y-4">
            <div>
              <h2 className="text-lg font-semibold">AI key reliability</h2>
              <p className="text-sm text-muted-foreground">
                Daily request errors and exhausted task failures, broken down by provider key.
              </p>
            </div>
            <KeyErrorsTab
              metrics={stats?.dailyKeyMetrics ?? []}
              configuredKeys={stats?.configuredAiKeys ?? []}
            />
          </TabsContent>

          <TabsContent value="analytics" className="mt-5 space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Analytics</h2>
              <p className="text-sm text-muted-foreground">
                Cross-service insights across announcements, OTT releases, theatrical PVR, TMDB
                enrichment, ratings, and notifications.
              </p>
            </div>
            <StatusAnalyticsPanel now={now} />
          </TabsContent>

          <TabsContent value="visitors" className="mt-5 space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Global visitors</h2>
              <p className="text-sm text-muted-foreground">
                Browser fingerprint sessions, countries, cities, and social traffic attribution.
              </p>
            </div>
            <StatusVisitorsPanel now={now} />
          </TabsContent>

          <TabsContent value="social" className="mt-5 space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Social media</h2>
              <p className="text-sm text-muted-foreground">
                Configured platforms, hourly posts per day (IST), and recent outbox deliveries.
              </p>
            </div>
            <StatusSocialPanel now={now} />
          </TabsContent>
        </Tabs>
      </div>
    </main>
  );
}

function PlatformHealthTab({
  stats,
  q,
  health,
  latestRun,
  runs,
  claudePct,
  now,
}: {
  stats: AnnouncementStats | undefined;
  q: AnnouncementStats["queue"] | undefined;
  health: ReturnType<typeof aiHealth> | null;
  latestRun: IngestRun | undefined;
  runs: IngestRun[];
  claudePct: number;
  now: number;
}) {
  const nowDate = new Date(now);
  const inScrapingWindow = nowDate.getUTCHours() === 0;
  const utcClock = nowDate.toLocaleTimeString([], {
    timeZone: "UTC",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const istClock = nowDate.toLocaleTimeString([], {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  const ottLatest = stats?.ottReleaseScraper?.latestRun ?? null;
  const configuredKeys = stats?.configuredAiKeys ?? [];
  const geminiKeysCount = configuredKeys.filter((k) => k.provider === "gemini").length;
  const activeKeysCount = configuredKeys.filter((k) => k.requests > 0).length;
  const totalAnalysedToday = stats
    ? (stats.analysedTodayUtc.ollama ?? 0) +
      stats.analysedTodayUtc.deepseek +
      stats.analysedTodayUtc.gemini +
      stats.analysedTodayUtc.claude
    : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card/60 p-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">Platform health</h2>
            <Pill tone={inScrapingWindow ? "warn" : "ok"}>
              {inScrapingWindow ? "00:00–01:00 UTC · Scraping window" : "01:00–23:59 UTC · Analysis active"}
            </Pill>
          </div>
          <p className="text-sm text-muted-foreground">
            {inScrapingWindow
              ? "Announcement AI analysis is paused during the 00:00–01:00 UTC scraping window. OTT harvest runs on Gemini primary + backup (DeepSeek retired)."
              : stats?.ollamaModel
                ? `Local Ollama (${stats.ollamaModel}) primary on announcements; Gemini (${geminiKeysCount || 1} key${geminiKeysCount === 1 ? "" : "s"}) primary on OTT harvest & backup on announcements, with Claude capped backup.`
                : `Gemini (${geminiKeysCount || 1} key${geminiKeysCount === 1 ? "" : "s"}) active across OTT harvest and announcements, with Claude capped backup (DeepSeek retired).`}
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border bg-background/80 px-3 py-2 text-xs text-muted-foreground">
          <Clock className="size-3.5 shrink-0" />
          <span className="tabular-nums font-medium text-foreground">{utcClock} UTC</span>
          <span>·</span>
          <span className="tabular-nums">{istClock} IST</span>
        </div>
      </div>

      {health?.why && (
        <Alert variant="destructive">
          <AlertTitle>AI analysis is stuck</AlertTitle>
          <AlertDescription>{health.why}</AlertDescription>
        </Alert>
      )}
      {latestRun?.status === "failed" && (
        <Alert variant="destructive">
          <AlertTitle>The last movie ingest failed</AlertTitle>
          <AlertDescription>{latestRun.error ?? "No message."}</AlertDescription>
        </Alert>
      )}

      {stats && q && health && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile
              label="AI queue"
              value={<Pill tone={health.tone}>{inScrapingWindow ? "Paused (00–01 UTC)" : health.label}</Pill>}
              sub={`${q.due} waiting · ${q.later} retry · ${q.failed} failed`}
            />
            <Tile
              label="Active AI pool"
              value={`${configuredKeys.length} keys`}
              sub={`${activeKeysCount} used today · DeepSeek retired`}
            />
            <Tile
              label="OTT scraper (latest)"
              value={
                ottLatest ? (
                  <Pill tone={runTone(ottLatest.status)}>{ottLatest.status}</Pill>
                ) : (
                  "—"
                )
              }
              sub={
                ottLatest
                  ? `${ottLatest.releasesStored} stored · ${ago(ottLatest.finishedAt ?? ottLatest.startedAt, now)}`
                  : "no runs yet"
              }
            />
            <Tile
              label="PVR ingest (latest)"
              value={latestRun ? <Pill tone={runTone(latestRun.status)}>{latestRun.status}</Pill> : "—"}
              sub={latestRun ? `${latestRun.trigger} · ${ago(latestRun.startedAt, now)}` : "no runs yet"}
            />
          </div>

          <Section title="AI analysis queue" note={`checks every ${q.sweepIntervalSeconds}s`}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <Tile label="Waiting now" value={q.due} sub={q.due ? `oldest ${ago(q.oldestDueSince, now)}` : "queue clear"} />
              <Tile label="Retry scheduled" value={q.later} sub="backoff or cooldown" />
              <Tile label="Failed" value={q.failed} sub="terminal errors" />
              <Tile label="Analysed last hour" value={q.analysedLastHour} />
              <Tile label="Analysed today" value={totalAnalysedToday} sub="UTC total" />
              <Tile
                label="Last analysed"
                value={ago(q.lastAnalysedAt, now)}
                sub={q.lastAnalysedAt ? new Date(q.lastAnalysedAt).toLocaleString() : undefined}
              />
            </div>
          </Section>

          <HourlyProcessingSection rows={stats.hourlyProcessingByDay ?? []} />

          <div className="grid gap-4 lg:grid-cols-5">
            <div className="space-y-4 lg:col-span-2">
              <Section title="Provider mix today" note="(UTC)">
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  <Tile
                    label="Ollama"
                    value={stats.analysedTodayUtc.ollama ?? 0}
                    sub={stats.ollamaModel ?? "local"}
                  />
                  <Tile label="Gemini" value={stats.analysedTodayUtc.gemini} sub={`${geminiKeysCount || 1} key${geminiKeysCount === 1 ? "" : "s"} · primary/backup`} />
                  <Tile
                    label="Claude"
                    value={stats.analysedTodayUtc.claude}
                    sub={`cap ${q.claudeDailyLimit}/d`}
                  />
                </div>
                {stats.analysedTodayUtc.deepseek > 0 && (
                  <div className="mt-2 text-xs text-muted-foreground">
                    Legacy DeepSeek today: <span className="tabular-nums font-medium">{stats.analysedTodayUtc.deepseek}</span> (retired)
                  </div>
                )}
                <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
                  <span>Claude daily budget used</span>
                  <span className="tabular-nums font-medium text-foreground">{claudePct}%</span>
                </div>
                <Progress value={claudePct} className="mt-2 h-2" />
                {stats.geminiModelSequence && stats.geminiModelSequence.length > 0 && (
                  <div className="mt-4 border-t pt-3">
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                      <Cpu className="size-3.5" />
                      <span>Announcement Gemini fallback sequence</span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {stats.geminiModelSequence.map((model, idx) => (
                        <span
                          key={model}
                          className="inline-flex items-center rounded border bg-muted/40 px-1.5 py-0.5 font-mono text-[11px]"
                        >
                          {idx + 1}. {model}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {stats.ottGeminiModelSequence && stats.ottGeminiModelSequence.length > 0 && (
                  <div className="mt-3 border-t pt-3">
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                      <Cpu className="size-3.5" />
                      <span>OTT harvest Gemini model rotation</span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {stats.ottGeminiModelSequence.map((model, idx) => (
                        <span
                          key={model}
                          className="inline-flex items-center rounded border bg-muted/40 px-1.5 py-0.5 font-mono text-[11px]"
                        >
                          {idx + 1}. {model}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </Section>

              {stats.tmdbSuggestions && (
                <Section title="TMDB disambiguation" note="low-confidence matches">
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <Tile label="Low conf." value={stats.tmdbSuggestions.lowConfidence} />
                    <Tile label="Pending" value={stats.tmdbSuggestions.pending} />
                    <Tile label="Approved" value={stats.tmdbSuggestions.approved} />
                    <Tile label="Abstained" value={stats.tmdbSuggestions.abstained} />
                  </div>
                </Section>
              )}
            </div>

            <div className="lg:col-span-3">
              <Section title="Active AI key pool" note="today UTC · DeepSeek retired">
                {configuredKeys.length > 0 ? (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {configuredKeys.map((k) => {
                      const statusTone: Tone =
                        k.failures > 0
                          ? "bad"
                          : k.errors > 0
                            ? "warn"
                            : inScrapingWindow && k.provider === "ollama"
                              ? "warn"
                              : "ok";
                      const statusText =
                        k.failures > 0
                          ? "failing"
                          : k.errors > 0
                            ? "degraded"
                            : inScrapingWindow && k.provider === "ollama"
                              ? "paused"
                              : k.requests > 0
                                ? "active"
                                : "ready";

                      return (
                        <div
                          key={`${k.provider}:${k.key}`}
                          className="flex flex-col justify-between gap-2 rounded-lg border bg-background/60 p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold capitalize">{k.provider}</span>
                              <span className="rounded border bg-muted/40 px-1.5 py-0.5 font-mono text-[11px]">
                                {k.key}
                              </span>
                            </div>
                            <Pill tone={statusTone}>{statusText}</Pill>
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-xs">
                            <div>
                              <span className="text-muted-foreground">Requests </span>
                              <span className="tabular-nums font-medium">{k.requests}</span>
                            </div>
                            <div>
                              <span className="text-muted-foreground">Errors </span>
                              <span className="tabular-nums font-medium">{k.errors}</span>
                            </div>
                            <div>
                              <span className="text-muted-foreground">Failures </span>
                              <span className="tabular-nums font-medium">{k.failures}</span>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {k.pipelines.map((p) => (
                              <span
                                key={p}
                                className="rounded bg-muted/50 px-1.5 py-0.5 text-[10px] text-muted-foreground"
                              >
                                {p}
                              </span>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No active AI keys reported for today.
                  </p>
                )}
              </Section>
            </div>
          </div>

          <Section title="Recent AI errors" note="(items not yet done)">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Article</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Tries</TableHead>
                    <TableHead>Next try</TableHead>
                    <TableHead>Error</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stats.recentErrors.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="min-w-64">{e.title}</TableCell>
                      <TableCell>
                        <Pill tone={e.status === "failed" ? "bad" : "warn"}>{e.status}</Pill>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{e.attempts}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        {e.status === "failed" ? "—" : until(e.nextAttemptAt, now)}
                      </TableCell>
                      <TableCell className="max-w-md break-words font-mono text-xs">
                        {e.error}
                      </TableCell>
                    </TableRow>
                  ))}
                  {stats.recentErrors.length === 0 && <EmptyRow cols={5}>No errors.</EmptyRow>}
                </TableBody>
              </Table>
            </div>
          </Section>
        </>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {stats && (
          <Section
            title="News feeds"
            note={`${stats.bySource.length} active sources`}
          >
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Source</TableHead>
                    <TableHead className="text-right">Articles</TableHead>
                    <TableHead>Newest</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stats.bySource.map((s) => {
                    const stale = !s.newest || now - Date.parse(s.newest) > 72 * 3600_000;
                    return (
                      <TableRow key={s.slug}>
                        <TableCell className="flex items-center gap-1.5 font-medium">
                          <Rss className="size-3 text-muted-foreground" />
                          <span>{s.slug}</span>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{s.n}</TableCell>
                        <TableCell>
                          {stale ? (
                            <Pill tone="warn">{s.newest ? ago(s.newest, now) : "none yet"}</Pill>
                          ) : (
                            ago(s.newest, now)
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {stats.bySource.length === 0 && <EmptyRow cols={3}>No active feeds.</EmptyRow>}
                </TableBody>
              </Table>
            </div>
          </Section>
        )}

        <Section title="Movie ingest runs" note="(PVR · 5 metro cities)">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Run</TableHead>
                  <TableHead>Trigger</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Started</TableHead>
                  <TableHead>Took</TableHead>
                  <TableHead>Error</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs">#{r.id}</TableCell>
                    <TableCell>{r.trigger}</TableCell>
                    <TableCell>
                      <Pill tone={runTone(r.status)}>{r.status}</Pill>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{ago(r.startedAt, now)}</TableCell>
                    <TableCell className="tabular-nums">
                      {r.finishedAt
                        ? `${Math.round((Date.parse(r.finishedAt) - Date.parse(r.startedAt)) / 1000)}s`
                        : "running"}
                    </TableCell>
                    <TableCell className="max-w-48 break-words font-mono text-xs">
                      {r.error ?? "—"}
                    </TableCell>
                  </TableRow>
                ))}
                {runs.length === 0 && <EmptyRow cols={6}>No runs yet.</EmptyRow>}
              </TableBody>
            </Table>
          </div>
        </Section>
      </div>
    </div>
  );
}

const PIPELINE_LABELS: Record<string, string> = {
  announcement: "Announcements",
  ott_release: "OTT Scraping",
  tmdb_disambiguation: "TMDB Match",
};

function formatPipelineLabel(pipeline: string) {
  return PIPELINE_LABELS[pipeline] ?? pipeline.replace(/_/g, " ");
}

function PipelineBadges({ pipelines }: { pipelines: string[] }) {
  if (!pipelines.length) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {pipelines.map((pipeline) => (
        <span
          key={pipeline}
          className="inline-flex items-center rounded-md border border-border/70 bg-muted/50 px-1.5 py-0.5 text-[11px] font-medium text-foreground/85 whitespace-nowrap"
        >
          {formatPipelineLabel(pipeline)}
        </span>
      ))}
    </div>
  );
}

function KeyErrorsTab({
  metrics,
  configuredKeys,
}: {
  metrics: DailyKeyMetric[];
  configuredKeys: ConfiguredAiKey[];
}) {
  const availableDays = Array.from(new Set(metrics.map((row) => row.day))).sort((a, b) =>
    b.localeCompare(a),
  );
  const [selectedDay, setSelectedDay] = useState<string>("all");
  const [selectedPipeline, setSelectedPipeline] = useState<string>("all");

  const activeDay = selectedDay === "all" || availableDays.includes(selectedDay) ? selectedDay : "all";

  const filteredMetrics = metrics.filter((row) => {
    if (activeDay !== "all" && row.day !== activeDay) return false;
    if (selectedPipeline !== "all" && !row.pipelines.includes(selectedPipeline)) return false;
    return true;
  });

  const filteredConfiguredKeys = configuredKeys.filter(
    (key) => selectedPipeline === "all" || key.pipelines.includes(selectedPipeline),
  );

  const totals = filteredMetrics.reduce(
    (sum, row) => ({
      tasksStarted: sum.tasksStarted + row.tasksStarted,
      requests: sum.requests + row.requests,
      errors: sum.errors + row.errors,
      failures: sum.failures + row.failures,
    }),
    { tasksStarted: 0, requests: 0, errors: 0, failures: 0 },
  );
  const keyCount = new Set(filteredMetrics.map((row) => row.provider + ":" + row.key)).size;
  const errorPercent = totals.requests ? (100 * totals.errors) / totals.requests : 0;
  const failurePercent = totals.tasksStarted ? (100 * totals.failures) / totals.tasksStarted : 0;

  const dayIndex = activeDay === "all" ? -1 : availableDays.indexOf(activeDay);
  const hasNewerDay = dayIndex > 0;
  const hasOlderDay = activeDay === "all" ? availableDays.length > 0 : dayIndex >= 0 && dayIndex < availableDays.length - 1;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card/50 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="key-report-day" className="text-xs font-medium text-muted-foreground">
            UTC Day
          </label>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!hasOlderDay}
              onClick={() => {
                if (activeDay === "all" && availableDays[0]) setSelectedDay(availableDays[0]);
                else if (dayIndex >= 0 && availableDays[dayIndex + 1]) setSelectedDay(availableDays[dayIndex + 1]);
              }}
              aria-label="Older UTC day"
            >
              Prev
            </Button>
            <select
              id="key-report-day"
              value={activeDay}
              onChange={(e) => setSelectedDay(e.target.value)}
              className="h-8 rounded-md border border-input bg-background px-2.5 text-sm shadow-xs focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="all">All 30 days</option>
              {availableDays.map((day, idx) => (
                <option key={day} value={day}>
                  {formatUtcDay(day)}
                  {idx === 0 ? " (Latest)" : ""}
                </option>
              ))}
            </select>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!hasNewerDay}
              onClick={() => {
                if (dayIndex > 0 && availableDays[dayIndex - 1]) setSelectedDay(availableDays[dayIndex - 1]);
              }}
              aria-label="Newer UTC day"
            >
              Next
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="key-report-pipeline" className="text-xs font-medium text-muted-foreground">
            Pipeline
          </label>
          <select
            id="key-report-pipeline"
            value={selectedPipeline}
            onChange={(e) => setSelectedPipeline(e.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-sm shadow-xs focus:outline-none focus:ring-1 focus:ring-ring"
          >
            <option value="all">All pipelines</option>
            <option value="announcement">Announcements</option>
            <option value="ott_release">OTT Scraping</option>
            <option value="tmdb_disambiguation">TMDB Match</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Tile
          label="Tracked keys"
          value={keyCount}
          sub={activeDay === "all" ? "in the 30-day window" : `on ${formatUtcDay(activeDay)}`}
        />
        <Tile label="Requests" value={totals.requests} />
        <Tile
          label="Request errors"
          value={totals.errors}
          sub={errorPercent.toFixed(2) + "% of requests"}
        />
        <Tile
          label="Exhausted failures"
          value={totals.failures}
          sub={failurePercent.toFixed(2) + "% of tasks"}
        />
        <Tile label="Tasks started" value={totals.tasksStarted} />
      </div>

      <Section
        title="Daily errors by provider key"
        note={activeDay === "all" ? "UTC · last 30 days" : `UTC · ${formatUtcDay(activeDay)}`}
      >
        <p className="mb-4 text-sm text-muted-foreground">
          Each row aggregates that key across its pipelines for one UTC day. Errors count failed
          request attempts, including retries; failures count tasks that exhausted that provider key.
        </p>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>UTC day</TableHead>
                <TableHead>Provider</TableHead>
                <TableHead>Key label</TableHead>
                <TableHead>Pipelines</TableHead>
                <TableHead className="text-right">Tasks</TableHead>
                <TableHead className="text-right">Requests</TableHead>
                <TableHead className="text-right">Errors</TableHead>
                <TableHead className="text-right">Error rate</TableHead>
                <TableHead className="text-right">Failures</TableHead>
                <TableHead className="text-right">Failure rate</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredMetrics.map((row, index) => (
                <TableRow key={row.day + ":" + row.provider + ":" + row.key + ":" + index}>
                  <TableCell className="whitespace-nowrap">{formatUtcDay(row.day)}</TableCell>
                  <TableCell className="capitalize">{row.provider}</TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-xs">{row.key}</TableCell>
                  <TableCell className="min-w-44">
                    <PipelineBadges pipelines={row.pipelines} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{row.tasksStarted}</TableCell>
                  <TableCell className="text-right tabular-nums">{row.requests}</TableCell>
                  <TableCell className="text-right tabular-nums">{row.errors}</TableCell>
                  <TableCell className="text-right">
                    <Pill tone={row.errors > 0 ? "warn" : "ok"}>
                      {row.errorPercent.toFixed(2)}%
                    </Pill>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{row.failures}</TableCell>
                  <TableCell className="text-right">
                    <Pill tone={row.failures > 0 ? "bad" : "ok"}>
                      {row.failurePercent.toFixed(2)}%
                    </Pill>
                  </TableCell>
                </TableRow>
              ))}
              {filteredMetrics.length === 0 && (
                <EmptyRow cols={10}>
                  No key metrics match the selected UTC day and pipeline filter.
                </EmptyRow>
              )}
            </TableBody>
          </Table>
        </div>
      </Section>

      {filteredConfiguredKeys.length > 0 && (
        <Section title="Configured AI keys & pipelines" note="Active pool · today UTC">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Provider</TableHead>
                  <TableHead>Key label</TableHead>
                  <TableHead>Pipelines</TableHead>
                  <TableHead className="text-right">Tasks</TableHead>
                  <TableHead className="text-right">Requests</TableHead>
                  <TableHead className="text-right">Errors</TableHead>
                  <TableHead className="text-right">Failures</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredConfiguredKeys.map((item) => (
                  <TableRow key={item.provider + ":" + item.key}>
                    <TableCell className="capitalize">{item.provider}</TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-xs">{item.key}</TableCell>
                    <TableCell className="min-w-44">
                      <PipelineBadges pipelines={item.pipelines} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{item.tasksStarted}</TableCell>
                    <TableCell className="text-right tabular-nums">{item.requests}</TableCell>
                    <TableCell className="text-right tabular-nums">{item.errors}</TableCell>
                    <TableCell className="text-right tabular-nums">{item.failures}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Section>
      )}

      <p className="text-xs text-muted-foreground">
        Rates use each row’s API-provided denominator: errors ÷ request attempts, and failures ÷
        tasks started. Credential values are never displayed; the table shows configured key labels.
      </p>
    </>
  );
}

function formatUtcDay(day: string): string {
  return new Date(day + "T00:00:00Z").toLocaleDateString(undefined, {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

const hourlyProcessingConfig = {
  analyzed: { label: "Processed (AI)", color: "#34d399" },
  discovered: { label: "Ingested", color: "#60a5fa" },
} satisfies ChartConfig;

function formatShortDay(day: string): string {
  const parts = day.split("-");
  return parts.length === 3 ? `${parts[1]}/${parts[2]}` : day;
}

function HourlyProcessingSection({ rows }: { rows: HourlyProcessingRow[] }) {
  const days = useMemo(() => {
    const unique = Array.from(new Set(rows.map((r) => r.day))).sort();
    return unique;
  }, [rows]);

  const latestDay = days[days.length - 1] ?? "";
  const [selectedDay, setSelectedDay] = useState<string>("latest");

  const activeDay = selectedDay === "latest" ? latestDay : selectedDay;

  const chartData = useMemo(() => {
    if (activeDay === "all") {
      return rows.map((r) => ({
        label: `${formatShortDay(r.day)} ${String(r.hour).padStart(2, "0")}:00`,
        discovered: r.discovered,
        analyzed: r.analyzed,
      }));
    }
    return rows
      .filter((r) => r.day === activeDay)
      .map((r) => ({
        label: `${String(r.hour).padStart(2, "0")}:00`,
        discovered: r.discovered,
        analyzed: r.analyzed,
      }));
  }, [rows, activeDay]);

  const totals = useMemo(() => {
    let analyzed = 0;
    let discovered = 0;
    for (const d of chartData) {
      analyzed += d.analyzed;
      discovered += d.discovered;
    }
    return { analyzed, discovered };
  }, [chartData]);

  return (
    <Section
      title="Articles processed per hour"
      note={
        rows.length > 0
          ? `${activeDay === "all" ? `Last ${days.length} days` : activeDay} · ${totals.analyzed} processed · ${totals.discovered} ingested (IST)`
          : "IST · awaiting data"
      }
    >
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No hourly article processing data returned by the API yet.
        </p>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={activeDay === "all" ? "default" : "outline"}
              className="h-7 px-2.5 text-xs"
              onClick={() => setSelectedDay("all")}
            >
              All {days.length}d
            </Button>
            {[...days].reverse().map((day) => {
              const isSelected = activeDay === day;
              return (
                <Button
                  key={day}
                  type="button"
                  size="sm"
                  variant={isSelected ? "default" : "outline"}
                  className="h-7 px-2.5 text-xs tabular-nums"
                  onClick={() => setSelectedDay(day === latestDay ? "latest" : day)}
                >
                  {day === latestDay ? `Today (${formatShortDay(day)})` : formatShortDay(day)}
                </Button>
              );
            })}
          </div>

          <ChartContainer config={hourlyProcessingConfig} className="h-[260px] w-full">
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                minTickGap={activeDay === "all" ? 28 : 12}
                fontSize={11}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
                width={36}
                fontSize={11}
              />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar dataKey="discovered" fill="var(--color-discovered)" radius={[3, 3, 0, 0]} />
              <Bar dataKey="analyzed" fill="var(--color-analyzed)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ChartContainer>
        </div>
      )}
    </Section>
  );
}

