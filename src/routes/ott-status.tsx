import { useQuery } from "@tanstack/react-query";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DAY_OPTIONS, EmptyRow, Pill, Section, Tile, toneForStatus } from "@/components/StatusPrimitives";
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
import type { AnalyticsDays, OttReleaseScraperStatus, StatusResult } from "@/lib/status.types";
import { ago } from "@/lib/status.types";

/** Legacy URL retained so existing bookmarks open the OTT harvesting tab. */
export const Route = createFileRoute("/ott-status")({
  loader: () => {
    throw redirect({ href: "/status?statusTab=harvest" });
  },
  head: () => ({
    meta: [
      { title: "OTT ingest status — Reelcast" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: () => null,
});

const platformConfig = {
  movies: { label: "Movies", color: "#a78bfa" },
  tv: { label: "TV / Series", color: "#38bdf8" },
} satisfies ChartConfig;

const scrapeDurationConfig = {
  durationSec: { label: "Duration (s)", color: "#a78bfa" },
  releasesStored: { label: "Stored", color: "#34d399" },
} satisfies ChartConfig;

const upcomingWaveConfig = {
  ottMovies: { label: "OTT movies", color: "#38bdf8" },
  ottTv: { label: "OTT TV", color: "#a78bfa" },
  theatrical: { label: "Theatrical", color: "#f59e0b" },
} satisfies ChartConfig;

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

function pct(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

export function OttStatusPanel({ data, now }: { data: StatusResult; now: number }) {
  const [days, setDays] = useState<AnalyticsDays>("30");
  const [authorityFilter, setAuthorityFilter] = useState<string>("all");
  const analytics = useQuery(analyticsQuery(days));
  const scraper: OttReleaseScraperStatus | null = data.stats?.ottReleaseScraper ?? null;
  const run = scraper?.latestRun ?? null;

  const errors = new Map<string, string>();
  for (const [source, message] of Object.entries(run?.stats?.sourceErrors ?? {})) {
    errors.set(source, message);
  }
  for (const source of scraper?.sourceCoverage ?? []) {
    if (source.error) {
      const existing = errors.get(source.sourceName);
      errors.set(source.sourceName, existing ? existing + "; " + source.error : source.error);
    }
  }

  const runDurationSec =
    run?.finishedAt && run?.startedAt
      ? Math.max(0, (Date.parse(run.finishedAt) - Date.parse(run.startedAt)) / 1000)
      : null;

  const filteredSources = (scraper?.sourceCoverage ?? []).filter(
    (source) => authorityFilter === "all" || source.authority === authorityFilter,
  );

  const ratingMatched = scraper?.ratingCoverage.matchedTitles ?? 0;
  const ratedPct = pct(scraper?.ratingCoverage.ratedTitles ?? 0, ratingMatched);
  const imdbPct = pct(scraper?.ratingCoverage.imdbRated ?? 0, ratingMatched);
  const rtPct = pct(scraper?.ratingCoverage.rottenTomatoesRated ?? 0, ratingMatched);

  const a = analytics.data?.analytics;
  const topPlatforms = a?.ottReleases.byPlatform.slice(0, 10) ?? [];
  const scrapeRuns = a?.ottReleases.scrapeRuns ?? [];
  const upcomingTimeline = a?.upcomingTimeline ?? [];

  return (
    <div className="space-y-5">
      {!scraper && (
        <Alert variant="destructive">
          <AlertTitle>OTT scraper statistics unavailable</AlertTitle>
          <AlertDescription>
            The status API did not return OTT harvest statistics. Check the ott-api deployment.
          </AlertDescription>
        </Alert>
      )}
      {run?.error && (
        <Alert variant="destructive">
          <AlertTitle>Latest OTT harvest error</AlertTitle>
          <AlertDescription>{run.error}</AlertDescription>
        </Alert>
      )}

      {run && scraper && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card/60 p-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold">Latest harvest · run #{run.id}</h3>
                <Pill tone={toneForStatus(run.status)}>{run.status}</Pill>
                <span className="rounded border bg-background/70 px-2 py-0.5 text-xs text-muted-foreground">
                  {run.trigger} · {run.sourcesTotal} sources
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Window {run.fromDate ?? "—"} – {run.toDate ?? "—"} · Started{" "}
                {ago(run.startedAt, now)} · Duration {fmtDurationSec(runDurationSec)} ·{" "}
                {run.errors} errors · {run.conflicts} conflicts
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-lg border bg-background/70 p-1">
              {DAY_OPTIONS.map((opt) => (
                <Button
                  key={opt.value}
                  type="button"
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

          <Section title="Harvest funnel · latest run" note="Gemini primary + backup · DeepSeek retired">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <Tile label="Discovered" value={run.articlesDiscovered} sub="feed & sitemap items" />
              <Tile
                label="Scraped"
                value={run.articlesScraped}
                sub={`${pct(run.articlesScraped, run.articlesDiscovered)}% of discovered`}
              />
              <Tile
                label="Extracted"
                value={run.releasesExtracted}
                sub="candidate releases"
              />
              <Tile label="Stored" value={run.releasesStored} sub="deduplicated rows" />
              <Tile
                label="TMDB matched"
                value={run.tmdbMatched}
                sub={`${pct(run.tmdbMatched, run.releasesStored)}% of stored`}
              />
              <Tile
                label="Ratings refreshed"
                value={run.stats?.ratingsRefreshed ?? 0}
                sub="MDBList + OMDb"
              />
            </div>
          </Section>

          {/* Analytics brought in from Analytics tab */}
          {analytics.error && (
            <Alert variant="destructive">
              <AlertTitle>Analytics unavailable</AlertTitle>
              <AlertDescription>
                {analytics.error instanceof Error
                  ? analytics.error.message
                  : "Could not load OTT analytics."}
              </AlertDescription>
            </Alert>
          )}

          {a && (
            <>
              <div className="grid gap-4 lg:grid-cols-2">
                <Section title="OTT scrape duration & yield" note="last 20 runs">
                  {scrapeRuns.length > 0 ? (
                    <ChartContainer config={scrapeDurationConfig} className="h-64 w-full">
                      <LineChart data={scrapeRuns} margin={{ left: -8, right: 8 }}>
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
                        <Bar
                          dataKey="tv"
                          stackId="a"
                          fill="var(--color-tv)"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ChartContainer>
                  ) : (
                    <p className="text-sm text-muted-foreground">No OTT platform data available.</p>
                  )}
                </Section>
              </div>

              <Section title="Upcoming release calendar wave" note="next 60 days">
                {upcomingTimeline.length > 0 ? (
                  <ChartContainer config={upcomingWaveConfig} className="h-64 w-full">
                    <BarChart data={upcomingTimeline} margin={{ left: -12, right: 8 }}>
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
            </>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <Section title="AI model usage · latest run" note={`run #${run.id}`}>
              <div className="mb-3 flex flex-wrap gap-2 text-xs">
                <span className="rounded border bg-muted/40 px-2 py-1">
                  Gemini: <strong>{run.geminiRequests}</strong> req
                </span>
                {run.claudeRequests > 0 && (
                  <span className="rounded border bg-muted/40 px-2 py-1">
                    Claude: <strong>{run.claudeRequests}</strong> req
                  </span>
                )}
                {run.deepseekRequests > 0 && (
                  <span className="rounded border bg-muted/40 px-2 py-1 text-muted-foreground">
                    DeepSeek (retired): <strong>{run.deepseekRequests}</strong> req ·{" "}
                    <strong>{run.deepseekRetries}</strong> retries
                  </span>
                )}
              </div>
              {data.stats?.ottGeminiModelSequence && data.stats.ottGeminiModelSequence.length > 0 && (
                <div className="mb-3 flex flex-wrap items-center gap-1 text-[11px]">
                  <span className="mr-1 text-muted-foreground">Models:</span>
                  {data.stats.ottGeminiModelSequence.map((model, idx) => (
                    <span
                      key={model}
                      className="inline-flex items-center rounded border bg-muted/40 px-1.5 py-0.5 font-mono"
                    >
                      {idx + 1}. {model}
                    </span>
                  ))}
                </div>
              )}
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Provider</TableHead>
                      <TableHead>Key</TableHead>
                      <TableHead className="text-right">Requests</TableHead>
                      <TableHead className="text-right">Retries</TableHead>
                      <TableHead className="text-right">Failures</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {scraper.modelUsageLatestRun.map((item) => (
                      <TableRow key={`${item.provider}-${item.key}`}>
                        <TableCell className="capitalize">{item.provider}</TableCell>
                        <TableCell className="font-mono text-xs">{item.key}</TableCell>
                        <TableCell className="text-right tabular-nums">{item.requests}</TableCell>
                        <TableCell className="text-right tabular-nums">{item.retries}</TableCell>
                        <TableCell className="text-right tabular-nums">{item.failures}</TableCell>
                      </TableRow>
                    ))}
                    {scraper.modelUsageLatestRun.length === 0 && (
                      <EmptyRow cols={5}>No model usage recorded for this run.</EmptyRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </Section>

            <Section title="Rating coverage" note={`${ratingMatched} TMDB matched`}>
              <div className="grid grid-cols-2 gap-3">
                <Tile label="TMDB matched titles" value={ratingMatched} />
                <Tile
                  label="Titles with ratings"
                  value={scraper.ratingCoverage.ratedTitles}
                  sub={`${ratedPct}% coverage`}
                />
                <Tile
                  label="IMDb ratings"
                  value={scraper.ratingCoverage.imdbRated}
                  sub={`${imdbPct}% coverage`}
                />
                <Tile
                  label="Rotten Tomatoes"
                  value={scraper.ratingCoverage.rottenTomatoesRated}
                  sub={`${rtPct}% coverage`}
                />
              </div>
              <div className="mt-4 space-y-2.5 text-xs">
                <div>
                  <div className="mb-1 flex justify-between text-muted-foreground">
                    <span>Any rating</span>
                    <span className="tabular-nums font-medium text-foreground">{ratedPct}%</span>
                  </div>
                  <Progress value={ratedPct} className="h-1.5" />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-muted-foreground">
                    <span>IMDb</span>
                    <span className="tabular-nums font-medium text-foreground">{imdbPct}%</span>
                  </div>
                  <Progress value={imdbPct} className="h-1.5" />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-muted-foreground">
                    <span>Rotten Tomatoes</span>
                    <span className="tabular-nums font-medium text-foreground">{rtPct}%</span>
                  </div>
                  <Progress value={rtPct} className="h-1.5" />
                </div>
              </div>
            </Section>
          </div>

          {scrapeRuns.length > 0 && (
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
                    {scrapeRuns
                      .slice()
                      .reverse()
                      .map((r) => (
                        <TableRow key={r.id}>
                          <TableCell className="font-mono text-xs">#{r.id}</TableCell>
                          <TableCell className="capitalize">{r.trigger}</TableCell>
                          <TableCell>
                            <Pill tone={toneForStatus(r.status)}>{r.status}</Pill>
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
                          <TableCell className="text-right tabular-nums">
                            {r.articlesScraped}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {r.releasesExtracted}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {r.releasesStored}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {r.tmdbMatched}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{r.errors}</TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </div>
            </Section>
          )}

          <Section
            title="Source coverage"
            note={`${filteredSources.length} of ${scraper.sourceCoverage.length} sources`}
          >
            <div className="mb-3 flex flex-wrap gap-1.5">
              {(["all", "primary", "regional", "publisher"] as const).map((auth) => (
                <Button
                  key={auth}
                  type="button"
                  size="sm"
                  variant={authorityFilter === auth ? "default" : "outline"}
                  className="h-7 px-2.5 text-xs capitalize"
                  onClick={() => setAuthorityFilter(auth)}
                >
                  {auth}
                </Button>
              ))}
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Source</TableHead>
                    <TableHead>Authority</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Found</TableHead>
                    <TableHead className="text-right">Scraped</TableHead>
                    <TableHead className="text-right">Extracted</TableHead>
                    <TableHead className="text-right">Stored</TableHead>
                    <TableHead className="text-right">Errors</TableHead>
                    <TableHead>Last error</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredSources.map((source) => (
                    <TableRow key={source.sourceKey}>
                      <TableCell className="whitespace-nowrap font-medium">
                        {source.sourceName}
                      </TableCell>
                      <TableCell className="capitalize text-xs text-muted-foreground">
                        {source.authority}
                      </TableCell>
                      <TableCell>
                        <Pill tone={toneForStatus(source.status)}>{source.status}</Pill>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{source.discovered}</TableCell>
                      <TableCell className="text-right tabular-nums">{source.scraped}</TableCell>
                      <TableCell className="text-right tabular-nums">{source.extracted}</TableCell>
                      <TableCell className="text-right tabular-nums">{source.stored}</TableCell>
                      <TableCell className="text-right tabular-nums">{source.errors}</TableCell>
                      <TableCell className="min-w-56 break-words font-mono text-xs">
                        {source.error ?? "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredSources.length === 0 && (
                    <EmptyRow cols={9}>No source coverage matches this filter.</EmptyRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </Section>

          <Section title="Harvest errors" note={`${errors.size} sources`}>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Source</TableHead>
                    <TableHead>Error</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...errors.entries()].map(([source, message]) => (
                    <TableRow key={source}>
                      <TableCell className="whitespace-nowrap font-medium">{source}</TableCell>
                      <TableCell className="break-words font-mono text-xs">{message}</TableCell>
                    </TableRow>
                  ))}
                  {errors.size === 0 && (
                    <EmptyRow cols={2}>No source errors reported for this run.</EmptyRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </Section>
        </>
      )}
    </div>
  );
}
