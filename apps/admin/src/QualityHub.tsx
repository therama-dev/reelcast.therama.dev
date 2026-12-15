import { useMutation, useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CheckCircle2, ExternalLink, RefreshCw, TriangleAlert } from "lucide-react";
import { useAdminSession } from "./AdminSession";
import { api } from "./queries";
import { coverage, percent, summary, type Hub, type Run, type Ticket } from "./quality";

const tabs = [
  "Overview",
  "Pipeline runs",
  "Test explorer",
  "Failure tickets",
  "Coverage",
  "Flaky tests",
  "Reports",
  "Settings",
];
const field = "rounded-lg border bg-background text-sm px-3 py-2 max-w-full";
const button =
  "rounded-lg border bg-card px-3 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50";
const muted = "text-sm text-muted-foreground";
const path = "v2/system/quality";
const when = (v: string | null) =>
  v ? new Date(v).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—";
function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-xl border bg-card p-4">
      <h2 className="mb-4 font-semibold">{title}</h2>
      {children}
    </section>
  );
}
function Table({ heads, rows }: { heads: string[]; rows: ReactNode[][] }) {
  if (!rows.length) return <p className={muted}>No matching records.</p>;
  return (
    <div className="max-h-[36rem] overflow-auto">
      <table className="w-full text-left text-sm">
        <thead className="sticky top-0 bg-card text-muted-foreground">
          <tr>
            {heads.map((h) => (
              <th key={h} className="whitespace-nowrap p-2 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-t">
              {row.map((value, j) => (
                <td key={j} className="max-w-96 min-w-20 break-words p-2">
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Status({ value }: { value: string }) {
  const ok = ["success", "Verified", "Closed", "passed"].includes(value);
  return (
    <span
      className={
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 text-xs " +
        (ok
          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
          : value === "failure" || value === "failed"
            ? "bg-red-500/15 text-red-500"
            : "bg-amber-500/15 text-amber-600")
      }
    >
      {ok ? <CheckCircle2 size={14} /> : <TriangleAlert size={14} />}
      {value}
    </span>
  );
}
function RunLink({ repo, run }: { repo: string; run: Pick<Run, "id" | "sha" | "attempt"> }) {
  return (
    <a
      className="inline-flex items-center gap-1 font-mono underline"
      href={"https://github.com/" + repo + "/actions/runs/" + run.id + "/attempts/" + run.attempt}
      target="_blank"
      rel="noreferrer"
    >
      {run.sha.slice(0, 8)} · {run.attempt}
      <ExternalLink size={12} />
    </a>
  );
}
function Runs({ data, runs }: { data: Hub; runs: Run[] }) {
  return (
    <Table
      heads={[
        "Commit · try",
        "Branch",
        "Result",
        "Jobs",
        "Passed / total",
        "Started",
        "Actor",
        "Trigger",
      ]}
      rows={runs.map((r) => [
        <RunLink repo={data.repo} run={r} />,
        r.branch,
        <>
          <Status value={r.status} />
          {r.problem && <p className="text-amber-600">{r.problem}</p>}
        </>,
        <details>
          <summary className="cursor-pointer">{r.jobs.length} jobs</summary>
          {r.jobs.map((j, i) => (
            <p key={i}>
              {j.name} · {j.status} {j.step}
            </p>
          ))}
        </details>,
        r.total ? r.passed + " / " + r.total : "—",
        when(r.started),
        r.actor,
        r.trigger,
      ])}
    />
  );
}
function TestHistory({ filters }: { filters: Record<string, string> }) {
  const [show, setShow] = useState(false);
  const results = useQuery({
    queryKey: ["quality-history", filters],
    enabled: show,
    queryFn: () =>
      api<
        (Pick<Run, "id" | "attempt" | "sha" | "started"> & {
          ms: number;
          outcome: string;
          evidence: string | null;
        })[]
      >(path + "/history?" + new URLSearchParams(filters)),
  });
  return (
    <details onToggle={(e) => setShow(e.currentTarget.open)}>
      <summary className="cursor-pointer">{filters.name}</summary>
      {results.isError
        ? "History unavailable"
        : results.data?.map((r) => (
            <div key={r.id + "-" + r.attempt} className="my-2 rounded-lg bg-muted p-2">
              <RunLink repo={filters.repo} run={r} /> <Status value={r.outcome} />
              <p>
                {when(r.started)} · {r.ms} ms
              </p>
              {r.evidence && <pre className="whitespace-pre-wrap text-xs">{r.evidence}</pre>}
            </div>
          ))}
    </details>
  );
}
function TicketCard({
  item,
  data,
  save,
  busy,
}: {
  item: Ticket;
  data: Hub;
  save: (body: object) => void;
  busy: boolean;
}) {
  return (
    <details className="border-t py-3">
      <summary className="cursor-pointer break-words">
        <span className="font-mono text-sm">OTT-{item.id.padStart(4, "0")}</span>　
        <Status value={item.state} />　{item.name}
        <p className={muted}>
          {item.priority} · {item.owner_name || "Unassigned"} · {item.category} / {item.suite} ·{" "}
          {item.branch} · {item.occurrences} occurrences · {item.streak}/2 passes
        </p>
      </summary>
      <div className="mt-4 space-y-3">
        <p className={muted}>
          First seen {when(item.first_seen)} · Last failed {when(item.last_seen)}
        </p>
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            save(Object.fromEntries(new FormData(e.currentTarget)));
          }}
        >
          <select aria-label="Status" name="state" className={field} defaultValue={item.state}>
            {data.states.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select
            aria-label="Priority"
            name="priority"
            className={field}
            defaultValue={item.priority}
          >
            {["High", "Normal", "Low"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <input
            name="owner"
            aria-label="Assignee"
            placeholder="Assignee"
            className={field}
            defaultValue={item.owner_name}
            maxLength={100}
          />
          <input
            name="comment"
            aria-label="Investigation note"
            placeholder="Investigation note"
            className={field + " grow"}
            maxLength={2000}
          />
          <button className={button} disabled={busy}>
            Save ticket
          </button>
        </form>
        {item.failures.map((f) => (
          <div key={f.id + "-" + f.attempt}>
            <RunLink repo={data.repo} run={f} /> · {when(f.finished)}
            <pre className="mt-1 max-h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-muted p-3 text-xs">
              {f.evidence || "See the workflow log for details."}
            </pre>
          </div>
        ))}
        {item.history?.map((h, i) => (
          <p key={i} className={muted}>
            {when(h.created)} · {h.actor} · {h.note}
          </p>
        ))}
      </div>
    </details>
  );
}

export function QualityHub() {
  const { csrf } = useAdminSession();
  const [repo, setRepo] = useState("");
  const [days, setDays] = useState("30");
  const [branch, setBranch] = useState("");
  const [tab, setTab] = useState("Overview");
  const [search, setSearch] = useState("");
  const query = useQuery({
    queryKey: ["quality", repo, days, branch],
    queryFn: () =>
      api<Hub>(path + "?" + new URLSearchParams({ ...(repo ? { repo } : {}), days, branch })),
    refetchInterval: 60000,
    retry: false,
  });
  const mutate = useMutation({
    mutationFn: ({ route, body }: { route: string; body: object }) =>
      api(path + route, {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify(body),
      }),
    onSuccess: () => query.refetch(),
  });
  const data = query.data;
  if (!data)
    return (
      <Panel title="Quality Hub">
        {query.isError ? (
          <button className={button} onClick={() => query.refetch()}>
            Unable to load. Retry
          </button>
        ) : (
          "Loading test results…"
        )}
      </Panel>
    );
  const recent = data.runs[0];
  const metrics = summary(data.trend);
  const open = data.tickets.filter((t) => !["Closed", "Verified"].includes(t.state));
  const match = (...values: string[]) =>
    values.join(" ").toLowerCase().includes(search.trim().toLowerCase());
  const trend = data.trend.map((d) => ({ ...d, success: Math.round((100 * d.passed) / d.total) }));
  const resolved = data.tickets.filter((t) => t.resolved);
  const mttr = resolved.length
    ? Math.round(
        resolved.reduce((n, t) => n + Date.parse(t.resolved!) - Date.parse(t.first_seen), 0) /
          60000 /
          resolved.length,
      ) + " min"
    : "—";
  return (
    <div className="min-w-0 space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Quality Hub</h1>
          <p className={muted}>GitHub Actions · Last sync {when(data.sync?.synced || null)}</p>
        </div>
        <div className="flex max-w-full flex-wrap gap-2">
          <select
            aria-label="Repository"
            className={field}
            value={data.repo}
            onChange={(e) => {
              setRepo(e.target.value);
              setBranch("");
              setSearch("");
              mutate.reset();
            }}
          >
            {data.repositories.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          <input
            className={field + " w-36"}
            placeholder="All branches"
            aria-label="Branch"
            key={data.repo}
            defaultValue={branch}
            onBlur={(e) => setBranch(e.target.value.trim())}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
          />
          <select
            aria-label="Date range"
            className={field}
            value={days}
            onChange={(e) => setDays(e.target.value)}
          >
            {[7, 30, 90, 365].map((n) => (
              <option key={n} value={n}>
                {n} days
              </option>
            ))}
          </select>
          <button className={button} aria-label="Refresh" onClick={() => query.refetch()}>
            <RefreshCw size={16} />
          </button>
        </div>
      </header>
      {(!data.settings.configured || data.sync?.error) && (
        <p role="alert" className="rounded-lg bg-amber-500/10 p-3">
          {data.sync?.error ||
            "GitHub collection is disabled. Configure credentials in the ingest service."}
        </p>
      )}
      <nav aria-label="Quality views" className="flex flex-wrap gap-1 border-b pb-2">
        {tabs.map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => {
              setTab(t);
              setSearch("");
              mutate.reset();
            }}
            className={
              "rounded-md px-3 py-2 text-sm font-medium " +
              (tab === t ? "bg-primary text-primary-foreground" : "hover:bg-muted")
            }
          >
            {t}
          </button>
        ))}
      </nav>
      {mutate.isError && <p role="alert">Could not save. Check the service and try again.</p>}
      {mutate.isSuccess && (
        <p role="status">
          {mutate.variables.route === "/sync" ? "Sync requested" : "Ticket saved"}
        </p>
      )}
      {tab === "Overview" ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ["Latest run", recent ? <Status value={recent.status} /> : "—"],
              ["Latest tests passed", recent?.total ? recent.passed + " / " + recent.total : "—"],
              ["Run success", metrics.success],
              ["Open tickets", open.length],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-xl border bg-card p-4">
                <p className={muted}>{label}</p>
                <div className="mt-2 text-2xl font-semibold">{value}</div>
              </div>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {["Success rate (%)", "Duration (seconds)"].map((title, i) => (
              <Panel key={title} title={title}>
                {trend.length ? (
                  <ResponsiveContainer width="100%" height={190}>
                    <BarChart data={trend}>
                      <CartesianGrid vertical={false} strokeOpacity={0.2} />
                      <XAxis dataKey="day" tickFormatter={(s) => s.slice(5)} fontSize={11} />
                      <YAxis width={40} domain={i ? [0, "auto"] : [0, 100]} fontSize={11} />
                      <Tooltip
                        contentStyle={{ background: "var(--card)", color: "var(--foreground)" }}
                      />
                      <Bar
                        dataKey={i ? "duration" : "success"}
                        name={i ? "Average" : "Success %"}
                        fill="#14b8a6"
                        maxBarSize={35}
                      />
                      {i === 1 && <Bar dataKey="p95" fill="#8496ee" maxBarSize={35} />}
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className={muted}>No completed runs.</p>
                )}
              </Panel>
            ))}
          </div>
          <p className={muted}>
            First attempt success {metrics.first} · Flaky tests{" "}
            {data.tests.filter((t) => t.flaky).length} · Mean resolution time {mttr}
          </p>
          <Panel title="Recent runs">
            <Runs data={data} runs={data.runs.slice(0, 5)} />
          </Panel>
          <Panel title="Open tickets">
            {open.length
              ? open.slice(0, 5).map((t) => (
                  <button
                    key={t.id}
                    className="block py-2 text-left underline"
                    onClick={() => {
                      setTab("Failure tickets");
                      setSearch("OTT-" + t.id.padStart(4, "0"));
                    }}
                  >
                    OTT-{t.id.padStart(4, "0")} · {t.name}
                  </button>
                ))
              : "No open tickets."}
          </Panel>
        </>
      ) : tab === "Settings" ? (
        <Panel title="Collection settings">
          <p className={muted}>
            Managed by the ingest service · reconciliation every 10 minutes · two passes to verify ·
            daily and Monday summaries at 09:00 IST
          </p>
          {Object.entries(data.settings).map(([k, v]) => (
            <p key={k} className="my-3 capitalize">
              {k} · {v ? "Enabled" : "Disabled"}
            </p>
          ))}
          <button
            className={button}
            disabled={!data.settings.configured || mutate.isPending}
            onClick={() => mutate.mutate({ route: "/sync", body: { repo: data.repo } })}
          >
            Sync now
          </button>
        </Panel>
      ) : (
        <>
          <input
            aria-label="Filter results"
            placeholder="Filter results…"
            className={field + " w-full"}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {tab === "Pipeline runs" && (
            <>
              <Panel title="Latest 500 runs">
                <Runs
                  data={data}
                  runs={data.runs.filter((r) =>
                    match(r.branch, r.sha, r.actor, r.status, r.workflow),
                  )}
                />
              </Panel>
              <Panel title="Push deliveries">
                <Table
                  heads={["Commit", "Branch", "Actor", "Received", "Pipeline"]}
                  rows={data.pushes
                    .filter((p) => match(p.sha, p.actor, p.branch))
                    .map((p) => [
                      p.sha.slice(0, 8),
                      p.branch,
                      p.actor,
                      when(p.received),
                      p.status || "Awaiting run",
                    ])}
                />
              </Panel>
            </>
          )}
          {tab === "Failure tickets" && (
            <Panel title="Failure tickets · all dates">
              {!data.tickets.length && "No tickets."}
              {data.tickets
                .filter((t) =>
                  match(t.name, t.state, t.owner_name, t.priority, "OTT-" + t.id.padStart(4, "0")),
                )
                .map((t) => (
                  <TicketCard
                    key={t.id + t.state + t.history?.length}
                    item={t}
                    data={data}
                    busy={mutate.isPending}
                    save={(body) => mutate.mutate({ route: "/tickets/" + t.id, body })}
                  />
                ))}
            </Panel>
          )}
          {(tab === "Test explorer" || tab === "Flaky tests") && (
            <Panel title={tab}>
              <Table
                heads={["Suite", "Test", "Runs", "Failures", "Average", "Slowest", "Flaky"]}
                rows={data.tests
                  .filter((t) => match(t.name, t.suite) && (tab === "Test explorer" || t.flaky))
                  .map((t) => [
                    t.suite,
                    <TestHistory
                      key={t.name}
                      filters={{ repo: data.repo, days, branch, suite: t.suite, name: t.name }}
                    />,
                    t.total,
                    t.failed,
                    t.ms + " ms",
                    t.slowest + " ms",
                    t.flaky ? "Yes" : "No",
                  ])}
              />
            </Panel>
          )}
          {tab === "Reports" && (
            <Panel title="Report archives">
              <Table
                heads={["Commit", "Report", "Started", "Download"]}
                rows={data.runs.flatMap((r) =>
                  (r.artifacts || [])
                    .filter((a) => match(r.sha, a.name))
                    .map((a) => [
                      <RunLink repo={data.repo} run={r} />,
                      a.name,
                      when(r.started),
                      a.available ? (
                        <a className="underline" href={"/api/" + path + "/reports/" + a.id}>
                          Download ZIP
                        </a>
                      ) : (
                        "Expired"
                      ),
                    ]),
                )}
              />
            </Panel>
          )}
          {tab === "Coverage" && (
            <Panel title="Coverage history by suite">
              {!data.coverage.length && "No LCOV reports in this window."}
              {data.coverage.map((c) => (
                <details key={c.run_id + c.attempt + c.name} className="border-t py-3">
                  <summary className="cursor-pointer">
                    {when(c.started)} · {c.name} · Lines {coverage(c.coverage, "lines")} · Branches{" "}
                    {coverage(c.coverage, "branches")} · Functions{" "}
                    {coverage(c.coverage, "functions")}
                  </summary>
                  <Table
                    heads={["File", "Lines", "Branches", "Functions"]}
                    rows={c.coverage
                      .filter((f) => match(f.file))
                      .map((f) => [
                        f.file,
                        ...[f.lines, f.branches, f.functions].map((v) => percent(v[0], v[1])),
                      ])}
                  />
                </details>
              ))}
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
