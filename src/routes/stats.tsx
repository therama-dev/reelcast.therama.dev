import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { BarChart3, Clapperboard, Film, Newspaper, Star, Tv } from "lucide-react";
import { useState } from "react";
import { normalizeLanguage } from "@/lib/languages";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DAY_OPTIONS, Section, Tile as KpiTile } from "@/components/StatusPrimitives";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { publicStatsQuery } from "@/lib/queries";
import { ago, type AnalyticsDays } from "@/lib/status.types";

export const Route = createFileRoute("/stats")({
  loader: ({ context }) => context.queryClient.ensureQueryData(publicStatsQuery("30")),
  head: () => ({
    meta: [
      { title: "Release & Streaming Statistics — Reelcast" },
      {
        name: "description",
        content:
          "Live statistics for Indian theatrical releases, upcoming OTT streaming titles, platforms, cities, and entertainment news.",
      },
    ],
  }),
  component: PublicStatsPage,
});

const waveConfig = {
  ottMovies: { label: "OTT movies", color: "#38bdf8" },
  ottTv: { label: "OTT series", color: "#a78bfa" },
  theatrical: { label: "Theatrical", color: "#f59e0b" },
} satisfies ChartConfig;

const platformConfig = {
  movies: { label: "Movies", color: "#a78bfa" },
  tv: { label: "Series", color: "#38bdf8" },
} satisfies ChartConfig;

const cityConfig = {
  nowShowing: { label: "Now showing", color: "#f59e0b" },
  upcoming: { label: "Upcoming", color: "#34d399" },
} satisfies ChartConfig;

const newsTrendConfig = {
  total: { label: "All articles", color: "#60a5fa" },
  ott: { label: "OTT news", color: "#34d399" },
} satisfies ChartConfig;

function fmtDayShort(day: string): string {
  const parts = day.split("-");
  return parts.length === 3 ? `${parts[1]}/${parts[2]}` : day;
}

function fmtDayFull(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function fmtCategory(value: string): string {
  return value.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function PublicStatsPage() {
  const [days, setDays] = useState<AnalyticsDays>("30");
  const { data, isLoading } = useQuery(publicStatsQuery(days));
  const stats = data?.stats ?? null;
  // Use the server response timestamp for relative labels. Calling Date.now() during
  // render can make SSR and the first client render disagree around an `ago` boundary.
  const now = data?.fetchedAt ? Date.parse(data.fetchedAt) : 0;
  const windowLabel = days === "all" ? "all time" : `last ${days} days`;

  const topPlatforms = stats?.ottReleases.byPlatform.slice(0, 10) ?? [];
  const topLanguages = stats?.ottReleases.byLanguage.slice(0, 10) ?? [];
  const topGenres = stats?.theatrical.byGenre.slice(0, 10) ?? [];

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="size-5 text-primary" />
              <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
                Reelcast Statistics
              </h1>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Release trends across Indian theatres, OTT streaming platforms, and entertainment news.
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-lg border bg-card p-1">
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

        {data?.error && (
          <Alert variant="destructive">
            <AlertTitle>Unable to load statistics</AlertTitle>
            <AlertDescription>{data.error}</AlertDescription>
          </Alert>
        )}

        {isLoading && !stats && (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} className="h-24 animate-pulse bg-card/40" />
            ))}
          </div>
        )}

        {stats && (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <KpiTile
                icon={<Tv className="size-4 text-sky-400" />}
                label="OTT releases"
                value={stats.overview.totalOttReleases}
                sub={`${stats.overview.ottMovies} movies · ${stats.overview.ottTv} series · ${stats.overview.ottUpcoming} upcoming`}
              />
              <KpiTile
                icon={<Clapperboard className="size-4 text-amber-400" />}
                label="In theatres & upcoming"
                value={stats.overview.nowShowingFilms + stats.overview.upcomingMovies}
                sub={`${stats.overview.nowShowingFilms} now showing · ${stats.overview.upcomingMovies} upcoming · ${stats.overview.activeCities} cities`}
              />
              <KpiTile
                icon={<Newspaper className="size-4 text-emerald-400" />}
                label="Entertainment news"
                value={stats.overview.totalArticles}
                sub={`${stats.overview.ottRelevantArticles} OTT updates · ${windowLabel}`}
              />
              <KpiTile
                icon={<Star className="size-4 text-yellow-400" />}
                label="Rated titles"
                value={stats.overview.totalRatedTitles}
                sub={
                  stats.ratings.movieAvgImdb
                    ? `Avg IMDb ${stats.ratings.movieAvgImdb} · RT ${stats.ratings.movieAvgRt ?? "—"}%`
                    : "IMDb & Rotten Tomatoes"
                }
              />
            </div>

            <Section title="Upcoming release calendar" note="next 60 days">
              {stats.upcomingTimeline.length > 0 ? (
                <ChartContainer config={waveConfig} className="h-64 w-full">
                  <BarChart data={stats.upcomingTimeline} margin={{ left: -12, right: 8 }}>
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
                  No upcoming releases scheduled in the next 60 days.
                </p>
              )}
            </Section>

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
                      <Bar dataKey="movies" stackId="p" fill="var(--color-movies)" />
                      <Bar
                        dataKey="tv"
                        stackId="p"
                        fill="var(--color-tv)"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ChartContainer>
                ) : (
                  <p className="text-sm text-muted-foreground">No platform data available.</p>
                )}
              </Section>

              <Section title="Theatrical coverage by city" note="now showing & upcoming">
                {stats.theatrical.byCity.length > 0 ? (
                  <ChartContainer config={cityConfig} className="h-64 w-full">
                    <BarChart data={stats.theatrical.byCity} margin={{ left: -12, right: 8 }}>
                      <CartesianGrid vertical={false} strokeDasharray="3 3" />
                      <XAxis dataKey="name" tickLine={false} axisLine={false} />
                      <YAxis tickLine={false} axisLine={false} width={35} />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <ChartLegend content={<ChartLegendContent />} />
                      <Bar dataKey="nowShowing" stackId="c" fill="var(--color-nowShowing)" />
                      <Bar
                        dataKey="upcoming"
                        stackId="c"
                        fill="var(--color-upcoming)"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ChartContainer>
                ) : (
                  <p className="text-sm text-muted-foreground">No city coverage available.</p>
                )}
              </Section>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <Section title="News volume" note={windowLabel}>
                {stats.news.dailyTrend.length > 0 ? (
                  <ChartContainer config={newsTrendConfig} className="h-60 w-full">
                    <AreaChart data={stats.news.dailyTrend} margin={{ left: -12, right: 8 }}>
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
                      <Area
                        type="monotone"
                        dataKey="total"
                        stroke="var(--color-total)"
                        fill="var(--color-total)"
                        fillOpacity={0.18}
                      />
                      <Area
                        type="monotone"
                        dataKey="ott"
                        stroke="var(--color-ott)"
                        fill="var(--color-ott)"
                        fillOpacity={0.25}
                      />
                    </AreaChart>
                  </ChartContainer>
                ) : (
                  <p className="text-sm text-muted-foreground">No news trend data available.</p>
                )}
              </Section>

              <Section title="News by category" note={windowLabel}>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Category</TableHead>
                        <TableHead className="text-right">Articles</TableHead>
                        <TableHead className="text-right">OTT related</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {stats.news.byCategory.map((c) => (
                        <TableRow key={c.category}>
                          <TableCell className="font-medium">{fmtCategory(c.category)}</TableCell>
                          <TableCell className="text-right tabular-nums">{c.count}</TableCell>
                          <TableCell className="text-right tabular-nums">{c.ottCount}</TableCell>
                        </TableRow>
                      ))}
                      {stats.news.byCategory.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={3} className="text-muted-foreground">
                            No categories recorded.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </Section>
            </div>

            <Section
              title="Day-wise articles added"
              note={
                stats.news.dailyTrend.length > 0
                  ? `${stats.news.dailyTrend.length} days · avg ${Math.round(
                      stats.news.dailyTrend.reduce((sum, d) => sum + d.total, 0) /
                        stats.news.dailyTrend.length,
                    )}/day`
                  : windowLabel
              }
            >
              <div className="max-h-80 overflow-y-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-right">Articles added</TableHead>
                      <TableHead className="text-right">OTT related</TableHead>
                      <TableHead className="text-right">Other news</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stats.news.dailyTrend
                      .slice()
                      .reverse()
                      .map((d) => (
                        <TableRow key={d.day}>
                          <TableCell className="whitespace-nowrap font-medium">
                            {fmtDayFull(d.day)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums font-medium">
                            {d.total}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{d.ott}</TableCell>
                          <TableCell className="text-right tabular-nums text-muted-foreground">
                            {Math.max(0, d.total - d.ott)}
                          </TableCell>
                        </TableRow>
                      ))}
                    {stats.news.dailyTrend.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={4} className="text-muted-foreground">
                          No daily article counts available for this range.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </Section>

            <div className="grid gap-4 lg:grid-cols-3">
              <Section title="Top OTT languages">
                <div className="space-y-2">
                  {topLanguages.map((lang) => (
                    <div
                      key={lang.language}
                      className="flex items-center justify-between text-sm"
                    >
                      <span className="capitalize">{normalizeLanguage(lang.language) ?? lang.language}</span>
                      <span className="font-mono text-xs tabular-nums text-muted-foreground">
                        {lang.count}
                      </span>
                    </div>
                  ))}
                  {topLanguages.length === 0 && (
                    <p className="text-sm text-muted-foreground">No language data yet.</p>
                  )}
                </div>
              </Section>

              <Section title="Top theatrical genres">
                <div className="space-y-2">
                  {topGenres.map((g) => (
                    <div key={g.genre} className="flex items-center justify-between text-sm">
                      <span>{g.genre}</span>
                      <span className="font-mono text-xs tabular-nums text-muted-foreground">
                        {g.count}
                      </span>
                    </div>
                  ))}
                  {topGenres.length === 0 && (
                    <p className="text-sm text-muted-foreground">No genre data yet.</p>
                  )}
                </div>
              </Section>

              <Section title="Active news publishers" note={`${stats.news.byPublisher.length} sources`}>
                <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {stats.news.byPublisher.map((pub) => (
                    <div
                      key={pub.slug}
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <span className="truncate">{pub.name}</span>
                      <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                        {pub.total} · {pub.newest ? ago(pub.newest, now) : "—"}
                      </span>
                    </div>
                  ))}
                </div>
              </Section>
            </div>

            <Section title="Top-rated movies" note="IMDb & Rotten Tomatoes">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Title</TableHead>
                      <TableHead className="text-right">IMDb</TableHead>
                      <TableHead className="text-right">Votes</TableHead>
                      <TableHead className="text-right">Rotten Tomatoes</TableHead>
                      <TableHead className="text-right">Metacritic</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stats.ratings.topRatedMovies.map((m) => (
                      <TableRow key={m.tmdbId}>
                        <TableCell className="flex items-center gap-2 font-medium">
                          <Film className="size-3.5 text-muted-foreground" />
                          <span>{m.title}</span>
                        </TableCell>
                        <TableCell className="text-right tabular-nums font-medium">
                          {m.imdbRating.toFixed(1)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-muted-foreground">
                          {m.imdbVotes ? m.imdbVotes.toLocaleString() : "—"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {m.tomatometer != null ? `${m.tomatometer}%` : "—"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {m.metacritic ?? "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                    {stats.ratings.topRatedMovies.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} className="text-muted-foreground">
                          No rated movies available yet.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </Section>
          </>
        )}
      </div>
    </main>
  );
}
