import { useInfiniteQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { AdminLink } from "./AdminLink";
import { ReportDateFilters } from "./ReportDateFilters";
import type { Delivery } from "./delivery-queries";
import {
  durationLabel, historyTime, jobLabels, operationsDeliveryKey, runJobs, runStatuses, runStatusLabels,
  type OperationsSearch, type RunRow,
} from "./operations-types";
import { api } from "./queries";
import { operationsRoute, type createAdminRouter } from "./router";
import { outcomeLabels, platformLabels, socialOutcomes, socialPlatforms, type SocialPlatform } from "./social-types";

type AdminRouter = ReturnType<typeof createAdminRouter>;
const route = "/v2/operations" as const;
const cell = "px-3 py-2";
const selectStyle = "h-9 rounded-md border bg-background px-2";
const linkStyle = "font-medium text-primary hover:underline";

function historyParams(search: OperationsSearch) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) if (value) params.set(key, value);
  return params;
}

type HistoryPage<T> = { data: T[]; nextCursor: string | null };

function useHistory<T>(view: "runs" | "deliveries", search: OperationsSearch) {
  return useInfiniteQuery({
    queryKey: [...(view === "runs" ? ["admin", "operations-runs"] : operationsDeliveryKey), search],
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) => {
      const params = historyParams(search);
      params.delete("view");
      if (pageParam) params.set("cursor", pageParam);
      return api<HistoryPage<T>>("v2/operations/" + view + "?" + params, { signal });
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
}

function HistoryTable<T>({ query, headers, renderRow, label }: {
  query: ReturnType<typeof useHistory<T>>;
  headers: string[];
  renderRow: (row: T) => ReactNode;
  label: string;
}) {
  const rows = query.data?.pages.flatMap((page) => page.data) ?? [];
  if (query.isPending) return <p role="status">Loading {label.toLowerCase()}…</p>;
  if (query.isError && !query.data) return (
    <div className="space-y-2">
      <p role="alert">{query.error.message}</p>
      <Button variant="outline" onClick={() => void query.refetch()}>Try again</Button>
    </div>
  );
  if (!rows.length) return <p role="status">No {label.toLowerCase()} match these filters.</p>;
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table aria-label={label} className="w-full min-w-[35rem] text-left text-sm">
          <thead className="border-b bg-muted/40 text-muted-foreground">
            <tr>{headers.map((header) => <th key={header} scope="col" className={cell}>{header}</th>)}</tr>
          </thead>
          <tbody className="divide-y">{rows.map(renderRow)}</tbody>
        </table>
      </div>
      {query.isFetchNextPageError && <p role="alert">Could not load the next page.</p>}
      {query.hasNextPage && <Button variant="outline" onClick={() => void query.fetchNextPage()} disabled={query.isFetching}>
        {query.isFetchingNextPage ? "Loading…" : "Load more"}
      </Button>}
    </div>
  );
}

function RunHistory({ search }: { search: OperationsSearch }) {
  const query = useHistory<RunRow>("runs", search);
  return <HistoryTable query={query} label="Runs" headers={["Job", "Started (IST)", "Trigger", "Status", "Duration"]}
    renderRow={(run) => (
      <tr key={run.job + ":" + run.id}>
        <td className={cell}>
          <AdminLink to="/v2/operations/runs/$job/$id" params={{ job: run.job, id: run.id }} search={search} className={linkStyle}>
            {jobLabels[run.job]} #{run.id}
          </AdminLink>
        </td>
        <td className={cell}>{historyTime(run.startedAt)}</td>
        <td className={cell + " capitalize"}>{run.trigger}</td>
        <td className={cell}>{runStatusLabels[run.status]}</td>
        <td className={cell}>{durationLabel(run.durationSec)}</td>
      </tr>
    )} />;
}

function DeliveryHistory({ search }: { search: OperationsSearch }) {
  const query = useHistory<Delivery>("deliveries", search);
  return <HistoryTable query={query} label="Deliveries" headers={["Delivery", "Queued (IST)", "Platform", "Status", "Attempts"]}
    renderRow={(delivery) => (
      <tr key={delivery.id}>
        <td className={cell}>
          <AdminLink to="/v2/publishing/deliveries/$id" params={{ id: delivery.id }}
            search={{ ...search, origin: "operations" }} className={linkStyle}>
            {delivery.title}
          </AdminLink>
          <span className="block text-xs text-muted-foreground">#{delivery.id} · {delivery.eventType}</span>
        </td>
        <td className={cell}>{historyTime(delivery.createdAt)}</td>
        <td className={cell}>{platformLabels[delivery.destination as SocialPlatform] ?? delivery.destination}</td>
        <td className={cell}>{outcomeLabels[delivery.outcome ?? delivery.status]}</td>
        <td className={cell}>{delivery.attempts}</td>
      </tr>
    )} />;
}

export function OperationsHistory() {
  const search = operationsRoute.useSearch<AdminRouter>();
  const navigate = useNavigate();
  const deliveryView = search.view === "deliveries";
  const { from, to } = search;
  const dates = from && to ? { from, to } : {};
  function update(filters: Record<string, unknown>) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) if (typeof value === "string" && value) params.set(key, value);
    void navigate({ href: params.size ? route + "?" + params : route });
  }
  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-7 sm:px-6">
      <header className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">Run &amp; delivery history</h1>
        <p className="text-sm text-muted-foreground">
          {deliveryView ? "Filter by the date a delivery was queued. Status shows its latest outcome."
            : "Filter theatrical ingest and OTT harvest runs by the date they started."}
          {" "}Dates use India Standard Time.
        </p>
      </header>
      <nav aria-label="History views" className="flex flex-wrap gap-2">
        <Button asChild variant={deliveryView ? "outline" : "secondary"}>
          <AdminLink to={route} search={dates} activeOptions={{ exact: true }}>Runs</AdminLink>
        </Button>
        <Button asChild variant={deliveryView ? "secondary" : "outline"}>
          <AdminLink to={route} search={{ ...dates, view: "deliveries" }} activeOptions={{ exact: true }}>Deliveries</AdminLink>
        </Button>
      </nav>
      <ReportDateFilters history search={dates} onChange={(period) => update({ ...search, ...period })} />
      <div className="flex flex-wrap items-end gap-3">
        {deliveryView ? (
          <label className="grid gap-1 text-sm">Platform
            <select className={selectStyle} value={search.platform ?? ""} onChange={(event) => update({ ...search, platform: event.target.value })}>
              <option value="">All platforms</option>
              {socialPlatforms.map((value) => <option key={value} value={value}>{platformLabels[value]}</option>)}
            </select>
          </label>
        ) : (
          <label className="grid gap-1 text-sm">Job
            <select className={selectStyle} value={search.job ?? ""} onChange={(event) => update({ ...search, job: event.target.value })}>
              <option value="">All jobs</option>
              {runJobs.map((value) => <option key={value} value={value}>{jobLabels[value]}</option>)}
            </select>
          </label>
        )}
        <label className="grid gap-1 text-sm">Status
          <select className={selectStyle} value={search.status ?? ""} onChange={(event) => update({ ...search, status: event.target.value })}>
            <option value="">All statuses</option>
            {deliveryView
              ? socialOutcomes.map((value) => <option key={value} value={value}>{outcomeLabels[value]}</option>)
              : runStatuses.map((value) => <option key={value} value={value}>{runStatusLabels[value]}</option>)}
          </select>
        </label>
        <Button variant="ghost" onClick={() => update({ view: search.view })}>Clear filters</Button>
      </div>
      {deliveryView ? <DeliveryHistory search={search} /> : <RunHistory search={search} />}
    </main>
  );
}
