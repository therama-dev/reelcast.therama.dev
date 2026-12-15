import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Section } from "./shared";
import type { Granularity, TrendPoint } from "./types";

const shortDay = new Intl.DateTimeFormat("en-IN", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});

type Series = keyof Omit<TrendPoint, "bucket">;

const CHARTS: Array<{ title: string; note: string; series: Array<[Series, string]> }> = [
  {
    title: "API Cache Hit Ratio (%)",
    note: "Measured by the app.",
    series: [["apiHitRatio", "Hit ratio"]],
  },
  {
    title: "Hits and Misses",
    note: "All namespaces.",
    series: [
      ["hits", "Hits"],
      ["misses", "Misses"],
    ],
  },
  {
    title: "Command Latency (ms)",
    note: "Bucket upper bounds.",
    series: [
      ["p50Ms", "p50"],
      ["p99Ms", "p99"],
    ],
  },
  {
    title: "Peak Memory (MB)",
    note: "Highest value seen by a snapshot.",
    series: [["peakMemoryMb", "Memory"]],
  },
  {
    title: "Evictions and Expirations",
    note: "Keys removed by Redis.",
    series: [
      ["evictedKeys", "Evicted"],
      ["expiredKeys", "Expired"],
    ],
  },
  {
    title: "Errors and Fallbacks",
    note: "Failed or skipped cache operations.",
    series: [["errors", "Errors"]],
  },
  {
    title: "Commands Processed",
    note: "Server total.",
    series: [["commandsProcessed", "Commands"]],
  },
  {
    title: "Network (MB)",
    note: "Bytes in and out of Redis.",
    series: [
      ["netInputMb", "In"],
      ["netOutputMb", "Out"],
    ],
  },
];

export function Trends({
  trends,
  granularity,
}: {
  trends: TrendPoint[];
  granularity: Granularity;
}) {
  if (!trends.length) {
    return (
      <p className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">
        No history yet. Click <strong>Capture Snapshot</strong> to record today&apos;s baseline.
      </p>
    );
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {CHARTS.map((chart) => (
        <Section
          key={chart.title}
          title={chart.title}
          note={`${chart.note} Per ${granularity === "weekly" ? "week" : "day"}.`}
        >
          <ChartContainer
            className="h-56 w-full"
            config={Object.fromEntries(
              chart.series.map(([key, label], i) => [
                key,
                { label, color: `var(--chart-${i + 1})` },
              ]),
            )}
          >
            <LineChart data={trends}>
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="bucket"
                tickFormatter={(day: string) => shortDay.format(new Date(`${day}T00:00:00Z`))}
                fontSize={11}
              />
              <YAxis fontSize={11} />
              <ChartTooltip content={<ChartTooltipContent />} />
              {chart.series.length > 1 && <ChartLegend content={<ChartLegendContent />} />}
              {chart.series.map(([key]) => (
                <Line
                  key={key}
                  dataKey={key}
                  type="monotone"
                  stroke={`var(--color-${key})`}
                  strokeWidth={2}
                  dot={trends.length < 15}
                />
              ))}
            </LineChart>
          </ChartContainer>
        </Section>
      ))}
    </div>
  );
}
