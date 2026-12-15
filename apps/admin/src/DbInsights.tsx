import { useMutation, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  HardDrive,
  Layers,
  RefreshCw,
  ShieldAlert,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { historyTime } from "./operations-types";
import { api } from "./queries";

type WindowOption = "7" | "14" | "30" | "90" | "all";
type Granularity = "daily" | "weekly";
type SubTab = "overview" | "trends" | "tables" | "live";
type HealthStatus = "healthy" | "warning" | "critical";

interface DbInsightsData {
  generatedAt: string;
  windowDays: number | null;
  granularity: Granularity;
  health: {
    score: number;
    overallStatus: HealthStatus;
    checks: Array<{
      id: string;
      label: string;
      status: HealthStatus;
      value: string;
      target: string;
      detail: string;
      recommendation?: string;
    }>;
  };
  instance: {
    version: string;
    startedAt: string | null;
    uptimeSeconds: number;
    dbSizeBytes: number;
    totalTableBytes: number;
    totalIndexBytes: number;
    totalTables: number;
    maxConnections: number;
    connectionsUsed: number;
    connectionsByState: Record<string, number>;
    pool: { total: number; idle: number; waiting: number };
    settings: {
      sharedBuffers: string;
      workMem: string;
      effectiveCacheSize: string;
      maintenanceWorkMem: string;
      maxWalSize: string;
    };
    xidAgePct: number;
  };
  live: {
    cacheHitRatio: number;
    indexHitRatio: number;
    xactCommit: number;
    xactRollback: number;
    deadlocks: number;
    tempFiles: number;
    tempBytes: number;
    statsResetAt: string | null;
    checkpointsTimed: number;
    checkpointsReq: number;
    reqCheckpointPct: number;
    checkpointWriteTimeMs: number;
    checkpointSyncTimeMs: number;
    buffersCheckpoint: number;
    buffersClean: number;
    buffersBackend: number;
    activeQueries: Array<{
      pid: number;
      user: string | null;
      application: string | null;
      state: string;
      waitEventType: string | null;
      waitEvent: string | null;
      durationMs: number;
      blockingPids: number[];
      query: string;
    }>;
    ioStats: Array<{
      backendType: string;
      object: string;
      context: string;
      reads: number;
      writes: number;
      extends: number;
      hits: number;
      fsyncs: number;
    }>;
  };
  extensions: Array<{ name: string; version: string }>;
  vectorIndexes: Array<{
    table: string;
    column: string;
    indexName: string | null;
    indexMethod: string | null;
    indexBytes: number;
  }>;
  pgStatStatements: {
    enabled: boolean;
    extensionInstalled: boolean;
    error: string | null;
    topQueries: Array<{
      query: string;
      calls: number;
      totalExecMs: number;
      meanExecMs: number;
      rows: number;
      cacheHitPct: number;
      sharedBlksRead: number;
      tempBlksWritten: number;
    }>;
  };
  trends: Array<{
    bucket: string;
    dbSizeMb: number;
    xactCommit: number;
    xactRollback: number;
    rollbackPct: number;
    cacheHitRatio: number;
    blksRead: number;
    tupInserted: number;
    tupUpdated: number;
    tupDeleted: number;
    deadlocks: number;
    tempMb: number;
    checkpointsTimed: number;
    checkpointsReq: number;
    buffersCheckpoint: number;
    buffersClean: number;
    buffersBackend: number;
    peakConnections: number;
    peakActiveQueries: number;
  }>;
  tables: Array<{
    name: string;
    liveRows: number;
    deadRows: number;
    deadPct: number;
    tableBytes: number;
    indexBytes: number;
    totalBytes: number;
    seqScan: number;
    idxScan: number;
    idxScanPct: number;
    inserts: number;
    updates: number;
    deletes: number;
    lastSeqScan: string | null;
    lastIdxScan: string | null;
    lastAutovacuum: string | null;
    lastAutoanalyze: string | null;
    rowDelta7d: number;
    bytesDelta7d: number;
  }>;
  unusedIndexes: Array<{
    tableName: string;
    indexName: string;
    indexBytes: number;
    idxScan: number;
    definition: string;
  }>;
  missingIndexCandidates: Array<{
    name: string;
    liveRows: number;
    seqScan: number;
    idxScan: number;
    idxScanPct: number;
    totalBytes: number;
  }>;
}

const count = new Intl.NumberFormat("en-IN");
const shortDay = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });

const WINDOWS: Array<{ value: WindowOption; label: string }> = [
  { value: "7", label: "7d" },
  { value: "14", label: "14d" },
  { value: "30", label: "30d" },
  { value: "90", label: "90d" },
  { value: "all", label: "All" },
];

const sizeChartConfig = {
  dbSizeMb: { label: "DB Size (MB)", color: "var(--chart-1)" },
} satisfies ChartConfig;

const xactChartConfig = {
  xactCommit: { label: "Commits", color: "var(--chart-1)" },
  xactRollback: { label: "Rollbacks", color: "var(--chart-5)" },
} satisfies ChartConfig;

const churnChartConfig = {
  tupInserted: { label: "Inserts", color: "var(--chart-1)" },
  tupUpdated: { label: "Updates", color: "var(--chart-2)" },
  tupDeleted: { label: "Deletes", color: "var(--chart-4)" },
} satisfies ChartConfig;

const cacheChartConfig = {
  cacheHitRatio: { label: "Cache Hit %", color: "var(--chart-2)" },
} satisfies ChartConfig;

const checkpointChartConfig = {
  checkpointsTimed: { label: "Timed", color: "var(--chart-1)" },
  checkpointsReq: { label: "Requested", color: "var(--chart-5)" },
} satisfies ChartConfig;

const connChartConfig = {
  peakConnections: { label: "Peak Connections", color: "var(--chart-3)" },
  peakActiveQueries: { label: "Peak Active", color: "var(--chart-1)" },
} satisfies ChartConfig;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function formatBucket(isoDay: string): string {
  const parsed = new Date(`${isoDay.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? isoDay : shortDay.format(parsed);
}

function StatusBadge({ status }: { status: HealthStatus }) {
  if (status === "healthy") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
        <CheckCircle2 aria-hidden="true" className="size-3" /> Healthy
      </span>
    );
  }
  if (status === "warning") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-600 dark:text-amber-400">
        <AlertTriangle aria-hidden="true" className="size-3" /> Warning
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-destructive/15 px-2 py-0.5 text-xs font-medium text-destructive">
      <ShieldAlert aria-hidden="true" className="size-3" /> Critical
    </span>
  );
}

export function DbInsights() {
  const [days, setDays] = useState<WindowOption>("30");
  const [granularity, setGranularity] = useState<Granularity>("daily");
  const [subTab, setSubTab] = useState<SubTab>("overview");
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [tableSearch, setTableSearch] = useState("");

  const { data, isPending, isFetching, error, refetch } = useQuery({
    queryKey: ["admin", "db-insights", days, granularity],
    queryFn: () => api<DbInsightsData>(`v2/system/db-insights?days=${days}&granularity=${granularity}`),
    refetchInterval: autoRefresh ? 15_000 : false,
  });

  const snapshotMutation = useMutation({
    mutationFn: () => api<{ ok: boolean; day: string }>("v2/system/db-insights/snapshot", { method: "POST" }),
    onSuccess: () => {
      void refetch();
    },
  });

  const filteredTables = useMemo(() => {
    if (!data) return [];
    const q = tableSearch.trim().toLowerCase();
    return q ? data.tables.filter((t) => t.name.toLowerCase().includes(q)) : data.tables;
  }, [data, tableSearch]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-2xl font-bold tracking-tight">DB Insights</h1>
            {data && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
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
            PostgreSQL 16 live KPIs, automated health checks, table/index advisor, and daily/weekly trends.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border bg-card p-1" role="group" aria-label="Granularity">
            {(["daily", "weekly"] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGranularity(g)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold capitalize transition-colors ${
                  granularity === g ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-lg border bg-card p-1" role="group" aria-label="Time window">
            {WINDOWS.map((w) => (
              <button
                key={w.value}
                type="button"
                onClick={() => setDays(w.value)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  days === w.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>

          <Button
            variant={autoRefresh ? "default" : "outline"}
            size="sm"
            onClick={() => setAutoRefresh((v) => !v)}
          >
            <RefreshCw aria-hidden="true" className={`mr-1.5 size-3.5 ${autoRefresh ? "animate-spin" : ""}`} />
            {autoRefresh ? "Live 15s" : "Auto-refresh"}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => snapshotMutation.mutate()}
            disabled={snapshotMutation.isPending}
          >
            {snapshotMutation.isPending ? "Capturing..." : "Capture Snapshot"}
          </Button>

          <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
            {isFetching ? "Refreshing..." : "Refresh"}
          </Button>
        </div>
      </div>

      {isPending && !data ? (
        <p className="text-sm text-muted-foreground">Loading DB insights...</p>
      ) : error ? (
        <p className="text-sm text-destructive" role="alert">
          {error instanceof Error ? error.message : "Could not load DB insights"}
        </p>
      ) : data ? (
        <>
          <p className="text-xs text-muted-foreground">
            Checked {historyTime(data.generatedAt)} · {data.instance.version.split(" on ")[0]} · Uptime{" "}
            {formatUptime(data.instance.uptimeSeconds)} · {data.instance.totalTables} user tables
          </p>

          {/* Sub-navigation */}
          <div className="flex flex-wrap gap-1 border-b pb-2" role="tablist" aria-label="DB Insights sections">
            {(
              [
                { id: "overview", label: "Overview & Health Checks" },
                { id: "trends", label: "Trends (Daily / Weekly)" },
                { id: "tables", label: "Tables & Indexes" },
                { id: "live", label: "Live Activity & Queries" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={subTab === t.id}
                onClick={() => setSubTab(t.id)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  subTab === t.id
                    ? "bg-secondary text-secondary-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {subTab === "overview" && (
            <div className="space-y-6">
              {/* Top Live KPI Cards */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border bg-card p-4">
                  <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <HardDrive aria-hidden="true" className="size-3.5 text-[var(--chart-1)]" />
                    Database Size
                  </div>
                  <p className="mt-2 font-display text-2xl font-bold">{formatBytes(data.instance.dbSizeBytes)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Tables {formatBytes(data.instance.totalTableBytes)} · Indexes {formatBytes(data.instance.totalIndexBytes)}
                  </p>
                </div>

                <div className="rounded-xl border bg-card p-4">
                  <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <Zap aria-hidden="true" className="size-3.5 text-[var(--chart-2)]" />
                    Cache Hit Ratio
                  </div>
                  <p className="mt-2 font-display text-2xl font-bold">{data.live.cacheHitRatio}%</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Index hit: {data.live.indexHitRatio}% · Target &ge; 99%
                  </p>
                </div>

                <div className="rounded-xl border bg-card p-4">
                  <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <Activity aria-hidden="true" className="size-3.5 text-[var(--chart-3)]" />
                    Connections &amp; Pool
                  </div>
                  <p className="mt-2 font-display text-2xl font-bold">
                    {data.instance.connectionsUsed} / {data.instance.maxConnections}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Pool: {data.instance.pool.total} total · {data.instance.pool.idle} idle · {data.instance.pool.waiting} waiting
                  </p>
                </div>

                <div className="rounded-xl border bg-card p-4">
                  <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <Database aria-hidden="true" className="size-3.5 text-[var(--chart-4)]" />
                    Checkpoints &amp; XID Age
                  </div>
                  <p className="mt-2 font-display text-2xl font-bold">{data.live.reqCheckpointPct}% req</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    XID wraparound: {data.instance.xidAgePct}% · Deadlocks: {data.live.deadlocks}
                  </p>
                </div>
              </div>

              {/* 10 Automated Health Checks */}
              <section className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-semibold">Automated Health Checks</h2>
                    <p className="text-xs text-muted-foreground">
                      10 PgHero / PostgreSQL 16 diagnostic rules evaluated against live database statistics.
                    </p>
                  </div>
                  <StatusBadge status={data.health.overallStatus} />
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  {data.health.checks.map((c) => (
                    <div key={c.id} className="rounded-lg border bg-background/60 p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold">{c.label}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Current: <span className="font-medium text-foreground">{c.value}</span> · Target: {c.target}
                          </p>
                        </div>
                        <StatusBadge status={c.status} />
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground">{c.detail}</p>
                      {c.recommendation && (
                        <p className="mt-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                          Action: {c.recommendation}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              {/* Config & Extensions */}
              <div className="grid gap-4 lg:grid-cols-2">
                <section className="space-y-3 rounded-xl border bg-card p-4">
                  <h2 className="font-display text-base font-semibold">PostgreSQL Memory &amp; WAL Settings</h2>
                  <dl className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded border p-2">
                      <dt className="text-muted-foreground">shared_buffers</dt>
                      <dd className="mt-0.5 font-mono font-semibold">{data.instance.settings.sharedBuffers}</dd>
                    </div>
                    <div className="rounded border p-2">
                      <dt className="text-muted-foreground">effective_cache_size</dt>
                      <dd className="mt-0.5 font-mono font-semibold">{data.instance.settings.effectiveCacheSize}</dd>
                    </div>
                    <div className="rounded border p-2">
                      <dt className="text-muted-foreground">work_mem</dt>
                      <dd className="mt-0.5 font-mono font-semibold">{data.instance.settings.workMem}</dd>
                    </div>
                    <div className="rounded border p-2">
                      <dt className="text-muted-foreground">maintenance_work_mem</dt>
                      <dd className="mt-0.5 font-mono font-semibold">{data.instance.settings.maintenanceWorkMem}</dd>
                    </div>
                    <div className="rounded border p-2">
                      <dt className="text-muted-foreground">max_wal_size</dt>
                      <dd className="mt-0.5 font-mono font-semibold">{data.instance.settings.maxWalSize}</dd>
                    </div>
                    <div className="rounded border p-2">
                      <dt className="text-muted-foreground">Temp Files (Cumulative)</dt>
                      <dd className="mt-0.5 font-mono font-semibold">
                        {count.format(data.live.tempFiles)} ({formatBytes(data.live.tempBytes)})
                      </dd>
                    </div>
                  </dl>
                </section>

                <section className="space-y-3 rounded-xl border bg-card p-4">
                  <h2 className="font-display text-base font-semibold">Installed Extensions &amp; BGWriter</h2>
                  <div className="flex flex-wrap gap-2">
                    {data.extensions.map((ext) => (
                      <span
                        key={ext.name}
                        className="rounded-md border bg-muted/50 px-2.5 py-1 font-mono text-xs"
                      >
                        {ext.name} <span className="text-muted-foreground">v{ext.extversion}</span>
                      </span>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                    <div className="rounded border p-2">
                      <span className="text-muted-foreground">Buffers Checkpoint</span>
                      <p className="mt-0.5 font-mono font-semibold">{count.format(data.live.buffersCheckpoint)}</p>
                    </div>
                    <div className="rounded border p-2">
                      <span className="text-muted-foreground">Buffers Clean (BGW)</span>
                      <p className="mt-0.5 font-mono font-semibold">{count.format(data.live.buffersClean)}</p>
                    </div>
                    <div className="rounded border p-2">
                      <span className="text-muted-foreground">Buffers Backend</span>
                      <p className="mt-0.5 font-mono font-semibold">{count.format(data.live.buffersBackend)}</p>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          )}

          {subTab === "trends" && (
            <div className="space-y-6">
              {data.trends.length === 0 ? (
                <div className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">
                  No snapshots recorded yet. Click <strong>Capture Snapshot</strong> above to record today&apos;s baseline.
                </div>
              ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                  <section className="rounded-xl border bg-card p-4">
                    <h2 className="font-display text-base font-semibold">Database Size Growth (MB)</h2>
                    <p className="mb-3 text-xs text-muted-foreground">Total database footprint per {granularity === "weekly" ? "week" : "day"}.</p>
                    <ChartContainer config={sizeChartConfig} className="h-56 w-full">
                      <AreaChart data={data.trends}>
                        <CartesianGrid vertical={false} />
                        <XAxis dataKey="bucket" tickFormatter={formatBucket} fontSize={11} />
                        <YAxis fontSize={11} />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <Area
                          type="monotone"
                          dataKey="dbSizeMb"
                          stroke="var(--color-dbSizeMb)"
                          fill="var(--color-dbSizeMb)"
                          fillOpacity={0.2}
                        />
                      </AreaChart>
                    </ChartContainer>
                  </section>

                  <section className="rounded-xl border bg-card p-4">
                    <h2 className="font-display text-base font-semibold">Transactions &amp; Rollbacks</h2>
                    <p className="mb-3 text-xs text-muted-foreground">Committed vs. rolled-back transactions.</p>
                    <ChartContainer config={xactChartConfig} className="h-56 w-full">
                      <BarChart data={data.trends}>
                        <CartesianGrid vertical={false} />
                        <XAxis dataKey="bucket" tickFormatter={formatBucket} fontSize={11} />
                        <YAxis fontSize={11} />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <Bar dataKey="xactCommit" fill="var(--color-xactCommit)" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="xactRollback" fill="var(--color-xactRollback)" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ChartContainer>
                  </section>

                  <section className="rounded-xl border bg-card p-4">
                    <h2 className="font-display text-base font-semibold">Tuple Write Churn</h2>
                    <p className="mb-3 text-xs text-muted-foreground">Rows inserted, updated, and deleted.</p>
                    <ChartContainer config={churnChartConfig} className="h-56 w-full">
                      <BarChart data={data.trends}>
                        <CartesianGrid vertical={false} />
                        <XAxis dataKey="bucket" tickFormatter={formatBucket} fontSize={11} />
                        <YAxis fontSize={11} />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <Bar dataKey="tupInserted" stackId="a" fill="var(--color-tupInserted)" />
                        <Bar dataKey="tupUpdated" stackId="a" fill="var(--color-tupUpdated)" />
                        <Bar dataKey="tupDeleted" stackId="a" fill="var(--color-tupDeleted)" />
                      </BarChart>
                    </ChartContainer>
                  </section>

                  <section className="rounded-xl border bg-card p-4">
                    <h2 className="font-display text-base font-semibold">Cache Hit Ratio (%)</h2>
                    <p className="mb-3 text-xs text-muted-foreground">Target &ge; 99% for OLTP workloads.</p>
                    <ChartContainer config={cacheChartConfig} className="h-56 w-full">
                      <LineChart data={data.trends}>
                        <CartesianGrid vertical={false} />
                        <XAxis dataKey="bucket" tickFormatter={formatBucket} fontSize={11} />
                        <YAxis domain={[90, 100]} fontSize={11} />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <Line
                          type="monotone"
                          dataKey="cacheHitRatio"
                          stroke="var(--color-cacheHitRatio)"
                          strokeWidth={2}
                          dot={false}
                        />
                      </LineChart>
                    </ChartContainer>
                  </section>

                  <section className="rounded-xl border bg-card p-4">
                    <h2 className="font-display text-base font-semibold">Checkpoints (Timed vs. Requested)</h2>
                    <p className="mb-3 text-xs text-muted-foreground">Timed checkpoints should dominate.</p>
                    <ChartContainer config={checkpointChartConfig} className="h-56 w-full">
                      <BarChart data={data.trends}>
                        <CartesianGrid vertical={false} />
                        <XAxis dataKey="bucket" tickFormatter={formatBucket} fontSize={11} />
                        <YAxis fontSize={11} />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <Bar dataKey="checkpointsTimed" stackId="c" fill="var(--color-checkpointsTimed)" />
                        <Bar dataKey="checkpointsReq" stackId="c" fill="var(--color-checkpointsReq)" />
                      </BarChart>
                    </ChartContainer>
                  </section>

                  <section className="rounded-xl border bg-card p-4">
                    <h2 className="font-display text-base font-semibold">Peak Connections &amp; Active Queries</h2>
                    <p className="mb-3 text-xs text-muted-foreground">Highest observed concurrency per {granularity === "weekly" ? "week" : "day"}.</p>
                    <ChartContainer config={connChartConfig} className="h-56 w-full">
                      <LineChart data={data.trends}>
                        <CartesianGrid vertical={false} />
                        <XAxis dataKey="bucket" tickFormatter={formatBucket} fontSize={11} />
                        <YAxis fontSize={11} />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <Line type="monotone" dataKey="peakConnections" stroke="var(--color-peakConnections)" strokeWidth={2} />
                        <Line type="monotone" dataKey="peakActiveQueries" stroke="var(--color-peakActiveQueries)" strokeWidth={2} />
                      </LineChart>
                    </ChartContainer>
                  </section>
                </div>
              )}
            </div>
          )}

          {subTab === "tables" && (
            <div className="space-y-6">
              {/* All Tables Inventory */}
              <section className="space-y-3 rounded-xl border bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-semibold">Table Inventory &amp; Vacuum Health</h2>
                    <p className="text-xs text-muted-foreground">
                      Sorted by total relation size. Includes 7-day row/size growth from daily snapshots.
                    </p>
                  </div>
                  <input
                    type="search"
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    placeholder="Filter tables..."
                    className="h-8 rounded-md border bg-background px-3 text-xs"
                  />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b text-muted-foreground">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Table</th>
                        <th className="py-2 pr-3 font-medium text-right">Live Rows</th>
                        <th className="py-2 pr-3 font-medium text-right">7d Delta</th>
                        <th className="py-2 pr-3 font-medium text-right">Dead %</th>
                        <th className="py-2 pr-3 font-medium text-right">Table Size</th>
                        <th className="py-2 pr-3 font-medium text-right">Index Size</th>
                        <th className="py-2 pr-3 font-medium text-right">Idx Scan %</th>
                        <th className="py-2 font-medium">Last Autovacuum</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {filteredTables.map((t) => (
                        <tr key={t.name} className="hover:bg-muted/40">
                          <td className="py-2 pr-3 font-mono font-medium">{t.name}</td>
                          <td className="py-2 pr-3 text-right font-mono">{count.format(t.liveRows)}</td>
                          <td className="py-2 pr-3 text-right font-mono text-muted-foreground">
                            {t.rowDelta7d > 0 ? `+${count.format(t.rowDelta7d)}` : count.format(t.rowDelta7d)}
                          </td>
                          <td
                            className={`py-2 pr-3 text-right font-mono ${
                              t.deadPct >= 15 && t.liveRows > 10_000 ? "font-semibold text-amber-600 dark:text-amber-400" : ""
                            }`}
                          >
                            {t.deadPct}%
                          </td>
                          <td className="py-2 pr-3 text-right font-mono">{formatBytes(t.tableBytes)}</td>
                          <td className="py-2 pr-3 text-right font-mono">{formatBytes(t.indexBytes)}</td>
                          <td className="py-2 pr-3 text-right font-mono">{t.idxScanPct}%</td>
                          <td className="py-2 text-muted-foreground">
                            {t.lastAutovacuum ? historyTime(t.lastAutovacuum) : "Never"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Unused Indexes & Missing Index Candidates */}
              <div className="grid gap-4 lg:grid-cols-2">
                <section className="space-y-3 rounded-xl border bg-card p-4">
                  <h2 className="font-display text-base font-semibold">Unused Indexes (0 scans)</h2>
                  {data.unusedIndexes.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No unused non-constraint indexes detected.</p>
                  ) : (
                    <div className="max-h-80 overflow-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b text-muted-foreground">
                          <tr>
                            <th className="py-1.5 pr-2 font-medium">Table</th>
                            <th className="py-1.5 pr-2 font-medium">Index</th>
                            <th className="py-1.5 font-medium text-right">Size</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {data.unusedIndexes.map((u) => (
                            <tr key={u.indexName}>
                              <td className="py-1.5 pr-2 font-mono">{u.tableName}</td>
                              <td className="py-1.5 pr-2 font-mono text-muted-foreground">{u.indexName}</td>
                              <td className="py-1.5 text-right font-mono">{formatBytes(u.indexBytes)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <section className="space-y-3 rounded-xl border bg-card p-4">
                  <h2 className="font-display text-base font-semibold">Missing Index Candidates &amp; Vector Indexes</h2>
                  {data.missingIndexCandidates.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No large tables (&gt;10k rows) with high sequential scan ratios.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {data.missingIndexCandidates.map((m) => (
                        <div key={m.name} className="flex items-center justify-between rounded border p-2 text-xs">
                          <span className="font-mono font-medium">{m.name}</span>
                          <span className="text-muted-foreground">
                            {count.format(m.seqScan)} seq scans · {m.idxScanPct}% idx
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {data.vectorIndexes.length > 0 && (
                    <div className="pt-2">
                      <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                        <Layers aria-hidden="true" className="size-3.5" /> pgvector Columns &amp; Indexes
                      </h3>
                      <div className="space-y-1.5">
                        {data.vectorIndexes.map((v) => (
                          <div key={`${v.table}.${v.column}`} className="flex items-center justify-between rounded border p-2 text-xs">
                            <span className="font-mono">
                              {v.table}.{v.column}
                            </span>
                            <span className="font-mono text-muted-foreground">
                              {v.indexMethod ?? "no index"} · {formatBytes(v.indexBytes)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {subTab === "live" && (
            <div className="space-y-6">
              {/* Active Queries & Locks */}
              <section className="space-y-3 rounded-xl border bg-card p-4">
                <h2 className="font-display text-lg font-semibold">Active Queries &amp; Lock Contention</h2>
                {data.live.activeQueries.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No active or waiting queries right now.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b text-muted-foreground">
                        <tr>
                          <th className="py-2 pr-2 font-medium">PID</th>
                          <th className="py-2 pr-2 font-medium">State</th>
                          <th className="py-2 pr-2 font-medium text-right">Duration</th>
                          <th className="py-2 pr-2 font-medium">Wait / Blocker</th>
                          <th className="py-2 font-medium">Query</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {data.live.activeQueries.map((q) => (
                          <tr key={q.pid}>
                            <td className="py-2 pr-2 font-mono">{q.pid}</td>
                            <td className="py-2 pr-2 font-mono">{q.state}</td>
                            <td className="py-2 pr-2 text-right font-mono">{count.format(q.durationMs)} ms</td>
                            <td className="py-2 pr-2 font-mono text-muted-foreground">
                              {q.blockingPids.length > 0
                                ? `Blocked by ${q.blockingPids.join(",")}`
                                : q.waitEvent
                                  ? `${q.waitEventType}:${q.waitEvent}`
                                  : "—"}
                            </td>
                            <td className="max-w-md truncate py-2 font-mono text-muted-foreground">{q.query}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* pg_stat_statements */}
              <section className="space-y-3 rounded-xl border bg-card p-4">
                <h2 className="font-display text-lg font-semibold">Top Queries (pg_stat_statements)</h2>
                {!data.pgStatStatements.enabled ? (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs">
                    <p className="font-semibold text-amber-700 dark:text-amber-300">
                      pg_stat_statements is not preloaded yet
                    </p>
                    <p className="mt-1 text-muted-foreground">
                      To enable slow-query tracking, add{" "}
                      <code className="rounded bg-muted px-1 py-0.5">
                        command: postgres -c shared_preload_libraries=pg_stat_statements
                      </code>{" "}
                      to the <code className="rounded bg-muted px-1 py-0.5">db</code> service in{" "}
                      <code className="rounded bg-muted px-1 py-0.5">docker-compose.yml</code> and run{" "}
                      <code className="rounded bg-muted px-1 py-0.5">CREATE EXTENSION IF NOT EXISTS pg_stat_statements;</code>.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b text-muted-foreground">
                        <tr>
                          <th className="py-2 pr-2 font-medium text-right">Calls</th>
                          <th className="py-2 pr-2 font-medium text-right">Total ms</th>
                          <th className="py-2 pr-2 font-medium text-right">Mean ms</th>
                          <th className="py-2 pr-2 font-medium text-right">Cache %</th>
                          <th className="py-2 pr-2 font-medium text-right">Temp Blks</th>
                          <th className="py-2 font-medium">SQL</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {data.pgStatStatements.topQueries.map((q, idx) => (
                          <tr key={idx}>
                            <td className="py-2 pr-2 text-right font-mono">{count.format(q.calls)}</td>
                            <td className="py-2 pr-2 text-right font-mono">{count.format(q.totalExecMs)}</td>
                            <td className="py-2 pr-2 text-right font-mono">{q.meanExecMs}</td>
                            <td className="py-2 pr-2 text-right font-mono">{q.cacheHitPct}%</td>
                            <td className="py-2 pr-2 text-right font-mono">{count.format(q.tempBlksWritten)}</td>
                            <td className="max-w-lg truncate py-2 font-mono text-muted-foreground">{q.query}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* PG16 pg_stat_io */}
              {data.live.ioStats.length > 0 && (
                <section className="space-y-3 rounded-xl border bg-card p-4">
                  <h2 className="font-display text-lg font-semibold">PostgreSQL 16 I/O Breakdown (pg_stat_io)</h2>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b text-muted-foreground">
                        <tr>
                          <th className="py-2 pr-2 font-medium">Backend Type</th>
                          <th className="py-2 pr-2 font-medium">Object</th>
                          <th className="py-2 pr-2 font-medium">Context</th>
                          <th className="py-2 pr-2 font-medium text-right">Hits</th>
                          <th className="py-2 pr-2 font-medium text-right">Reads</th>
                          <th className="py-2 pr-2 font-medium text-right">Writes</th>
                          <th className="py-2 font-medium text-right">Fsyncs</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {data.live.ioStats.map((io, idx) => (
                          <tr key={idx}>
                            <td className="py-2 pr-2 font-mono">{io.backendType}</td>
                            <td className="py-2 pr-2 font-mono">{io.object}</td>
                            <td className="py-2 pr-2 font-mono">{io.context}</td>
                            <td className="py-2 pr-2 text-right font-mono">{count.format(io.hits)}</td>
                            <td className="py-2 pr-2 text-right font-mono">{count.format(io.reads)}</td>
                            <td className="py-2 pr-2 text-right font-mono">{count.format(io.writes)}</td>
                            <td className="py-2 text-right font-mono">{count.format(io.fsyncs)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
