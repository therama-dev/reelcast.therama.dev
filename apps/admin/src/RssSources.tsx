import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { AdminLink } from "./AdminLink";
import { historyTime } from "./operations-types";
import { api } from "./queries";
import { rssSourcesRoute, type createAdminRouter } from "./router";
import { healthLabel, pollHealthLabels, sourceTypeLabels, subscriptionLabels, type RssSearch, type RssSource } from "./rss-types";

type AdminRouter = ReturnType<typeof createAdminRouter>;
const route = "/v2/operations/sources" as const;
const feedTime = (value: string | null) => value ? historyTime(value) : "—";

function Filter({ label, value, options, onChange }: {
  label: string; value: string; options: Readonly<Record<string, string>>; onChange: (value: string) => void;
}) {
  return (
    <label className="grid gap-1 text-sm">{label}
      <select value={value} onChange={(event) => onChange(event.target.value)} className="h-9 rounded-md border bg-background px-2">
        <option value="">All</option>
        {Object.entries(options).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </label>
  );
}

export function RssSources() {
  const search = rssSourcesRoute.useSearch<AdminRouter>();
  const navigate = useNavigate();
  const query = useQuery({
    queryKey: ["admin", "rss-sources"],
    queryFn: ({ signal }) => api<{ data: RssSource[] }>("v2/operations/sources", { signal }),
    refetchInterval: 60_000,
  });
  const sources = (query.data?.data ?? []).filter((source) =>
    (!search.status || search.status === source.status)
    && (!search.type || search.type === source.sourceType)
    && (!search.health || search.health === (source.pollHealth ?? "unknown")));
  function apply(key: keyof RssSearch, value: string) {
    const filters = new URLSearchParams(search);
    if (value) filters.set(key, value);
    else filters.delete(key);
    void navigate({ href: filters.size ? route + "?" + filters : route });
  }
  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-7 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">Sources &amp; RSS</h1>
          <p className="mt-1 text-sm text-muted-foreground">Inspect feed subscriptions, poll health, and when content last arrived.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void query.refetch()} disabled={query.isFetching}>Refresh feeds</Button>
      </header>
      <div className="flex flex-wrap items-end gap-3">
        <Filter label="Subscription status" value={search.status ?? ""} options={subscriptionLabels} onChange={(value) => apply("status", value)} />
        <Filter label="Pipeline" value={search.type ?? ""} options={sourceTypeLabels} onChange={(value) => apply("type", value)} />
        <Filter label="Poll health" value={search.health ?? ""} options={{ ...pollHealthLabels, unknown: "Unknown" }} onChange={(value) => apply("health", value)} />
        <Button variant="ghost" asChild><AdminLink to={route} search={{}}>Clear filters</AdminLink></Button>
      </div>
      {query.isPending && <p role="status">Loading feeds…</p>}
      {query.isError && <p role="alert">{query.error.message}</p>}
      {query.data && (sources.length ? (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table aria-label="RSS feeds" className="w-full min-w-[46rem] text-left text-sm [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3">
            <thead className="border-b bg-muted/40 text-muted-foreground">
              <tr>{["Feed", "Pipeline", "Subscription", "Poll health", "Last poll (IST)", "Last data (IST)"].map((title) =>
                <th key={title} scope="col">{title}</th>)}</tr>
            </thead>
            <tbody className="divide-y">
              {sources.map((source) => (
                <tr key={source.sourceType + ":" + source.sourceKey}>
                  <td>
                    <AdminLink to="/v2/operations/sources/$sourceType/$sourceKey" params={{ sourceType: source.sourceType, sourceKey: source.sourceKey }}
                      search={search} className="font-medium text-primary hover:underline">{source.sourceName}</AdminLink>
                    {source.feedHost && <span className="block text-xs text-muted-foreground">{source.feedHost}</span>}
                  </td>
                  <td>{sourceTypeLabels[source.sourceType]}</td>
                  <td>{subscriptionLabels[source.status]}</td>
                  <td>{healthLabel(source)}</td>
                  <td className="whitespace-nowrap">{feedTime(source.lastPollAt)}</td>
                  <td className="whitespace-nowrap">{feedTime(source.lastDataAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p role="status">No feeds match these filters.</p>)}
    </main>
  );
}
