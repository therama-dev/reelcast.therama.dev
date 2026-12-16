import { useMemo, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

export type AudienceKey =
  | "people"
  | "admin"
  | "site_crawlers"
  | "site_unclassified"
  | "previews"
  | "integrations"
  | "health"
  | "other"
  | "suspicious";

export interface AudienceLegendItem {
  key: AudienceKey;
  label: string;
  description: string;
}

export interface AudienceBreakdownItem {
  key: AudienceKey;
  label: string;
  requests: number;
  errors: number;
  routes: number;
}

export interface TrafficDay {
  day: string;
  apiCalls: number;
  audience: Partial<Record<AudienceKey, number>>;
  people: number;
  heavyVisitors: number;
  pageViews: number;
  callsPerPerson: number | null;
  crawlerShare: number | null;
  peopleAndAdminShare: number;
}

const AUDIENCE_COLORS: Record<AudienceKey, string> = {
  people: "var(--chart-1)",
  admin: "var(--chart-3)",
  site_crawlers: "var(--chart-5)",
  site_unclassified: "#94a3b8",
  previews: "var(--chart-4)",
  integrations: "var(--chart-2)",
  health: "#64748b",
  other: "#a78bfa",
  suspicious: "var(--destructive)",
};

const MAIN: AudienceKey[] = ["people", "admin"];
const count = new Intl.NumberFormat("en-IN");
const shortDay = new Intl.DateTimeFormat("en-IN", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});

function change(now: number, before: number | undefined): string | null {
  if (before === undefined || before === 0) return null;
  const pct = Math.round(((now - before) / before) * 100);
  return `${pct >= 0 ? "+" : ""}${pct}% vs day before`;
}

const peopleChartConfig = {
  apiCalls: { label: "All API calls", color: "var(--chart-5)" },
  peopleCalls: { label: "People → API calls", color: "var(--chart-1)" },
  people: { label: "Unique people", color: "var(--chart-2)" },
} satisfies ChartConfig;

/** API calls next to the unique people who used the site, per India day. */
export function PeopleVsApi({ trend }: { trend: TrafficDay[] }) {
  const rows = useMemo(
    () =>
      trend.map((d) => ({
        ...d,
        peopleCalls: d.audience.people ?? 0,
        adminCalls: d.audience.admin ?? 0,
      })),
    [trend],
  );
  if (!rows.length) return null;
  // The last row is today so far; the one before it is the last full day.
  const full = rows.length > 1 ? rows[rows.length - 2]! : rows[rows.length - 1]!;
  const before = rows.length > 2 ? rows[rows.length - 3] : undefined;
  const today = rows[rows.length - 1]!;
  const tiles = [
    {
      label: "Unique people",
      value: count.format(full.people),
      note: change(full.people, before?.people),
    },
    {
      label: "Page views by people",
      value: count.format(full.pageViews),
      note: change(full.pageViews, before?.pageViews),
    },
    {
      label: "People → API calls",
      value: count.format(full.peopleCalls),
      note: change(full.peopleCalls, before?.peopleCalls),
    },
    {
      label: "Admin → API calls",
      value: count.format(full.adminCalls),
      note: change(full.adminCalls, before?.adminCalls),
    },
    {
      label: "All API calls",
      value: count.format(full.apiCalls),
      note: change(full.apiCalls, before?.apiCalls),
    },
    {
      label: "API calls per person",
      value: full.callsPerPerson === null ? "n/a" : String(full.callsPerPerson),
      note: "People → API calls ÷ unique people",
    },
    {
      label: "Website calls for crawlers",
      value: full.crawlerShare === null ? "n/a" : `${full.crawlerShare}%`,
      note:
        full.crawlerShare === null
          ? "Starts once the website reports person or crawler"
          : "of classified website calls",
    },
  ];

  return (
    <section
      className="space-y-4 rounded-xl border bg-card p-4 sm:p-5"
      aria-labelledby="people-vs-api"
    >
      <div>
        <h2 id="people-vs-api" className="font-display text-lg font-semibold">
          API calls vs people (IST)
        </h2>
        <p className="text-xs text-muted-foreground">
          Figures for {full.day}, the last full day. Today so far: {count.format(today.people)}{" "}
          people, {count.format(today.apiCalls)} API calls.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-lg border bg-background p-3">
            <p className="text-xs text-muted-foreground">{t.label}</p>
            <p className="mt-1 font-display text-xl font-semibold tabular-nums">{t.value}</p>
            {t.note ? <p className="mt-0.5 text-[11px] text-muted-foreground">{t.note}</p> : null}
          </div>
        ))}
      </div>
      <ChartContainer
        config={peopleChartConfig}
        className="aspect-auto h-64 w-full"
        aria-label="API calls vs unique people"
      >
        <AreaChart data={rows} margin={{ left: 0, right: 8 }}>
          <defs>
            {(["apiCalls", "peopleCalls", "people"] as const).map((k) => (
              <linearGradient key={k} id={`fill-${k}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={`var(--color-${k})`} stopOpacity={0.35} />
                <stop offset="95%" stopColor={`var(--color-${k})`} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="day"
            tickFormatter={(d: string) => shortDay.format(new Date(d))}
            minTickGap={24}
          />
          <YAxis yAxisId="calls" allowDecimals={false} width={56} />
          <YAxis yAxisId="people" orientation="right" allowDecimals={false} width={40} />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Area
            yAxisId="calls"
            type="monotone"
            dataKey="apiCalls"
            stroke="var(--color-apiCalls)"
            fill="url(#fill-apiCalls)"
            isAnimationActive={false}
          />
          <Area
            yAxisId="calls"
            type="monotone"
            dataKey="peopleCalls"
            stroke="var(--color-peopleCalls)"
            fill="url(#fill-peopleCalls)"
            isAnimationActive={false}
          />
          <Area
            yAxisId="people"
            type="monotone"
            dataKey="people"
            stroke="var(--color-people)"
            fill="url(#fill-people)"
            isAnimationActive={false}
          />
        </AreaChart>
      </ChartContainer>
      <ul className="grid gap-1 text-xs text-muted-foreground sm:grid-cols-3">
        <li>
          <Dot color="var(--chart-5)" /> <b className="text-foreground">All API calls</b> (left
          axis): every request the backend answered.
        </li>
        <li>
          <Dot color="var(--chart-1)" /> <b className="text-foreground">People → API calls</b> (left
          axis): calls made while real people used the site.
        </li>
        <li>
          <Dot color="var(--chart-2)" /> <b className="text-foreground">Unique people</b> (right
          axis): browsers seen by the visit beacon; fingerprints opening over 100 pages a day count
          as bots ({count.format(full.heavyVisitors)} on {full.day}).
        </li>
      </ul>
    </section>
  );
}

function Dot({ color }: { color: string }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block size-2.5 rounded-sm align-middle"
      style={{ background: color }}
    />
  );
}

/** Daily calls stacked by who they were for, with each legend item explained underneath. */
export function AudienceTrend({
  days,
  legend,
  breakdown,
}: {
  days: Array<{ day: string; audience?: Partial<Record<AudienceKey, number>> }>;
  legend: AudienceLegendItem[];
  breakdown: AudienceBreakdownItem[];
}) {
  const [view, setView] = useState<"main" | "all">("main");
  const shown = view === "main" ? legend.filter((l) => MAIN.includes(l.key)) : legend;
  const rows = useMemo(
    () =>
      days.map((d) => ({
        day: d.day,
        ...Object.fromEntries(legend.map((l) => [l.key, d.audience?.[l.key] ?? 0])),
      })),
    [days, legend],
  );
  const config = useMemo(
    () =>
      Object.fromEntries(
        legend.map((l) => [l.key, { label: l.label, color: AUDIENCE_COLORS[l.key] }]),
      ) as ChartConfig,
    [legend],
  );
  const total = breakdown.reduce((s, b) => s + b.requests, 0);
  if (!legend.length) return null;

  return (
    <section
      className="space-y-4 rounded-xl border bg-card p-4 sm:p-5"
      aria-labelledby="api-audience"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="api-audience" className="font-display text-lg font-semibold">
            Daily API calls by who they were for (IST)
          </h2>
          <p className="text-xs text-muted-foreground">
            People → API and Admin → API are the main views. Everything else is machines; see the
            legend below.
          </p>
        </div>
        <div className="flex gap-1 rounded-md border p-0.5" role="group" aria-label="Chart view">
          {(
            [
              ["main", "People & admin"],
              ["all", "Everything"],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`rounded px-2.5 py-1 text-xs font-medium ${
                view === v
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <ChartContainer
        config={config}
        className="aspect-auto h-64 w-full"
        aria-label="Daily API calls by audience"
      >
        <BarChart data={rows} margin={{ left: 0, right: 12 }}>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="day"
            tickFormatter={(d: string) => shortDay.format(new Date(d))}
            minTickGap={24}
          />
          <YAxis allowDecimals={false} width={56} />
          <ChartTooltip content={<ChartTooltipContent />} />
          {shown.map((l) => (
            <Bar
              key={l.key}
              dataKey={l.key}
              stackId="audience"
              fill={`var(--color-${l.key})`}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ChartContainer>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b text-xs text-muted-foreground">
              <th className="py-1.5 pr-3">Legend</th>
              <th className="pr-3">What it means</th>
              <th className="pr-3 text-right">Calls in window</th>
              <th className="text-right">Share</th>
            </tr>
          </thead>
          <tbody>
            {legend.map((l) => {
              const b = breakdown.find((x) => x.key === l.key);
              const req = b?.requests ?? 0;
              return (
                <tr
                  key={l.key}
                  className={`border-b align-top ${MAIN.includes(l.key) ? "font-medium" : ""}`}
                >
                  <td className="whitespace-nowrap py-2 pr-3">
                    <Dot color={AUDIENCE_COLORS[l.key]} /> {l.label}
                  </td>
                  <td className="pr-3 text-xs font-normal text-muted-foreground">
                    {l.description}
                  </td>
                  <td className="pr-3 text-right tabular-nums">{count.format(req)}</td>
                  <td className="text-right tabular-nums">
                    {total ? `${Math.round((req / total) * 1000) / 10}%` : "0%"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
