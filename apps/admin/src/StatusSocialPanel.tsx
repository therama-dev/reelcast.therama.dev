import { api } from "./queries";
import { useQuery } from "@tanstack/react-query";
import { Check, Clock, ExternalLink, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import BrandIcon from "@/components/BrandIcon";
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
import { EmptyRow, Pill, Section, Tile } from "@/components/StatusPrimitives";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ago, type AnalyticsDays, type SocialAnalyticsResult } from "@/lib/status.types";

const WINDOWS: { id: AnalyticsDays; label: string }[] = [
  { id: "7", label: "7d" },
  { id: "30", label: "30d" },
  { id: "90", label: "90d" },
  { id: "all", label: "All time" },
];

const PLATFORMS = ["facebook", "instagram", "threads", "bluesky", "telegram", "slack", "discord", "mastodon"] as const;

const socialChartConfig = {
  facebook: { label: "Facebook", color: "#1877F2" },
  instagram: { label: "Instagram", color: "#E4405F" },
  threads: { label: "Threads", color: "#a855f7" },
  bluesky: { label: "Bluesky", color: "#0085FF" },
  telegram: { label: "Telegram", color: "#26A5E4" },
  slack: { label: "Slack", color: "#eab308" },
  discord: { label: "Discord", color: "#5865F2" },
  mastodon: { label: "Mastodon", color: "#8b78f6" },
} satisfies ChartConfig;

function formatShortDay(day: string): string {
  const [, month, date] = day.split("-");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const m = Number(month);
  return `${months[m - 1] ?? month} ${Number(date)}`;
}

const MATRIX_COLUMNS = [
  { key: "telegram", label: "Telegram" },
  { key: "slack", label: "Slack" },
  { key: "instagram", label: "Instagram" },
  { key: "facebook", label: "Facebook" },
  { key: "threads", label: "Threads" },
  { key: "bluesky", label: "Bluesky" },
] as const;

const MATRIX_FILTERS = [
  { id: "all", label: "All articles", empty: "No articles in this window." },
  { id: "media", label: "Trailers, teasers & posters", empty: "No media articles in this window." },
  {
    id: "featureplus",
    label: "FeaturePlus articles",
    empty: "No FeaturePlus articles in this window.",
  },
] as const;

const EXTRA_MATRIX_COLUMNS = [
  { key: "discord", label: "Discord" },
  { key: "reddit", label: "Reddit" },
  { key: "mastodon", label: "Mastodon" },
] as const;

function MatrixCell({
  entry,
  platformLabel,
}: {
  entry: { status: string; postUrl: string | null; lastError: string | null } | undefined;
  platformLabel: string;
}) {
  if (!entry) {
    return <span className="text-muted-foreground/40" title="No delivery recorded">—</span>;
  }
  if (entry.status === "sent") {
    if (entry.postUrl) {
      return (
        <a
          href={entry.postUrl}
          target="_blank"
          rel="noopener noreferrer"
          title={`View post on ${platformLabel}`}
          aria-label={`View post on ${platformLabel}`}
          className="inline-flex items-center justify-center rounded-md p-1 text-emerald-500 transition-colors hover:bg-emerald-500/15"
        >
          <Check className="size-4" />
        </a>
      );
    }
    return (
      <span title={`Sent to ${platformLabel}`} className="inline-flex items-center justify-center p-1 text-emerald-500">
        <Check className="size-4" />
      </span>
    );
  }
  if (entry.status === "failed") {
    return (
      <span
        title={entry.lastError || `Failed on ${platformLabel}`}
        className="inline-flex items-center justify-center p-1 text-destructive"
      >
        <X className="size-4" />
      </span>
    );
  }
  return (
    <span
      title={entry.lastError || `Pending on ${platformLabel}`}
      className="inline-flex items-center justify-center p-1 text-amber-500"
    >
      <Clock className="size-3.5" />
    </span>
  );
}

export function StatusSocialPanel({ now }: { now: number }) {
  const [days, setDays] = useState<AnalyticsDays>("30");
  const [selectedDay, setSelectedDay] = useState<string>("latest");
  const [matrixFilter, setMatrixFilter] = useState<(typeof MATRIX_FILTERS)[number]["id"]>("all");

  const { data, isPending, isFetching, error } = useQuery<SocialAnalyticsResult>({
    queryKey: ["status", "social", days],
    queryFn: () => api<SocialAnalyticsResult>("social?days=" + encodeURIComponent(days)),
    refetchInterval: 30_000,
  });

  const social = data?.social ?? null;
  const rows = social?.hourlyByDay ?? [];
  const matrixRows = (social?.articleMatrix ?? []).filter((row) => {
    switch (matrixFilter) {
      case "media":
        return Boolean(row.mediaKind);
      case "featureplus":
        return row.isFeaturePlus === true;
      default:
        return true;
    }
  });
  const matrixColumns =
    [
      ...MATRIX_COLUMNS,
      ...EXTRA_MATRIX_COLUMNS.filter(({ key }) =>
        (key !== "reddit" || matrixFilter === "featureplus") &&
        (social?.configuredDestinations.includes(key) || matrixRows.some((row) => row.deliveries[key])),
      ),
    ];

  const availableDays = useMemo(
    () => Array.from(new Set(rows.map((r) => r.day))).sort((a, b) => a.localeCompare(b)),
    [rows],
  );
  const latestDay = availableDays[availableDays.length - 1] ?? "";
  const activeDay =
    selectedDay === "latest"
      ? latestDay
      : selectedDay === "all" || availableDays.includes(selectedDay)
        ? selectedDay
        : latestDay;

  const chartData = useMemo(() => {
    const filtered = activeDay === "all" ? [...rows].reverse() : rows.filter((r) => r.day === activeDay);
    return filtered.map((r) => ({
      ...r,
      label:
        activeDay === "all"
          ? `${formatShortDay(r.day)} ${String(r.hour).padStart(2, "0")}:00`
          : `${String(r.hour).padStart(2, "0")}:00`,
    }));
  }, [rows, activeDay]);

  const activePlatforms = useMemo(() => {
    const configured = new Set(social?.configuredDestinations ?? []);
    const withData = new Set((social?.byDestination ?? []).map((d) => d.destination));
    return PLATFORMS.filter((p) => configured.has(p) || withData.has(p));
  }, [social]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {WINDOWS.map((w) => (
            <Button
              key={w.id}
              type="button"
              size="sm"
              variant={days === w.id ? "default" : "outline"}
              className="h-7 px-2.5 text-xs"
              onClick={() => setDays(w.id)}
            >
              {w.label}
            </Button>
          ))}
        </div>
        {isFetching && <span className="text-xs text-muted-foreground">Refreshing…</span>}
      </div>

      {(error || data?.error) && (
        <Alert variant="destructive">
          <AlertTitle>Social media analytics unavailable</AlertTitle>
          <AlertDescription>{data?.error ?? (error instanceof Error ? error.message : String(error))}</AlertDescription>
        </Alert>
      )}

      {isPending && !social ? (
        <p className="text-sm text-muted-foreground">Loading social media analytics…</p>
      ) : !social ? null : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {PLATFORMS.map((platform) => {
              const stat = social.byDestination.find((d) => d.destination === platform);
              const isConfigured = social.configuredDestinations.includes(platform);
              return (
                <Tile
                  key={platform}
                  label={
                    <span title={socialChartConfig[platform].label}>
                      <span className="sr-only">{socialChartConfig[platform].label}</span>
                      <BrandIcon brand={platform} size={16} />
                    </span>
                  }
                  value={stat?.sent ?? 0}
                  sub={
                    isConfigured
                      ? `Live · ${stat?.failed ?? 0} failed · ${stat?.pending ?? 0} pending`
                      : "Not configured"
                  }
                />
              );
            })}
          </div>

          <Section
            title="Hourly posts per day across platforms (IST)"
            sub={
              activeDay === "all"
                ? `All ${availableDays.length} days`
                : activeDay
                  ? `${formatShortDay(activeDay)} · 24h`
                  : undefined
            }
          >
            {rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">No sent social deliveries in this window yet.</p>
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
                    All {availableDays.length}d
                  </Button>
                  {[...availableDays].reverse().map((day) => {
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

                <ChartContainer config={socialChartConfig} className="h-[280px] w-full">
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
                    {(activePlatforms.length ? activePlatforms : PLATFORMS).map((platform) => (
                      <Bar
                        key={platform}
                        dataKey={platform}
                        stackId="posts"
                        fill={`var(--color-${platform})`}
                        radius={[2, 2, 0, 0]}
                      />
                    ))}
                  </BarChart>
                </ChartContainer>
              </div>
            )}
          </Section>

          <Section
            title="Article posting matrix"
            note="Recent queue activity and media articles"
          >
            <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Article posting matrix filter">
              {MATRIX_FILTERS.map(({ id, label }) => (
                <Button
                  key={id}
                  type="button"
                  size="sm"
                  variant={matrixFilter === id ? "secondary" : "outline"}
                  aria-pressed={matrixFilter === id}
                  onClick={() => setMatrixFilter(id)}
                >
                  {label}
                </Button>
              ))}
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Article</TableHead>
                  {matrixColumns.map((col) => (
                    <TableHead key={col.key} scope="col" title={col.label} className="text-center">
                      <span className="sr-only">{col.label}</span>
                      <BrandIcon brand={col.key} className="mx-auto" size={16} />
                    </TableHead>
                  ))}
                  <TableHead className="text-right">Queue</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {matrixRows.length === 0 ? (
                  <EmptyRow cols={matrixColumns.length + 2}>
                    {MATRIX_FILTERS.find(({ id }) => id === matrixFilter)?.empty}
                  </EmptyRow>
                ) : (
                  matrixRows.map((row) => (
                    <TableRow key={row.eventKey}>
                      <TableCell className="max-w-[260px]">
                        {row.articleUrl ? (
                          <a
                            href={row.articleUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex max-w-full items-center gap-1 truncate font-medium text-foreground hover:text-primary hover:underline"
                            title={row.title}
                          >
                            <span className="truncate">{row.title}</span>
                            <ExternalLink className="size-3 shrink-0 opacity-60" />
                          </a>
                        ) : (
                          <span className="block truncate font-medium" title={row.title}>
                            {row.title}
                          </span>
                        )}
                      </TableCell>
                      {matrixColumns.map((col) => (
                        <TableCell key={col.key} className="text-center">
                          <MatrixCell entry={row.deliveries[col.key]} platformLabel={col.label} />
                        </TableCell>
                      ))}
                      <TableCell className="text-right text-xs text-muted-foreground">
                        {row.queuedAt === null ? "Not queued" : ago(row.queuedAt ?? row.createdAt, now)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Section>

          <Section title="Recent social deliveries">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Platform</TableHead>
                  <TableHead>Event</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Attempts</TableHead>
                  <TableHead>Error</TableHead>
                  <TableHead className="text-right">Time</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {social.recentDeliveries.length === 0 ? (
                  <EmptyRow cols={6} text="No social deliveries recorded yet." />
                ) : (
                  social.recentDeliveries.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-medium capitalize">{row.destination}</TableCell>
                      <TableCell className="font-mono text-xs">{row.eventType}</TableCell>
                      <TableCell>
                        <Pill tone={row.status === "sent" ? "ok" : row.status === "failed" ? "bad" : "warn"}>
                          {row.status}
                        </Pill>
                        {row.status === "sent" && row.postUrl?.startsWith("https://") && (
                          <a
                            href={row.postUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open recent ${row.destination} post`}
                            className="ml-2 inline-flex text-muted-foreground hover:text-primary"
                          >
                            <ExternalLink className="size-3" aria-hidden="true" />
                          </a>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{row.attempts}</TableCell>
                      <TableCell className="max-w-[260px] truncate text-xs text-muted-foreground">
                        {row.lastError || "—"}
                      </TableCell>
                      <TableCell className="text-right text-xs text-muted-foreground">
                        {ago(row.sentAt ?? row.createdAt, now)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Section>
        </>
      )}
    </div>
  );
}
