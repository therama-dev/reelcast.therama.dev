import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { AdminLink } from "./AdminLink";
import { historyTime } from "./operations-types";
import { api } from "./queries";
import { rssFeedRoute, type createAdminRouter } from "./router";
import { healthLabel, pollResultLabels, sourceTypeLabels, subscriptionLabels, type RssSourceDetail } from "./rss-types";

type AdminRouter = ReturnType<typeof createAdminRouter>;
type DisplayPoll = RssSourceDetail["polls"][number] | NonNullable<RssSourceDetail["agents"]>[number]["polls"][number];

function PollTable({ polls, label, runLink }: { polls: DisplayPoll[]; label: string; runLink?: (id: string) => ReactNode }) {
  if (polls.length === 0) return <p className="text-sm text-muted-foreground">No recent polls recorded.</p>;
  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <table aria-label={label} className="w-full min-w-[32rem] text-left text-sm [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3">
        <thead className="border-b bg-muted/40 text-muted-foreground">
          <tr>
            <th scope="col">Checked (IST)</th><th scope="col">Result</th><th scope="col">Items</th><th scope="col">Error</th>
            {runLink && <th scope="col">Run</th>}
          </tr>
        </thead>
        <tbody className="divide-y">
          {polls.map((poll, index) => (
            <tr key={"id" in poll ? poll.id : poll.at + ":" + index}>
              <td className="whitespace-nowrap">{historyTime(poll.at)}</td>
              <td>{pollResultLabels[poll.status]}</td>
              <td>{poll.items ?? "—"}</td>
              <td>{poll.error ?? "—"}</td>
              {runLink && "runId" in poll && <td>{runLink(poll.runId)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PollHistory({ feed }: { feed: RssSourceDetail }) {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-xl font-semibold">Recent polls</h2>
      {feed.sourceType === "ott_release" ? <>
        <p className="text-sm text-muted-foreground">RSS checks recorded during harvests. Item counts come from the parsed feed.</p>
        <PollTable polls={feed.polls} label="OTT RSS polls" runLink={(id) => (
          <AdminLink to="/v2/operations/runs/$job/$id" params={{ job: "ott", id }} search={{}} className="font-medium text-primary hover:underline">#{id}</AdminLink>
        )} />
      </> : <>
        {feed.pollEvidence === "unavailable" && <p className="text-sm text-muted-foreground">Huginn poll evidence is unavailable.</p>}
        {feed.pollEvidence === "unlinked" && <p className="text-sm text-muted-foreground">No current Huginn RSS agent is linked to this source.</p>}
        {feed.pollEvidence === "stale" && <p className="text-sm text-muted-foreground">Huginn is unavailable. These polls are from the last snapshot.</p>}
        {feed.agents?.map((agent) => (
          <section key={agent.id} className="space-y-2">
            <h3 className="text-sm font-medium">{agent.name}{feed.agents && feed.agents.length > 1 ? " #" + agent.id : ""}</h3>
            <PollTable polls={agent.polls} label={agent.name + " polls"} />
          </section>
        ))}
      </>}
    </section>
  );
}

function LifecycleHistory({ feed }: { feed: RssSourceDetail }) {
  const events = [
    { label: "Removed from registry", at: feed.deletedAt, reason: null },
    { label: "Unsubscribed", at: feed.unsubscribedAt,
      reason: feed.reason === "no_data_48h" ? "The lifecycle policy recorded a period without new data." : null },
    { label: "Subscribed", at: feed.subscribedAt, reason: null },
  ];
  return (
    <section className="space-y-2">
      <h2 className="font-display text-xl font-semibold">Subscription lifecycle</h2>
      <ol className="divide-y rounded-xl border bg-card">
        {events.map(({ label, at, reason }) => at && (
          <li key={label} className="space-y-1 px-4 py-3 text-sm">
            <div className="flex flex-wrap justify-between gap-x-3">
              <strong className="font-medium">{label}</strong><time dateTime={at} className="text-muted-foreground">{historyTime(at)} IST</time>
            </div>
            {reason && <p className="text-muted-foreground">{reason}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function RssFeedDetail() {
  const { sourceType, sourceKey } = rssFeedRoute.useParams<AdminRouter>();
  const search = rssFeedRoute.useSearch<AdminRouter>();
  const query = useQuery({
    queryKey: ["admin", "rss-source", sourceType, sourceKey],
    queryFn: ({ signal }) => api<{ data: RssSourceDetail }>(
      "v2/operations/sources/" + encodeURIComponent(sourceType) + "/" + encodeURIComponent(sourceKey), { signal },
    ),
    refetchInterval: 60_000,
  });
  const feed = query.data?.data;
  return (
    <main className="mx-auto max-w-5xl space-y-5 px-4 py-7 sm:px-6">
      <AdminLink to="/v2/operations/sources" search={search} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft aria-hidden="true" className="size-4" /> Sources &amp; RSS
      </AdminLink>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">{feed?.sourceName ?? "Feed details"}</h1>
          {feed && <p className="mt-1 text-sm text-muted-foreground">{sourceTypeLabels[feed.sourceType]} · {feed.feedHost ?? feed.sourceKey}</p>}
        </div>
        <Button variant="outline" size="sm" onClick={() => void query.refetch()} disabled={query.isFetching}>Refresh feed</Button>
      </header>
      {query.isPending && <p role="status">Loading feed details…</p>}
      {query.isError && <p role="alert">{query.error.message}</p>}
      {feed && <>
        <dl className="grid gap-3 rounded-xl border bg-card p-4 text-sm sm:grid-cols-4 [&_dt]:text-muted-foreground">
          <div><dt>Subscription</dt><dd>{subscriptionLabels[feed.status]}</dd></div>
          <div><dt>Poll health</dt><dd>{healthLabel(feed)}</dd></div>
          <div><dt>Last poll (IST)</dt><dd>{feed.lastPollAt ? historyTime(feed.lastPollAt) : "—"}</dd></div>
          <div><dt>Last data (IST)</dt><dd>{feed.lastDataAt ? historyTime(feed.lastDataAt) : "—"}</dd></div>
        </dl>
        <PollHistory feed={feed} />
        <LifecycleHistory feed={feed} />
      </>}
    </main>
  );
}
