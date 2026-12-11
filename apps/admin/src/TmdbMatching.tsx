import { useInfiniteQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { AdminLink } from "./AdminLink";
import { historyTime } from "./operations-types";
import { api } from "./queries";
import { tmdbMatchingRoute, type createAdminRouter } from "./router";
import { queueFilterLabels, reviewStatusLabels, tmdbEndpoint, tmdbQueue, tmdbQueueKey, type ReviewSummary } from "./tmdb-review-types";

type AdminRouter = ReturnType<typeof createAdminRouter>;
type Page = { data: ReviewSummary[]; nextCursor: string | null };

export function TmdbMatching() {
  const search = tmdbMatchingRoute.useSearch<AdminRouter>();
  const status = search.status ?? "pending";
  const navigate = useNavigate();
  const query = useInfiniteQuery({
    queryKey: [...tmdbQueueKey, status],
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ status });
      if (pageParam) params.set("cursor", pageParam);
      return api<Page>(tmdbEndpoint + "?" + params, { signal });
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const rows = query.data?.pages.flatMap((page) => page.data) ?? [];
  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-7 sm:px-6">
      <header className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">TMDB Matching</h1>
        <p className="text-sm text-muted-foreground">Review suggested matches for theatrical catalog records.</p>
      </header>
      <label className="grid w-fit gap-1 text-sm">Suggestion status
        <select value={status} onChange={(event) => {
          const value = event.target.value;
          void navigate({ href: value === "pending" ? tmdbQueue : tmdbQueue + "?" + new URLSearchParams({ status: value }) });
        }} className="h-9 rounded-md border bg-background px-2">
          {Object.entries(queueFilterLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      {query.isPending && <p role="status">Loading suggestions…</p>}
      {query.isError && <p role="alert">{query.error.message}</p>}
      {query.data && (rows.length ? (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table aria-label="TMDB match suggestions" className="w-full min-w-[42rem] text-left text-sm [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3">
            <thead className="border-b bg-muted/40 text-muted-foreground">
              <tr>{["Catalog title", "Current match", "Suggested match", "Status", "Generated (IST)", "Reviewed (IST)"].map((title) =>
                <th key={title} scope="col">{title}</th>)}</tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row) => <tr key={row.reviewId}>
                <td><AdminLink to="/v2/operations/tmdb-matching/$id" params={{ id: row.reviewId }} search={search}
                  className="font-medium text-primary hover:underline">{row.queryTitle}</AdminLink></td>
                <td>{row.currentTmdbTitle ?? "—"}</td><td>{row.suggestedTmdbTitle ?? "—"}</td>
                <td>{reviewStatusLabels[row.status]}</td>
                <td className="whitespace-nowrap">{historyTime(row.generatedAt)}</td>
                <td className="whitespace-nowrap">{row.reviewedAt ? historyTime(row.reviewedAt) : "—"}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
      ) : <p role="status">No suggestions match this status.</p>)}
      {query.hasNextPage && <Button variant="outline" onClick={() => void query.fetchNextPage()} disabled={query.isFetching}>
        {query.isFetchingNextPage ? "Loading…" : "Load more"}
      </Button>}
    </main>
  );
}
