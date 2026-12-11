import { useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { historyTime } from "./operations-types";
import { api } from "./queries";

const results = { started: "Started", succeeded: "Succeeded", rejected: "Rejected", failed: "Failed" } as const;
const channels = { web: "Admin UI", cli: "CLI", api: "Service API" } as const;
const actions: Record<string, string> = {
  "diagnostics.check": "Run diagnostics", "cache.clear": "Clear API cache", "ingest.start": "Start manual ingest",
  "rss.run": "Run RSS lifecycle", "rss.subscribe": "Subscribe to RSS feed", "matching.decide": "Review TMDB suggestion",
  "featured.placement": "Set Featured placement", "featured.original": "Set FeaturePlus",
  "homepage.save": "Save homepage draft", "homepage.publish": "Publish homepage", "homepage.restore": "Restore homepage",
  "draft.create": "Create editorial draft", "draft.save": "Save editorial draft", "draft.publish": "Publish editorial draft",
  "delivery.retry": "Retry delivery", "delivery.verify": "Link verified post", "delivery.repost": "Queue repost",
};
type Fields = Record<string, string | number | boolean | string[]>;
type Entry = {
  id: string; actor: string; action: string; target: string | null; channel: keyof typeof channels;
  result: keyof typeof results; startedAt: string; finishedAt: string | null; statusCode: number | null;
  requested: Fields; changes: Fields;
};
type AuditPage = { data: Entry[]; nextCursor: string | null };

function AuditFields({ title, fields }: { title: string; fields: Fields }) {
  return <section className="space-y-1">
    <h3 className="font-medium">{title}</h3>
    {Object.keys(fields).length === 0 ? <p className="text-muted-foreground">No details recorded.</p> : <dl className="grid gap-1">
      {Object.entries(fields).map(([key, value]) => <div key={key} className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-2">
        <dt className="capitalize text-muted-foreground">{key.replace(/([A-Z])/g, " $1")}</dt>
        <dd className="break-all">{Array.isArray(value) ? value.join(", ") || "None" : typeof value === "boolean" ? (value ? "Yes" : "No") : value}</dd>
      </div>)}
    </dl>}
  </section>;
}

function AuditEntry({ entry }: { entry: Entry }) {
  return <li>
    <details>
      <summary className="cursor-pointer px-4 py-3">
        <span className="ml-2 font-medium">{actions[entry.action] ?? entry.action}</span>
        <span className="ml-3 text-sm">{results[entry.result]}</span>
        <span className="ml-3 text-sm text-muted-foreground">{entry.actor} · {channels[entry.channel]} · {historyTime(entry.startedAt)} IST</span>
      </summary>
      <div className="space-y-3 border-t px-4 py-3 text-sm">
        <p className="break-all text-muted-foreground">Audit #{entry.id}{entry.target && " · Target " + entry.target}
          {entry.statusCode && " · Status " + entry.statusCode}
          {entry.finishedAt && " · Completed " + historyTime(entry.finishedAt) + " IST"}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <AuditFields title="Requested" fields={entry.requested} />
          <AuditFields title="Recorded result" fields={entry.changes} />
        </div>
      </div>
    </details>
  </li>;
}

export function AdminAudit() {
  const [channel, setChannel] = useState("");
  const [result, setResult] = useState("");
  const query = useInfiniteQuery({
    queryKey: ["admin", "audit", channel, result],
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams();
      if (channel) params.set("channel", channel);
      if (result) params.set("result", result);
      if (pageParam) params.set("before", pageParam);
      return api<AuditPage>("v2/system/audit?" + params, { signal });
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const rows = query.data?.pages.flatMap((page) => page.data) ?? [];
  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-7 sm:px-6">
      <header className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">Admin Audit Log</h1>
        <p className="text-sm text-muted-foreground">Open an action to see its actor, requested change, and recorded result.</p>
      </header>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">Channel
          <select className="h-9 rounded-md border bg-background px-2" value={channel} onChange={(event) => setChannel(event.target.value)}>
            <option value="">All channels</option>
            {Object.entries(channels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Result
          <select className="h-9 rounded-md border bg-background px-2" value={result} onChange={(event) => setResult(event.target.value)}>
            <option value="">All results</option>
            {Object.entries(results).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <Button variant="outline" onClick={() => void query.refetch()} disabled={query.isFetching}>Refresh log</Button>
      </div>
      {query.isPending && <p role="status">Loading audit log…</p>}
      {query.isError && <p role="alert">{query.error.message}</p>}
      {query.data && (rows.length ? <ul className="divide-y rounded-xl border bg-card">
        {rows.map((entry) => <AuditEntry key={entry.id} entry={entry} />)}
      </ul> : <p role="status">No matching actions recorded.</p>)}
      {query.hasNextPage && <Button variant="outline" onClick={() => void query.fetchNextPage()} disabled={query.isFetching}>
        {query.isFetchingNextPage ? "Loading…" : "Load more"}
      </Button>}
    </main>
  );
}
