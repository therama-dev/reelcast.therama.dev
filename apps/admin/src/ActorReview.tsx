import { useInfiniteQuery } from "@tanstack/react-query";
import { defaultStringifySearch, useNavigate } from "@tanstack/react-router";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminLink } from "./AdminLink";
import { actorFilters, actorParams, actorReviewEndpoint, actorReviewPath, actorStatusLabels, parseActorSearch, percent, type ActorRow } from "./actor-review-types";
import { historyTime } from "./operations-types";
import { api } from "./queries";
import { actorReviewRoute, type createAdminRouter } from "./router";

type AdminRouter = ReturnType<typeof createAdminRouter>;
type ActorPage = { data: ActorRow[]; nextCursor: string | null };

export function ActorReview() {
  const search = actorReviewRoute.useSearch<AdminRouter>();
  const navigate = useNavigate();
  const query = useInfiniteQuery({
    queryKey: ["admin", "actor-review", search],
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) => {
      const params = actorParams(search);
      if (pageParam) params.set("cursor", pageParam);
      return api<ActorPage>(actorReviewEndpoint + (params.size ? "?" + params : ""), { signal });
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const rows = query.data?.pages.flatMap((page) => page.data) ?? [];
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const filters = parseActorSearch(Object.fromEntries(new FormData(event.currentTarget)));
    void navigate({ href: actorReviewPath + defaultStringifySearch(filters) });
  }
  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-7 sm:px-6">
      <header className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">Actor Review</h1>
        <p className="text-sm text-muted-foreground">Inspect actor mentions, ranked candidates and the matcher’s recorded evidence.</p>
      </header>
      <form key={actorParams(search).toString()} onSubmit={apply} className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
        <label className="grid gap-1 text-sm">Status
          <select name="status" defaultValue={search.status ?? "ambiguous"} className="h-9 rounded-md border bg-background px-2">
            {Object.entries(actorFilters).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 flex-1 gap-1 text-sm">Search
          <Input type="search" name="q" maxLength={120} defaultValue={search.q ?? ""} placeholder="Actor, article, or source" />
        </label>
        <label className="grid w-36 gap-1 text-sm">Minimum score (%)
          <Input type="number" name="minConfidence" min={0} max={100} step={1} defaultValue={search.minConfidence ?? ""} />
        </label>
        <Button type="submit">Apply filters</Button>
        <Button variant="ghost" asChild><AdminLink to={actorReviewPath} search={{}}>Clear filters</AdminLink></Button>
      </form>
      {query.isPending && <p role="status">Loading actor entries…</p>}
      {query.isError && <p role="alert">{query.error.message}</p>}
      {query.data && (rows.length ? (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table aria-label="Actor review entries" className="w-full min-w-[42rem] text-left text-sm [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3">
            <thead className="border-b bg-muted/40 text-muted-foreground">
              <tr>{["Mention", "Article", "Selected candidate", "Status", "Score", "Created (IST)"].map((label) => <th scope="col" key={label}>{label}</th>)}</tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row) => <tr key={row.id}>
                <td><AdminLink to="/v2/operations/actor-review/$id" params={{ id: row.id }} search={search}
                  className="font-medium text-primary hover:underline">{row.mentionName}</AdminLink></td>
                <td>{row.announcementTitle}<span className="block text-xs text-muted-foreground">{row.sourceSlug}</span></td>
                <td>{row.candidateName ?? (row.candidateId ? "#" + row.candidateId : "—")}</td>
                <td>{actorStatusLabels[row.status]}</td><td>{percent.format(row.confidence)}</td>
                <td className="whitespace-nowrap">{historyTime(row.createdAt)}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
      ) : <p role="status">No actor entries match these filters.</p>)}
      {query.hasNextPage && <Button variant="outline" onClick={() => void query.fetchNextPage()} disabled={query.isFetching}>
        {query.isFetchingNextPage ? "Loading…" : "Load more"}
      </Button>}
    </main>
  );
}
