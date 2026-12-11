import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminLink } from "./AdminLink";
import {
  aiSearchParams, issuePath, pipelineLabels, providerLabels, reliabilityEndpoint, reliabilityPath,
  type AiMetric, type ReliabilityReport, type ReliabilitySearch,
} from "./ai-reliability-types";
import { api } from "./queries";
import { ReportTrend } from "./ReportTrend";
import { aiReliabilityRoute, type createAdminRouter } from "./router";

type AdminRouter = ReturnType<typeof createAdminRouter>;
const number = new Intl.NumberFormat("en-IN");
const labels = { requests: "Requests", retries: "Retries", errors: "Request errors", failures: "Failed tasks" } as const;
type Metric = keyof typeof labels;
const metricKeys = ["requests", "retries", "errors", "failures"] as const;

function metricValue(row: AiMetric, key: Metric) {
  if (key === "retries" && row.requests && !row.trackedRequests) return "—";
  return number.format(row[key]);
}

function DateRange({ from, to, today, onApply }: {
  from: string; to: string; today: string; onApply: (from: string, to: string) => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const first = data.get("from");
    const last = data.get("to");
    if (typeof first === "string" && typeof last === "string") onApply(first, last);
  }
  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
      <label className="grid gap-1 text-sm">Start date <Input type="date" name="from" defaultValue={from} max={today} required /></label>
      <label className="grid gap-1 text-sm">End date <Input type="date" name="to" defaultValue={to} max={today} required /></label>
      <Button type="submit" size="sm">Apply dates</Button>
    </form>
  );
}

function ActivityTrend({ daily }: { daily: ReliabilityReport["daily"] }) {
  const [metric, setMetric] = useState<Metric>("requests");

  return (
    <ReportTrend label={labels[metric]} compare={false}
      points={daily.map((row) => ({
        day: row.day, current: metric === "retries" && row.requests > 0 && row.trackedRequests === 0 ? null : row[metric],
        previous: null, previousDay: null,
      }))}>
      <select value={metric} onChange={(event) => setMetric(event.target.value as Metric)} className="rounded-md border bg-background px-2 py-1.5">
        {metricKeys.map((key) => <option key={key} value={key}>{labels[key]}</option>)}
      </select>
    </ReportTrend>
  );
}

function Quotas({ quotas, today }: Pick<ReliabilityReport, "quotas" | "today">) {
  return (
    <section className="space-y-2">
      <h2 className="font-display text-xl font-semibold">Daily quota usage</h2>
      {quotas.length ? <>
        <p className="text-sm text-muted-foreground">Claude app-enforced budgets for {today} UTC. Provider-side quota balances are unavailable.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {quotas.map((quota) => <div key={quota.pipeline} className="space-y-1 rounded-xl border bg-card p-4">
            <h3 className="font-medium">{pipelineLabels[quota.pipeline]}</h3>
            <p>{number.format(quota.used)} / {number.format(quota.limit)} {quota.unit}</p>
            <p className="text-sm text-muted-foreground">
              {!quota.configured ? "Claude is unconfigured" : !quota.limit ? "Budget disabled" :
                Math.max(quota.limit - quota.used, 0) + " remaining · Resets " + quota.resetAt.slice(0, 10) + " 00:00 UTC"}
            </p>
          </div>)}
        </div>
      </> : <p className="text-sm text-muted-foreground">No app-enforced quota for this selection. Provider-side quota balances are unavailable.</p>}
    </section>
  );
}

function ActivityReport({ report, search }: { report: ReliabilityReport; search: ReliabilitySearch }) {
  const range = { ...search, from: report.from, to: report.to };
  const totals = report.totals;
  return <>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {metricKeys.map((key) => <div key={key} className="rounded-xl border bg-card p-4">
        <p className="text-sm text-muted-foreground">{labels[key]}</p>
        {key === "errors" || key === "failures" ? (
          <AdminLink to={issuePath} search={{ ...range, phase: key === "errors" ? "request_error" : "task_failure" }}
            aria-label={"Inspect " + labels[key].toLowerCase()} className="font-display text-2xl font-semibold text-primary hover:underline">
            {metricValue(totals, key)}
          </AdminLink>
        ) : <p className="font-display text-2xl font-semibold">{metricValue(totals, key)}</p>}
      </div>)}
    </div>
    <p className="text-sm text-muted-foreground">
      Retries count repeat requests within provider attempts. {number.format(totals.trackedRequests)} of {number.format(totals.requests)} requests have retry tracking.
    </p>
    <ActivityTrend daily={report.daily} />
    <Quotas quotas={report.quotas} today={report.today} />
    <section className="space-y-2">
      <h2 className="font-display text-xl font-semibold">Activity by provider and pipeline</h2>
      <p className="text-sm text-muted-foreground">Open a provider’s issues to inspect request errors and task failures. A request error can also lead to a failed task.</p>
      {report.groups.length ? <div className="overflow-x-auto rounded-xl border bg-card">
        <table aria-label="AI activity" className="w-full min-w-[40rem] text-left text-sm [&_td]:px-3 [&_td]:py-3 [&_th]:px-3 [&_th]:py-3">
          <thead className="border-b bg-muted/40 text-muted-foreground"><tr>
            {["Provider", "Pipeline", ...metricKeys.map((key) => labels[key]), "Evidence"].map((key) => <th scope="col" key={key}>{key}</th>)}
          </tr></thead>
          <tbody className="divide-y">{report.groups.map((row) => <tr key={row.provider + ":" + row.pipeline}>
            <td>{providerLabels[row.provider]}</td><td>{pipelineLabels[row.pipeline]}</td>
            {metricKeys.map((key) => <td key={key}>{metricValue(row, key)}</td>)}
            <td><AdminLink to={issuePath} search={{ ...range, provider: row.provider, pipeline: row.pipeline }}
              aria-label={"Inspect " + providerLabels[row.provider] + " " + pipelineLabels[row.pipeline] + " issues"} className="text-primary hover:underline">Inspect issues</AdminLink></td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="text-sm text-muted-foreground">No activity recorded for these filters.</p>}
    </section>
  </>;
}

export function AiReliability() {
  const search = aiReliabilityRoute.useSearch<AdminRouter>();
  const navigate = useNavigate();
  const query = useQuery({
    queryKey: ["admin", "ai-reliability", search],
    queryFn: ({ signal }) => api<ReliabilityReport>(reliabilityEndpoint + "?" + aiSearchParams(search), { signal }),
    refetchInterval: 60_000,
  });
  function update(values: Record<string, string>) {
    const params = aiSearchParams(search);
    for (const [key, value] of Object.entries(values)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    void navigate({ href: params.size ? reliabilityPath + "?" + params : reliabilityPath });
  }
  const report = query.data;
  const today = new Date().toISOString().slice(0, 10);
  const defaultStart = new Date(Date.parse(today) - 29 * 86_400_000).toISOString().slice(0, 10);
  const from = search.from ?? report?.from ?? defaultStart;
  const to = search.to ?? report?.to ?? today;
  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-7 sm:px-6">
      <header className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">AI Reliability</h1>
        <p className="text-sm text-muted-foreground">Provider activity and failure evidence by UTC usage date.</p>
      </header>
      <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
        <DateRange key={from + to} from={from} to={to} today={today} onApply={(first, last) => update({ from: first, to: last })} />
        <label className="grid gap-1 text-sm">Provider
          <select value={search.provider ?? ""} onChange={(event) => update({ provider: event.target.value })} className="h-9 rounded-md border bg-background px-2">
            <option value="">All providers</option>
            {Object.entries(providerLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Pipeline
          <select value={search.pipeline ?? ""} onChange={(event) => update({ pipeline: event.target.value })} className="h-9 rounded-md border bg-background px-2">
            <option value="">All pipelines</option>
            {Object.entries(pipelineLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <Button variant="ghost" size="sm" asChild><AdminLink to={reliabilityPath} search={{}}>Clear filters</AdminLink></Button>
      </div>
      {query.isPending && <p role="status">Loading AI reliability…</p>}
      {query.isError && <p role="alert">{query.error.message}</p>}
      {report && <ActivityReport report={report} search={search} />}
    </main>
  );
}
