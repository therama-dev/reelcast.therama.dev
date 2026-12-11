import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminLink } from "./AdminLink";
import { durationLabel, evidenceLabel, historyTime, jobLabels, operationsRunKey, runStatusLabels, type RunDetail as RunResult } from "./operations-types";
import { api } from "./queries";
import { runRoute, type createAdminRouter } from "./router";
import { outcomeLabels, platformLabels, type SocialPlatform } from "./social-types";

type AdminRouter = ReturnType<typeof createAdminRouter>;

export function RunDetail() {
  const { job, id } = runRoute.useParams<AdminRouter>();
  const search = runRoute.useSearch<AdminRouter>();
  const query = useQuery({
    queryKey: [...operationsRunKey, job, id],
    queryFn: ({ signal }) => api<{ data: RunResult }>("v2/operations/runs/" + encodeURIComponent(job) + "/" + encodeURIComponent(id), { signal }),
    refetchInterval: ({ state }) => state.data?.data.status === "running" ? 10_000 : false,
  });
  const run = query.data?.data;
  const facts = run ? [
    ["Status", runStatusLabels[run.status]], ["Trigger", run.trigger], ["Started (IST)", historyTime(run.startedAt)],
    ["Finished (IST)", run.finishedAt ? historyTime(run.finishedAt) : "—"], ["Duration", durationLabel(run.durationSec)],
    ...(run.from && run.to ? [["Harvest window", run.from + " to " + run.to]] : []),
  ] : [];

  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-7 sm:px-6">
      <AdminLink to="/v2/operations" search={search} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft aria-hidden="true" className="size-4" /> Run history
      </AdminLink>
      <header className="flex flex-wrap items-end justify-between gap-2">
        <h1 className="font-display text-3xl font-semibold">{run ? jobLabels[run.job] + " #" + run.id : "Run details"}</h1>
        <Button variant="outline" size="sm" onClick={() => void query.refetch()} disabled={query.isFetching}>Refresh run</Button>
      </header>
      {query.isPending && <p role="status">Loading run details…</p>}
      {query.isError && <p role="alert">{query.error.message}</p>}
      {run && <>
        <dl className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-3">
          {facts.map(([label, value]) => <div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="capitalize">{value}</dd></div>)}
        </dl>
        {run.error && <p className="rounded-md border border-destructive/30 p-3 text-sm">{run.error}</p>}
        {run.status === "running" && <p className="text-sm text-muted-foreground">The worker has yet to record completion.</p>}
        {run.metrics && run.finishedAt && (
          <section className="space-y-2">
            <h2 className="font-display text-xl font-semibold">Run totals</h2>
            <dl className="grid grid-cols-2 gap-3 rounded-xl border bg-card p-4 sm:grid-cols-4">
              {Object.entries(run.metrics).map(([name, count]) => <div key={name}><dt className="text-sm text-muted-foreground">{name}</dt><dd>{count}</dd></div>)}
            </dl>
          </section>
        )}
        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold">{run.job === "ott" ? "Source results" : "City and step results"}</h2>
          {run.evidence.length ? <ul className="divide-y rounded-xl border bg-card">
            {run.evidence.map((item, index) => (
              <li key={item.label + ":" + index} className="space-y-1 px-4 py-3 text-sm">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h3 className="font-medium">{evidenceLabel(item.label)}</h3>
                  {item.status && <span className="text-muted-foreground">{runStatusLabels[item.status]}</span>}
                </div>
                {Object.keys(item.counts).length > 0 && <dl className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                  {Object.entries(item.counts).map(([name, count]) => <div key={name} className="flex gap-1"><dt>{name.replaceAll("_", " ")}</dt><dd>{count}</dd></div>)}
                </dl>}
                {item.error && <p>{item.error}</p>}
              </li>
            ))}
          </ul> : <p className="text-sm text-muted-foreground">No step results recorded.</p>}
        </section>
        {run.roundupUrl && <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold">Roundup deliveries</h2>
          <a href={run.roundupUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
            View roundup <ExternalLink aria-hidden="true" className="size-3.5" />
          </a>
          {run.deliveries.length ? <ul className="divide-y rounded-xl border bg-card">
            {run.deliveries.map((delivery) => <li key={delivery.id} className="flex flex-wrap justify-between gap-2 px-4 py-3 text-sm">
              <AdminLink to="/v2/publishing/deliveries/$id" params={{ id: delivery.id }}
                search={{ ...search, origin: "run", runJob: run.job, runId: run.id }} className="font-medium text-primary hover:underline">
                {platformLabels[delivery.destination as SocialPlatform] ?? delivery.destination} #{delivery.id}
              </AdminLink>
              <span>{outcomeLabels[delivery.outcome ?? delivery.status]}</span>
            </li>)}
          </ul> : <p className="text-sm text-muted-foreground">No deliveries recorded for this roundup.</p>}
        </section>}
      </>}
    </main>
  );
}
