import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AdminLink } from "./AdminLink";
import { historyTime } from "./operations-types";
import { api } from "./queries";

type Probe = { ok: boolean; latencyMs: number | null };
type Stage = { stage: string; calls: number; failCount: number; avgMs: number; p95Ms: number; maxMs: number };
type DiagnosticsData = {
  checkedAt: string;
  performance: {
    database: Probe; scraper: Probe & { configured: boolean }; stages: Stage[] | null;
    pool: { total: number; idle: number; waiting: number }; hours: number;
  };
  cache: {
    enabled: boolean; status: string; ttlSeconds: number; cachedKeys: number; scanComplete: boolean;
    keyspaceHits: number | null; keyspaceMisses: number | null; hitRate: number | null; usedMemoryHuman: string | null;
    ping: { status: string; latencyMs: number | null };
  };
};
const count = new Intl.NumberFormat("en-IN");
const shown = (value: number | null) => value === null ? "Unavailable" : count.format(value);
const duration = (value: number | null) => value === null ? "Unavailable" : count.format(value) + " ms";

function PerformancePanel({ data }: { data: DiagnosticsData["performance"] }) {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-xl font-semibold">Performance</h2>
      <dl className="grid gap-4 rounded-xl border bg-card p-4 text-sm sm:grid-cols-3 [&_dt]:text-muted-foreground">
        <div><dt>PostgreSQL probe</dt><dd>{data.database.ok ? "Reachable" : "Unavailable"} · {duration(data.database.latencyMs)}</dd></div>
        <div><dt>Scraper probe</dt><dd>{data.scraper.configured
          ? (data.scraper.ok ? "Reachable" : "Unavailable") + " · " + duration(data.scraper.latencyMs) : "Unconfigured"}</dd></div>
        <div><dt>Database pool</dt><dd>{data.pool.total} connections · {data.pool.idle} idle · {data.pool.waiting} waiting</dd></div>
      </dl>
      {data.stages?.length ? <div className="overflow-x-auto rounded-xl border bg-card">
        <table aria-label="Pipeline performance" className="w-full min-w-[34rem] text-left text-sm [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3">
          <thead className="border-b bg-muted/40 text-muted-foreground"><tr>
            {["Stage", "Calls", "Failures", "Average", "P95", "Maximum"].map((label) => <th key={label} scope="col">{label}</th>)}
          </tr></thead>
          <tbody className="divide-y">
            {data.stages.map((row) => <tr key={row.stage}>
              <td className="font-medium">{row.stage}</td><td>{shown(row.calls)}</td><td>{shown(row.failCount)}</td>
              <td>{duration(row.avgMs)}</td><td>{duration(row.p95Ms)}</td><td>{duration(row.maxMs)}</td>
            </tr>)}
          </tbody>
        </table>
      </div> : <p className="text-sm text-muted-foreground">{data.stages ? "No pipeline timings in this window." : "Pipeline timings are unavailable."}</p>}
    </section>
  );
}

function CachePanel({ data }: { data: DiagnosticsData["cache"] }) {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-xl font-semibold">Redis cache</h2>
      <dl className="grid grid-cols-2 gap-4 rounded-xl border bg-card p-4 text-sm sm:grid-cols-4 [&_dt]:text-muted-foreground">
        <div><dt>Redis probe</dt><dd>{data.ping.status === "ok" ? "Reachable · " + duration(data.ping.latencyMs) : data.enabled ? "Unavailable" : "Disabled"}</dd></div>
        <div><dt>API cache keys</dt><dd>{data.scanComplete ? shown(data.cachedKeys) : data.cachedKeys ? "At least " + shown(data.cachedKeys) : "Unavailable"}</dd></div>
        <div><dt>Default API TTL</dt><dd>{data.ttlSeconds} seconds</dd></div>
        <div><dt>Server memory in use</dt><dd>{data.usedMemoryHuman ?? "Unavailable"}</dd></div>
        <div><dt>Server-wide hits</dt><dd>{shown(data.keyspaceHits)}</dd></div>
        <div><dt>Server-wide misses</dt><dd>{shown(data.keyspaceMisses)}</dd></div>
        <div><dt>Server-wide hit rate</dt><dd>{data.hitRate === null || data.keyspaceHits === 0 && data.keyspaceMisses === 0 ? "Unavailable" : data.hitRate + "%"}</dd></div>
      </dl>
      <p className="text-sm text-muted-foreground">Redis hit and miss counters include every use of this Redis instance.</p>
      <AdminLink to="/v2/system/redis-insights" className="text-sm font-medium underline">Open Redis Insights</AdminLink>
    </section>
  );
}

export function Diagnostics() {
  const [hours, setHours] = useState("24");
  const query = useQuery({
    queryKey: ["admin", "diagnostics", hours],
    queryFn: ({ signal }) => api<{ data: DiagnosticsData }>("v2/system/diagnostics?" + new URLSearchParams({ hours }), { signal }),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const data = query.data?.data;
  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-7 sm:px-6">
      <header className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">Performance &amp; Cache</h1>
        {data && <p className="text-sm text-muted-foreground">Checked {historyTime(data.checkedAt)} IST</p>}
      </header>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">Performance window
          <select className="h-9 rounded-md border bg-background px-2" value={hours} onChange={(event) => setHours(event.target.value)}>
            <option value="1">Last hour</option><option value="6">Last 6 hours</option>
            <option value="24">Last 24 hours</option><option value="168">Last 7 days</option>
          </select>
        </label>
        <Button onClick={() => void query.refetch()} disabled={query.isFetching}>Run checks</Button>
      </div>
      {query.isPending && <p role="status">Collecting diagnostics…</p>}
      {query.isError && <p role="alert">{query.error.message}</p>}
      {data && <><PerformancePanel data={data.performance} /><CachePanel data={data.cache} /></>}
    </main>
  );
}
