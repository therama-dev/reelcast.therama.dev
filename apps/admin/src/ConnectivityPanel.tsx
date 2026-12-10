import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Info, Search } from "lucide-react";
import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { connectionInfoFor } from "./connectivity-info";
import { api } from "./queries";

type Status = "healthy" | "reachable" | "degraded" | "down" | "stale" | "unverified" | "checking" | "disabled";
type Connection = {
  id: string;
  from: string;
  to: string;
  group: string;
  kind: string;
  status: Status;
  detail: string;
  checkedAt: string | null;
  lastSuccessAt: string | null;
  latencyMs: number | null;
  intervalSeconds: number | null;
};
type FeedPoll = {
  id: number;
  name: string;
  kind: "RSS" | "YouTube";
  status: Status;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastEventAt: string | null;
  nextPollAt: string | null;
  intervalSeconds: number | null;
  items: number | null;
  error: string | null;
};
type Snapshot = { updatedAt: string; refreshSeconds: number; edges: Connection[]; feedPolls?: FeedPoll[] | null };

const states: Record<Status, { label: string; color: string }> = {
  healthy: { label: "Healthy", color: "text-emerald-400" },
  reachable: { label: "Reachable", color: "text-teal-300" },
  degraded: { label: "Degraded", color: "text-amber-300" },
  down: { label: "Down", color: "text-red-400" },
  stale: { label: "Stale", color: "text-amber-300" },
  unverified: { label: "Unverified", color: "text-muted-foreground" },
  checking: { label: "Checking", color: "text-muted-foreground" },
  disabled: { label: "Not configured", color: "text-muted-foreground" },
};
const rank: Record<Status, number> = {
  down: 0, degraded: 1, stale: 2, checking: 3, unverified: 4, healthy: 5, reachable: 6, disabled: 7,
};
const statuses = Object.keys(states) as Status[];
const overview: Status[] = ["healthy", "reachable", "degraded", "down", "stale", "unverified"];
const mapGroups = ["Article intake", "Public delivery", "Docker services", "Admin access", "Data and analysis", "Publishing", "Backups"];
const isIssue = (item: Connection) => rank[item.status] < rank.checking;
const timestamp = (value: string | null) => value
  ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" }).format(new Date(value))
  : "—";
const asInterval = (value: number | null) => value === null ? "—" : value < 60 ? `${value} sec` : value === 60 ? "60 sec" : `${Math.ceil(value / 60)} min`;

function StatusLabel({ status }: { status: Status }) {
  const { color, label } = states[status];
  return <span className={"inline-flex items-center gap-2 whitespace-nowrap " + color}>
    <span className="size-2 shrink-0 rounded-full bg-current" aria-hidden="true" />{label}
  </span>;
}

function FeedPolls({ feeds, open }: { feeds: FeedPoll[]; open: boolean }) {
  const [search, setSearch] = useState("");
  const filtered = feeds.filter((feed) => [feed.name, feed.kind, feed.status].join(" ").toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => rank[a.status] - rank[b.status] || a.name.localeCompare(b.name));
  return (
    <details open={open} className="overflow-hidden rounded-xl border bg-card">
      <summary className="cursor-pointer px-4 py-3 font-semibold">Huginn feed polls <span className="ml-2 text-sm font-normal text-muted-foreground">({feeds.length})</span></summary>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
        <p className="text-sm text-muted-foreground">A successful poll can return zero new items.</p>
        <Input type="search" aria-label="Search Huginn feeds" placeholder="Search name, type or status" className="sm:w-64"
          value={search} onChange={(event) => setSearch(event.target.value)} />
      </div>
      <div className="overflow-x-auto">
        <table aria-label="Huginn feed poll results" className="w-full text-left text-sm">
          <thead className="bg-muted/35 text-muted-foreground"><tr>
            {["Feed", "Status", "Last attempt", "Last successful", "Next expected"].map((label) =>
              <th key={label} scope="col" className="px-4 py-2 font-medium">{label}</th>)}
          </tr></thead>
          <tbody>
            {filtered.length === 0 ? <tr><td colSpan={5} className="px-4 py-3 text-muted-foreground">No feeds match.</td></tr>
              : filtered.map((feed) => (
                <tr key={feed.id} className="border-t">
                  <td className="px-4 py-3 font-medium">
                    {feed.name}<span className="block text-xs font-normal text-muted-foreground">{feed.kind} · {asInterval(feed.intervalSeconds)}</span>
                  </td>
                  <td className="px-4 py-3">
                    {feed.status === "disabled" ? <span className="text-muted-foreground">Disabled</span> : <StatusLabel status={feed.status} />}
                    {feed.error && <span className="block text-xs text-muted-foreground">{feed.error}</span>}
                    {feed.items !== null && !feed.error && <span className="block text-xs text-muted-foreground">{feed.items} new {feed.items === 1 ? "item" : "items"}</span>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">{timestamp(feed.lastAttemptAt)}</td>
                  <td className="whitespace-nowrap px-4 py-3">{timestamp(feed.lastSuccessAt)}</td>
                  <td className="whitespace-nowrap px-4 py-3">{timestamp(feed.nextPollAt)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function ConnectionInfoButton({ connection }: { connection: Connection }) {
  const headingId = useId();
  const info = connectionInfoFor(connection);
  return (
    <Popover>
      <PopoverTrigger type="button" aria-label={`About ${connection.from} to ${connection.to}`}
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary">
        <Info className="size-4" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent aria-labelledby={headingId} align="end" collisionPadding={12}
        className="max-h-(--radix-popover-content-available-height) w-80 max-w-[calc(100vw-1.5rem)] space-y-3 overflow-y-auto">
        <h3 id={headingId} className="text-sm font-semibold">{connection.from} → {connection.to}</h3>
        <p className="text-sm leading-relaxed text-muted-foreground">{info.purpose}</p>
        <dl className="space-y-2 text-sm leading-relaxed">
          <div><dt className="font-medium">How it’s checked</dt><dd className="text-muted-foreground">{info.check}</dd></div>
          <div><dt className="font-medium">Where to look</dt><dd className="text-muted-foreground">{info.diagnosis}</dd></div>
        </dl>
      </PopoverContent>
    </Popover>
  );
}

function EdgeButton({ connection: item, selected, choose }: {
  connection: Connection;
  selected: boolean;
  choose: () => void;
}) {
  const color = states[item.status].color;
  return (
    <button type="button" aria-pressed={selected} aria-label={`${item.from} to ${item.to}, ${states[item.status].label}`}
      onClick={choose} className={`group grid w-full grid-cols-[minmax(0,1fr)_minmax(3.25rem,.55fr)_minmax(0,1fr)] items-center gap-2 rounded-lg p-1 text-left text-xs focus-visible:ring-2 focus-visible:ring-primary sm:text-sm ${selected ? "bg-primary/10 ring-1 ring-primary/50" : "hover:bg-muted/55"}`}>
      <span className="rounded-lg border bg-background/60 p-2 text-center font-medium">{item.from}</span>
      <span className={"flex min-w-0 flex-col items-center justify-center text-center text-xs " + color}>
        <span className="flex w-full items-center" aria-hidden="true"><span className="h-px flex-1 bg-current" /><ArrowRight className="-ml-1 size-4 shrink-0" /></span>
        <span>{states[item.status].label}</span>
      </span>
      <span className="rounded-lg border bg-background/60 p-2 text-center font-medium">{item.to}</span>
    </button>
  );
}

export function ConnectivityPanel() {
  const [group, setGroup] = useState("all");
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string>();
  const query = useQuery({
    queryKey: ["admin", "connectivity"],
    queryFn: () => api<Snapshot>("connectivity"),
    refetchInterval: ({ state }) => (state.data?.refreshSeconds ?? 10) * 1000,
  });

  if (query.isPending) return <p role="status" className="p-8">Loading connectivity…</p>;
  const snapshot = query.data;
  if (!snapshot) return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="font-display text-3xl font-semibold">Connectivity</h1>
      <p role="alert" className="mt-3 text-destructive">Connectivity data could not be loaded.</p>
      <button className="mt-3 text-primary underline" type="button" onClick={() => void query.refetch()}>Retry</button>
    </main>
  );

  const edges = snapshot.edges;
  const groups = mapGroups.filter((name) => edges.some((item) => item.group === name));
  const term = search.trim().toLowerCase();
  const visible = edges.filter((item) => (group === "all" || item.group === group)
      && (status === "all" || (status === "issues" ? isIssue(item) : item.status === status))
      && [item.from, item.to, item.group, item.kind].join(" ").toLowerCase().includes(term))
    .sort((a, b) => rank[a.status] - rank[b.status]);
  const selected = visible.find(({ id }) => id === selectedId) ?? visible[0];
  const next = selected && edges.find((item) => item.from === selected.to && item.group === selected.group && item.status === "healthy");
  const shownGroups = groups.filter((name) => visible.some((item) => item.group === name));

  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-7">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold sm:text-4xl">Connectivity</h1>
        <p className="text-sm text-muted-foreground">
          Last updated {timestamp(snapshot.updatedAt)} <span aria-hidden="true">·</span> Refresh every {asInterval(snapshot.refreshSeconds)}
        </p>
      </header>
      {query.isError && <p role="alert" className="rounded-lg border border-amber-300/40 px-4 py-3 text-amber-300">Refresh failed. Showing the last available snapshot.</p>}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-3 lg:grid-cols-6" aria-label="Status summary">
        {overview.map((state) => (
          <button key={state} type="button" aria-pressed={status === state}
            onClick={() => setStatus(status === state ? "all" : state)}
            className={`flex items-center justify-center gap-2 px-3 py-3 text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${status === state ? "bg-muted" : "bg-card"}`}>
            <strong>{edges.filter((item) => item.status === state).length}</strong><StatusLabel status={state} />
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <select aria-label="Workflow" value={group} onChange={(event) => setGroup(event.target.value)}
          className="h-9 rounded-md border bg-card px-3 text-sm">
          <option value="all">All workflows</option>
          {groups.map((name) => <option key={name}>{name}</option>)}
        </select>
        <select aria-label="Connection status" value={status} onChange={(event) => setStatus(event.target.value)}
          className="h-9 rounded-md border bg-card px-3 text-sm">
          <option value="all">All statuses</option>
          <option value="issues">Issues</option>
          {statuses.map((state) => <option key={state} value={state}>{states[state].label}</option>)}
        </select>
        <div className="relative min-w-40 flex-1 sm:ml-auto sm:max-w-72">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" aria-hidden="true" />
          <Input type="search" aria-label="Search services" placeholder="Search services" className="bg-card pl-9"
            value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
      </div>

      {selected ? <>
        <div className="grid items-start gap-4 lg:grid-cols-[1.55fr_1fr]">
          <section className="overflow-hidden rounded-xl border bg-card">
            <h2 className="border-b px-4 py-3 font-semibold">Connection map</h2>
            {shownGroups.map((name) => {
              const links = visible.filter((item) => item.group === name);
              return (
                <details key={name + (group === name ? "-selected" : "")} open={group === name || ["Article intake", "Public delivery", "Docker services"].includes(name) || links.some(isIssue)}
                  className="border-b px-4 py-3 last:border-b-0">
                  <summary className="cursor-pointer text-sm font-semibold text-muted-foreground">{name}</summary>
                  <div className="mt-2 space-y-2">
                    {links.map((item) => (
                      <div key={item.id} className="flex items-center gap-1">
                        <EdgeButton connection={item} selected={selected.id === item.id} choose={() => setSelectedId(item.id)} />
                        <ConnectionInfoButton connection={item} />
                      </div>
                    ))}
                  </div>
                </details>
              );
            })}
          </section>
          <section className="rounded-xl border bg-card lg:sticky lg:top-4">
            <h2 className="border-b px-4 py-3 font-semibold">Selected connection</h2>
            <div className="space-y-3 p-4">
              <h3 className="text-lg font-semibold">{selected.from} → {selected.to}</h3>
              <StatusLabel status={selected.status} />
              <p className="text-sm">{selected.detail}</p>
              <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 border-t pt-3 text-sm">
                <dt className="text-muted-foreground">Check type</dt><dd className="text-right">{selected.kind}</dd>
                <dt className="text-muted-foreground">Last checked</dt><dd className="text-right">{timestamp(selected.checkedAt)}</dd>
                <dt className="text-muted-foreground">Last successful</dt><dd className="text-right">{timestamp(selected.lastSuccessAt)}</dd>
                <dt className="text-muted-foreground">Checks every</dt><dd className="text-right">{asInterval(selected.intervalSeconds)}</dd>
              </dl>
              {next && <p className="border-t pt-3 text-sm text-muted-foreground">{next.from} → {next.to} is healthy</p>}
            </div>
          </section>
        </div>
        {snapshot.feedPolls && <FeedPolls feeds={snapshot.feedPolls} open={selected.id === "feeds"} />}
        <section className="overflow-hidden rounded-xl border bg-card">
          <h2 className="border-b px-4 py-3 font-semibold">Connection details</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/35 text-muted-foreground"><tr>
                {["Connection", "Status", "Latency", "Refresh"].map((label) => <th key={label} scope="col" className="px-4 py-2 font-medium">{label}</th>)}
              </tr></thead>
              <tbody>
                {visible.map((item) => (
                  <tr key={item.id} className={`border-t ${selected.id === item.id ? "bg-primary/10" : ""}`}>
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-1">
                        <button type="button" aria-pressed={selected.id === item.id} className="text-left hover:underline" onClick={() => setSelectedId(item.id)}>
                          {item.from} → {item.to}<span className="ml-2 text-xs text-muted-foreground">{item.kind}</span>
                        </button>
                        <ConnectionInfoButton connection={item} />
                      </div>
                    </td>
                    <td className="px-4 py-2"><StatusLabel status={item.status} /></td>
                    <td className="whitespace-nowrap px-4 py-2">{item.latencyMs === null ? "—" : `${item.latencyMs} ms`}</td>
                    <td className="whitespace-nowrap px-4 py-2">{asInterval(item.intervalSeconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </> : <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">No connections match these filters.</p>}
    </main>
  );
}
