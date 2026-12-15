import { useMutation, useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { historyTime } from "./operations-types";
import { api } from "./queries";
import { Namespaces } from "./redis-insights/Namespaces";
import { Overview } from "./redis-insights/Overview";
import { Server } from "./redis-insights/Server";
import { formatDuration } from "./redis-insights/shared";
import { Trends } from "./redis-insights/Trends";
import type { Granularity, RedisInsightsData, WindowOption } from "./redis-insights/types";

const WINDOWS: Array<[WindowOption, string]> = [
  ["7", "7d"],
  ["14", "14d"],
  ["30", "30d"],
  ["90", "90d"],
  ["all", "All"],
];
const TABS = [
  ["overview", "Overview & Health Checks"],
  ["trends", "Trends (Daily / Weekly)"],
  ["namespaces", "Cache Namespaces"],
  ["server", "Live & Server"],
] as const;
type Tab = (typeof TABS)[number][0];

const toggle = (active: boolean) =>
  `rounded-md px-2.5 py-1 text-xs font-semibold capitalize transition-colors ${
    active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
  }`;

export function RedisInsights() {
  const [days, setDays] = useState<WindowOption>("30");
  const [granularity, setGranularity] = useState<Granularity>("daily");
  const [tab, setTab] = useState<Tab>("overview");
  const [autoRefresh, setAutoRefresh] = useState(false);

  const { data, isPending, isFetching, error, refetch } = useQuery({
    queryKey: ["admin", "redis-insights", days, granularity],
    queryFn: ({ signal }) =>
      api<RedisInsightsData>(`v2/system/redis-insights?days=${days}&granularity=${granularity}`, {
        signal,
      }),
    refetchInterval: autoRefresh ? 15_000 : false,
  });

  const snapshot = useMutation({
    mutationFn: () =>
      api<{ ok: boolean; day: string }>("v2/system/redis-insights/snapshot", { method: "POST" }),
    onSuccess: () => void refetch(),
  });

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-2xl font-bold tracking-tight">Redis Insights</h1>
            {data?.health && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  data.health.overallStatus === "healthy"
                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    : data.health.overallStatus === "warning"
                      ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                      : "bg-destructive/15 text-destructive"
                }`}
              >
                Health Score: {data.health.score}/100
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Cache health, live KPIs, namespace usage and daily/weekly trends.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-lg border bg-card p-1"
            role="group"
            aria-label="Granularity"
          >
            {(["daily", "weekly"] as const).map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={granularity === g}
                onClick={() => setGranularity(g)}
                className={toggle(granularity === g)}
              >
                {g}
              </button>
            ))}
          </div>
          <div
            className="inline-flex rounded-lg border bg-card p-1"
            role="group"
            aria-label="Time window"
          >
            {WINDOWS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={days === value}
                onClick={() => setDays(value)}
                className={toggle(days === value)}
              >
                {label}
              </button>
            ))}
          </div>
          <Button
            variant={autoRefresh ? "default" : "outline"}
            size="sm"
            onClick={() => setAutoRefresh((v) => !v)}
          >
            <RefreshCw
              aria-hidden="true"
              className={`mr-1.5 size-3.5 ${autoRefresh ? "animate-spin" : ""}`}
            />
            {autoRefresh ? "Live 15s" : "Auto-refresh"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => snapshot.mutate()}
            disabled={snapshot.isPending}
          >
            {snapshot.isPending ? "Capturing..." : "Capture Snapshot"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
            {isFetching ? "Refreshing..." : "Refresh"}
          </Button>
        </div>
      </div>

      {snapshot.isError && (
        <p className="text-sm text-destructive" role="alert">
          {snapshot.error.message}
        </p>
      )}
      {isPending && (
        <p className="text-sm text-muted-foreground" role="status">
          Loading Redis insights...
        </p>
      )}
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error.message}
        </p>
      )}

      {data && (
        <>
          <p className="text-xs text-muted-foreground">
            Checked {historyTime(data.generatedAt)}
            {data.instance &&
              ` · Redis ${data.instance.version} · Uptime ${formatDuration(data.instance.uptimeSeconds)}`}
          </p>
          {!data.available && (
            <p
              className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm"
              role="alert"
            >
              {data.enabled ? "Redis is unreachable." : "Redis is not configured."} Stored history
              is still shown.
            </p>
          )}

          <div
            className="flex flex-wrap gap-1 border-b pb-2"
            role="tablist"
            aria-label="Redis Insights sections"
          >
            {TABS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  tab === id
                    ? "bg-secondary text-secondary-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === "overview" && data.available && <Overview data={data} />}
          {tab === "trends" && <Trends trends={data.trends} granularity={data.granularity} />}
          {tab === "namespaces" && <Namespaces data={data} />}
          {tab === "server" && data.available && <Server data={data} />}
          {(tab === "overview" || tab === "server") && !data.available && (
            <p className="text-sm text-muted-foreground">Live data is unavailable.</p>
          )}
        </>
      )}
    </main>
  );
}
