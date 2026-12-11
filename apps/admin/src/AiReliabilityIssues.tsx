import { useInfiniteQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminLink } from "./AdminLink";
import {
  aiSearchParams, categoryLabels, phaseLabels, pipelineLabels, providerLabels, reliabilityEndpoint, reliabilityPath, type AiIssue,
} from "./ai-reliability-types";
import { historyTime } from "./operations-types";
import { api } from "./queries";
import { aiIssuesRoute, type createAdminRouter } from "./router";

type AdminRouter = ReturnType<typeof createAdminRouter>;
type IssuePage = { data: AiIssue[]; nextCursor: string | null };
const link = "text-primary hover:underline";

function IssueCard({ issue }: { issue: AiIssue }) {
  return (
    <li className="space-y-2 p-4">
      <div className="flex flex-wrap justify-between gap-1">
        <h2 className="font-medium">{categoryLabels[issue.category]}{issue.httpStatus && " · HTTP " + issue.httpStatus}</h2>
        <time dateTime={issue.happenedAt} className="text-sm text-muted-foreground">{historyTime(issue.happenedAt)} IST</time>
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
        <span>{providerLabels[issue.provider]} · {pipelineLabels[issue.pipeline]}</span>
        <span>{phaseLabels[issue.phase]}</span>
        {issue.requestNumber && <span>Provider request #{issue.requestNumber}</span>}
        <span>Usage date {issue.day} UTC</span>
      </div>
      {(issue.runId || issue.sourceKey || issue.recordId) && <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {issue.runId && <AdminLink to="/v2/operations/runs/$job/$id" params={{ job: "ott", id: issue.runId }} search={{}} className={link}>OTT harvest #{issue.runId}</AdminLink>}
        {issue.sourceKey && <span>Source {issue.sourceKey}</span>}
        {issue.articleUrl ? <a className={link} href={issue.articleUrl} target="_blank" rel="noreferrer">View article</a>
          : issue.recordId && <span className="break-all">Article record {issue.recordId}</span>}
      </div>}
    </li>
  );
}

export function AiReliabilityIssues() {
  const search = aiIssuesRoute.useSearch<AdminRouter>();
  const { phase, ...reportSearch } = search;
  const query = useInfiniteQuery({
    queryKey: ["admin", "ai-reliability-issues", search],
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) => {
      const params = aiSearchParams(search);
      if (pageParam) params.set("before", pageParam);
      return api<IssuePage>(reliabilityEndpoint + "/issues?" + params, { signal });
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const issues = query.data?.pages.flatMap((page) => page.data) ?? [];
  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-7 sm:px-6">
      <AdminLink to={reliabilityPath} search={reportSearch} className={"inline-flex items-center gap-2 text-sm " + link}>
        <ArrowLeft aria-hidden="true" className="size-4" /> AI Reliability
      </AdminLink>
      <header className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">{phase ? phaseLabels[phase] + " evidence" : "AI issue evidence"}</h1>
        <p className="text-sm text-muted-foreground">
          {search.provider ? providerLabels[search.provider] : "All providers"} · {search.pipeline ? pipelineLabels[search.pipeline] : "All pipelines"}
          {search.from && search.to && <> · {search.from} to {search.to} UTC</>}
        </p>
      </header>
      {query.isPending && <p role="status">Loading AI issue evidence…</p>}
      {query.isError && <p role="alert">{query.error.message}</p>}
      {query.data && (issues.length ? (
        <ul className="divide-y rounded-xl border bg-card">{issues.map((issue) => <IssueCard key={issue.id} issue={issue} />)}</ul>
      ) : <p role="status">No detailed evidence recorded for these filters. Older activity may only have daily totals.</p>)}
      {query.hasNextPage && <Button variant="outline" onClick={() => void query.fetchNextPage()} disabled={query.isFetching}>
        {query.isFetchingNextPage ? "Loading…" : "Load more"}
      </Button>}
    </main>
  );
}
