import { useState, type ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { BarChart, Bar, ResponsiveContainer, XAxis, YAxis, Tooltip, Legend } from "recharts";
import { Sparkles, ExternalLink } from "lucide-react";
import { api } from "./queries";
import { useAdminSession } from "./AdminSession";
import {
  type AiData,
  type Investigation,
  type Options,
  type Resolution,
  aiPath,
  hubPath,
  totals,
  download,
  feedback,
  pending,
  matchesInvestigation,
  ticketLabel,
} from "./quality-ai";

const field = "max-w-full rounded-lg border bg-background px-3 py-2 text-sm";
const button =
  "rounded-lg border bg-card px-3 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50";
const primary =
  "rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50";
const muted = "text-sm text-muted-foreground";
const row = "flex flex-wrap items-center gap-2";
const link = "text-primary underline underline-offset-4";
const date = (v: string) =>
  new Date(v).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
const nav = [
  ["", "Quality Hub"],
  ["/investigations", "AI investigations"],
  ["/knowledge", "Knowledge base"],
  ["/settings", "AI settings"],
];
type Send = (payload: Record<string, unknown>) => void;
function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 space-y-3 rounded-xl border bg-card p-4">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  );
}
export function AiNavigation() {
  return (
    <nav aria-label="Investigation pages" className={row}>
      {nav.map(([to, label]) => (
        <a key={label} className={button} href={hubPath + to}>
          {label}
        </a>
      ))}
    </nav>
  );
}
export function useAi(params: Record<string, string>, enabled = true) {
  return useQuery({
    queryKey: ["quality-ai", params],
    queryFn: () => api<AiData>(aiPath + "?" + new URLSearchParams(params)),
    enabled,
    retry: false,
    refetchInterval: (q) => (q.state.data?.items?.some(pending) ? 5000 : 60000),
  });
}
function Badge({ state }: { state: string }) {
  return (
    <span
      className={
        "inline-flex rounded-full px-2 py-1 text-xs font-medium " +
        (state === "completed"
          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
          : state === "failed"
            ? "bg-red-500/15 text-red-500"
            : "bg-amber-500/15 text-amber-600 dark:text-amber-400")
      }
    >
      {state}
    </span>
  );
}
export function AiLink({ item }: { item: Investigation }) {
  return (
    <a
      href={hubPath + "/investigations/" + item.id}
      className="inline-flex items-center gap-1 text-xs"
      title={item.analysis?.summary || item.reason || item.subject}
    >
      <Sparkles size={14} /> <Badge state={item.state} />
    </a>
  );
}
export function AiSummary({ data, compact = false }: { data: AiData; compact?: boolean }) {
  const m = totals(data.metrics);
  return (
    <Panel title="Gemini investigations">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Completed", m.completed],
          ["In progress", m.pending],
          ["Accuracy · " + m.reviewed + " reviewed", m.accuracy],
          ["Estimated cost", m.cost],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg bg-muted/60 p-3">
            <p className={muted}>{k}</p>
            <strong className="text-xl">{v}</strong>
          </div>
        ))}
      </div>
      <p className={muted}>
        {data.options.enabled ? "Enabled" : "Disabled"} · {data.options.model} ·{" "}
        {Math.max(0, data.options.dailyLimit - data.used)} of {data.options.dailyLimit} Gemini tasks
        remaining today (UTC, both repos) · {m.failed} unsuccessful · {m.limited} quota limited
      </p>
      {!compact && (
        <>
          <p className={muted}>
            {m.inputs.toLocaleString()} input tokens · {m.outputs.toLocaleString()} output tokens ·
            Estimates use the configured rates for the selected model.
          </p>
          <a
            className={link}
            href="/v2/operations/ai-reliability?provider=gemini&pipeline=quality_investigation"
          >
            Request errors and retries ↗
          </a>
          {!!data.metrics.length && (
            <>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={data.metrics}>
                  <XAxis dataKey="day" fontSize={11} />
                  <YAxis width={34} allowDecimals={false} />
                  <Tooltip contentStyle={{ background: "var(--card)" }} />
                  <Legend />
                  <Bar dataKey="completed" fill="#14b8a6" maxBarSize={28} />
                  <Bar dataKey="failed" fill="#e98b62" maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
              <details>
                <summary className="cursor-pointer">Daily usage by repository</summary>
                <div className="max-h-64 overflow-auto">
                  <table className="w-full whitespace-nowrap text-left text-sm">
                    <thead>
                      <tr>
                        {[
                          "Day (UTC)",
                          "Repository",
                          "Total",
                          "Input",
                          "Output",
                          "Avg seconds",
                          "Cost USD",
                        ].map((h) => (
                          <th className="p-2" key={h}>
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.metrics.map((d) => (
                        <tr key={d.day + d.repo}>
                          {[
                            d.day,
                            d.repo,
                            d.total,
                            d.inputs,
                            d.outputs,
                            d.duration ?? "—",
                            d.cost ?? "—",
                          ].map((v, i) => (
                            <td key={i} className="p-2">
                              {v}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          )}
        </>
      )}
    </Panel>
  );
}

const toggles = {
  enabled: "Enable Gemini for both repositories",
  automatic: "Automatically investigate new CI results",
  test: "Test failures",
  build: "Build and infrastructure failures",
  flaky: "Flaky tests",
  coverage: "Coverage drops",
  history: "Match previous verified resolutions",
  notifications: "Send investigation notifications through subscriptions",
};
function Settings({ data, send, busy }: { data: AiData; send: Send; busy: boolean }) {
  const [options, set] = useState<Options>(data.options);
  const nums = {
    dailyLimit: "Daily Gemini task limit (0–1000)",
    retries: "Retries (0–3)",
    retention: "Retention in days (7–730)",
    inputPrice: "USD per million input tokens",
    outputPrice: "USD per million output tokens",
  };
  return (
    <Panel title="Google Gemini">
      <p>
        {data.configured ? "Server key configured" : "Server key missing"} · Secret redaction always
        enabled
      </p>
      <p className={muted}>
        When enabled, Gemini receives bounded, redacted test failures, log excerpts, selected
        changed lines and matched resolutions. Review your data sharing policy before enabling.
        Settings apply to both repositories.
      </p>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          send({ action: "settings", options });
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {(Object.keys(toggles) as (keyof typeof toggles)[]).map((k) => (
            <label className={row} key={k}>
              <input
                type="checkbox"
                checked={options[k]}
                onChange={(e) => set({ ...options, [k]: e.target.checked })}
              />
              {toggles[k]}
            </label>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1">
            Gemini model
            <select
              className={field}
              value={options.model}
              onChange={(e) =>
                set({ ...options, model: e.target.value, inputPrice: null, outputPrice: null })
              }
            >
              {data.models.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          {(Object.keys(nums) as (keyof typeof nums)[]).map((k) => (
            <label key={k} className="grid gap-1">
              {nums[k]}
              <input
                className={field}
                type="number"
                min={k === "retention" ? 7 : 0}
                max={
                  k === "dailyLimit" ? 1000 : k === "retries" ? 3 : k === "retention" ? 730 : 10000
                }
                step={k.endsWith("Price") ? "any" : 1}
                required={!k.endsWith("Price")}
                placeholder="Unpriced"
                value={options[k] ?? ""}
                onChange={(e) =>
                  set({ ...options, [k]: e.target.value === "" ? null : Number(e.target.value) })
                }
              />
            </label>
          ))}
        </div>
        <div className={row}>
          <button disabled={busy} className={primary}>
            Save AI settings
          </button>
          <a className={link} href="/v2/system/subscriptions">
            Manage Slack and Telegram subscriptions
          </a>
        </div>
      </form>
    </Panel>
  );
}
function Copy({ text, label }: { text: string; label: string }) {
  const [status, set] = useState("");
  return (
    <button
      className={button}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          set("Copied");
        } catch {
          set("Select text to copy");
        }
      }}
    >
      {status || label}
    </button>
  );
}
function Diff({ text }: { text: string }) {
  return (
    <pre className="max-h-80 overflow-auto rounded-lg bg-muted p-3 text-xs">
      {text.split("\n").map((l, i) => (
        <span
          key={i}
          className={
            "block " +
            (l.startsWith("+")
              ? "text-emerald-600 dark:text-emerald-400"
              : l.startsWith("-")
                ? "text-red-500"
                : "")
          }
        >
          {l || " "}
        </span>
      ))}
    </pre>
  );
}
function Analysis({ item, send, busy }: { item: Investigation; send: Send; busy: boolean }) {
  const a = item.analysis,
    e = item.evidence;
  const [filter, setFilter] = useState("");
  const github = "https://github.com/" + item.repo;
  return (
    <div className="space-y-4">
      <Panel title={"Investigation #" + item.id}>
        <div className={row}>
          <Badge state={item.state} />
          {item.model || "Gemini"} · {item.tries} attempts · {date(item.created)}
        </div>
        <div className={row}>
          <a
            className={link}
            href={github + "/actions/runs/" + item.run_id + "/attempts/" + item.attempt}
          >
            Workflow run ↗
          </a>
          <a className={link} href={github + "/commit/" + item.sha}>
            Run commit {item.sha.slice(0, 8)}
          </a>
          {item.ticket && (
            <a className={link} href={hubPath + "/tickets/" + item.ticket}>
              {ticketLabel(item.ticket)}
            </a>
          )}
        </div>
        {pending(item) && <p role="status">Waiting for analysis. Updates every five seconds.</p>}
        {item.reason && <p className="text-amber-600">{item.reason}</p>}
        {a && (
          <>
            <h3 className="text-lg font-semibold">{a.summary}</h3>
            <p>
              {a.category} · {a.confidence} confidence
            </p>
            <h3 className="font-semibold">Probable cause</h3>
            <p>{a.cause}</p>
            <p className={muted}>{a.reasoning}</p>
            {a.files.map((f) => (
              <a
                key={f.path + f.line}
                className={"block break-all " + link}
                href={github + "/blob/" + item.sha + "/" + f.path + (f.line ? "#L" + f.line : "")}
              >
                {f.path}
                {f.line ? " · line " + f.line : ""} ↗
              </a>
            ))}
            <h3 className="font-semibold">Recommended resolution</h3>
            <p className="whitespace-pre-wrap">{a.fix}</p>
            <div className={row}>
              <Copy label="Copy fix" text={a.fix} />
              <Copy
                label="Copy analysis"
                text={[a.summary, a.cause, a.reasoning, a.fix].join("\n\n")}
              />
            </div>
            {a.patch && (
              <details>
                <summary className="cursor-pointer">Suggested diff · review before use</summary>
                <Diff text={a.patch} />
                <button
                  className={button}
                  onClick={() => download(a.patch, "suggestion-" + item.id + ".diff")}
                >
                  Download patch
                </button>
              </details>
            )}
            <p className={muted}>
              {item.input_tokens} input · {item.output_tokens} output · Estimated cost{" "}
              {item.cost_usd == null ? "unavailable" : "$" + item.cost_usd}
            </p>
            <div className={row}>
              Developer feedback{" "}
              {["Accurate", "Inaccurate"].map((v, i) => (
                <button
                  className={feedback(item) === v ? primary : button}
                  disabled={busy}
                  aria-pressed={feedback(item) === v}
                  key={v}
                  onClick={() =>
                    send({ action: "feedback", investigation: item.id, accurate: i === 0 })
                  }
                >
                  {v}
                </button>
              ))}
            </div>
          </>
        )}
        {e && (
          <>
            <h3 className="font-semibold">Local checks</h3>
            <p>{e.hint}</p>
            <code className="break-all">{e.command}</code>{" "}
            <Copy text={e.command} label="Copy command" />
          </>
        )}
        <div className={row}>
          {!pending(item) && (
            <button
              className={primary}
              disabled={busy}
              onClick={() => send({ action: "retry", investigation: item.id })}
            >
              {a ? "Reinvestigate" : "Retry analysis"}
            </button>
          )}
          <button
            className={button}
            onClick={() =>
              download(JSON.stringify(item, null, 2), "investigation-" + item.id + ".json")
            }
          >
            Download report
          </button>
        </div>
      </Panel>
      {e && (
        <Panel title="Evidence">
          <input
            aria-label="Search evidence"
            className={field}
            placeholder="Search redacted logs"
            value={filter}
            onChange={(ev) => setFilter(ev.target.value)}
          />
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-3 text-xs">
            {[e.text, e.log]
              .join("\n")
              .split("\n")
              .filter((l) => l.toLowerCase().includes(filter.toLowerCase()))
              .join("\n") || "No matching lines."}
          </pre>
          {e.files.map((f) => (
            <details key={f.path}>
              <summary className="cursor-pointer break-all">{f.path}</summary>
              <Diff text={f.diff} />
            </details>
          ))}
          {e.similar.map((s) => (
            <div key={s.id}>
              <a className={link} href={hubPath + "/tickets/" + s.id}>
                {ticketLabel(s.id)} · {s.name}
              </a>
              <p>{s.cause}</p>
              <p>{s.fix}</p>
            </div>
          ))}
        </Panel>
      )}
    </div>
  );
}
function ResolutionForm({
  ticket,
  previous,
  send,
  busy,
}: {
  ticket: string;
  previous: Resolution | undefined;
  send: Send;
  busy: boolean;
}) {
  return (
    <Panel title="Record resolution">
      <p className={muted}>
        Only verified or closed tickets are used to suggest fixes on later investigations.
      </p>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          send({
            action: "resolution",
            ticket,
            ...Object.fromEntries(new FormData(e.currentTarget)),
          });
        }}
      >
        <label className="grid gap-1">
          Confirmed cause
          <textarea
            className={field}
            name="cause"
            defaultValue={previous?.cause}
            maxLength={1000}
            required
          />
        </label>
        <label className="grid gap-1">
          Actual fix
          <textarea
            className={field}
            name="fix"
            defaultValue={previous?.fix}
            maxLength={2500}
            required
          />
        </label>
        <label className="grid gap-1">
          Fix commit (optional)
          <input
            className={field}
            name="commit"
            pattern="[a-f0-9]{7,40}"
            defaultValue={previous?.commit_sha || ""}
          />
        </label>
        <button className={button} disabled={busy}>
          Save resolution
        </button>
      </form>
    </Panel>
  );
}

function History({ items }: { items: Investigation[] }) {
  const [query, set] = useState("");
  const [filters, change] = useState<Record<string, string>>({});
  const fields: Record<string, (i: Investigation) => string> = {
    Category: (i) => i.analysis?.category || i.kind,
    Confidence: (i) => i.analysis?.confidence || "Unknown",
    Status: (i) => i.state,
    Feedback: feedback,
  };
  const filtered = items.filter(
    (i) =>
      matchesInvestigation(i, query) &&
      Object.entries(fields).every(([name, value]) => !filters[name] || value(i) === filters[name]),
  );
  return (
    <Panel title="Investigation history">
      <div className={row}>
        <input
          className={field}
          aria-label="Search investigations"
          placeholder="Ticket, branch or commit"
          value={query}
          onChange={(e) => set(e.target.value)}
        />
        {Object.entries(fields).map(([name, value]) => (
          <select
            key={name}
            aria-label={name}
            value={filters[name] || ""}
            className={field}
            onChange={(e) => change({ ...filters, [name]: e.target.value })}
          >
            <option value="">{name}</option>
            {[...new Set(items.map(value))].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ))}
      </div>
      <p className={muted}>{filtered.length} matching · most recent 200</p>
      {filtered.map((i) => (
        <article key={i.id} className="space-y-2 border-t py-3">
          <div className={row}>
            <Badge state={i.state} />
            <a className={link} href={hubPath + "/investigations/" + i.id}>
              #{i.id} · {i.subject}
            </a>
            {i.ticket && (
              <a className={link} href={hubPath + "/tickets/" + i.ticket}>
                {ticketLabel(i.ticket)}
              </a>
            )}
          </div>
          <p>{i.analysis?.summary || i.reason}</p>
          <p className={muted}>
            {i.repo} · {i.branch} · {date(i.created)} · {i.analysis?.category || i.kind} ·{" "}
            {i.analysis?.confidence || "Unknown"} confidence · {feedback(i)}
          </p>
        </article>
      ))}
    </Panel>
  );
}
function Knowledge({ items }: { items: Resolution[] }) {
  const [q, set] = useState("");
  const matches = items.filter((k) =>
    [k.name, k.cause, k.fix, k.commit_sha, k.repo, ticketLabel(k.ticket)]
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  return (
    <Panel title="Recorded resolutions">
      <input
        aria-label="Find resolution"
        className={field}
        placeholder="Search known fixes"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      {!matches.length && <p>No matching resolutions.</p>}
      {matches.map((k) => (
        <article className="space-y-2 border-t py-3" key={k.ticket}>
          <a className={link} href={hubPath + "/tickets/" + k.ticket}>
            {ticketLabel(k.ticket)} · {k.name}
          </a>
          <p className={muted}>
            {k.repo} · {k.state} · {k.occurrences} occurrences · Last seen {date(k.last_seen)} ·{" "}
            {feedback(k)}
          </p>
          <p>{k.cause}</p>
          <p className="whitespace-pre-wrap">{k.fix}</p>
          {k.commit_sha && (
            <a className={link} href={"https://github.com/" + k.repo + "/commit/" + k.commit_sha}>
              Fix commit {k.commit_sha.slice(0, 8)} ↗
            </a>
          )}
          {k.related.map((id) => (
            <a className={"ml-2 " + link} key={id} href={hubPath + "/tickets/" + id}>
              {ticketLabel(id)}
            </a>
          ))}
        </article>
      ))}
    </Panel>
  );
}
export function QualityAI() {
  const { csrf } = useAdminSession();
  const client = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [view, id] = pathname.slice(hubPath.length + 1).split("/");
  const [repo, setRepo] = useState("");
  const [days, setDays] = useState("30");
  const params: Record<string, string> = id
    ? { [view === "tickets" ? "ticket" : "investigation"]: id }
    : repo
      ? { repo, days }
      : { days };
  const query = useAi(params);
  const data = query.data;
  const [compare, select] = useState("");
  const action = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api<{ id?: string }>(aiPath, {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify(body),
      }),
    onSuccess: async (res) => {
      await client.invalidateQueries({ queryKey: ["quality-ai"] });
      if (res.id) location.assign(hubPath + "/investigations/" + res.id);
    },
  });
  if (!data?.options)
    return (
      <main className="p-6">
        <AiNavigation />
        <p className="my-4">
          {query.isPending ? "Loading investigation data…" : "Investigation unavailable."}
        </p>
        <button className={button} onClick={() => query.refetch()}>
          Retry
        </button>
      </main>
    );
  const current = data.items[0],
    ticket = data.ticket;
  const other = data.items.find((i) => i.id === compare);
  const send = (payload: Record<string, unknown>) => action.mutate(payload);
  const busy = action.isPending;
  return (
    <main className="mx-auto max-w-screen-xl space-y-5 break-words px-4 py-6 sm:px-6">
      <AiNavigation />
      <div className={row}>
        <Sparkles className="text-primary" size={20} />
        <h1 className="font-display text-2xl font-bold">
          {ticket
            ? ticketLabel(ticket.id) + " · " + ticket.name
            : id
              ? "Investigation #" + id
              : view === "settings"
                ? "AI settings"
                : view === "knowledge"
                  ? "Knowledge base"
                  : "AI investigations"}
        </h1>
      </div>
      {action.isError && (
        <p className="text-red-500" role="alert">
          {action.error.message}
        </p>
      )}
      {action.isSuccess && (
        <p className="text-emerald-600" role="status">
          Saved
        </p>
      )}
      {!id && view !== "settings" && (
        <div className={row}>
          <select
            aria-label="Repository"
            className={field}
            value={repo}
            onChange={(e) => setRepo(e.target.value)}
          >
            <option value="">All repositories</option>
            {data.repositories.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          {view !== "knowledge" && (
            <select
              aria-label="Days"
              className={field}
              value={days}
              onChange={(e) => setDays(e.target.value)}
            >
              {[7, 30, 90, 365].map((n) => (
                <option value={n} key={n}>
                  {n} days
                </option>
              ))}
            </select>
          )}
        </div>
      )}
      {view === "settings" ? (
        <Settings data={data} send={send} busy={busy} />
      ) : view === "knowledge" ? (
        <Knowledge items={data.knowledge} />
      ) : !id ? (
        <>
          <AiSummary data={data} />
          <History items={data.items} />
        </>
      ) : (
        <>
          {!data.options.enabled && (
            <p>
              Analysis is disabled.{" "}
              <a className={link} href={hubPath + "/settings"}>
                Review AI settings
              </a>
            </p>
          )}
          {ticket && (
            <div className={row}>
              <Badge state={ticket.state} />
              <span>
                {ticket.repo} · {ticket.branch} · {ticket.priority} ·{" "}
                {ticket.owner_name || "Unassigned"} · {ticket.streak}/2 verification passes
              </span>
              <button
                className={primary}
                disabled={busy || !data.options.enabled || (!!current && pending(current))}
                onClick={() => send({ action: "investigate", ticket: ticket.id })}
              >
                Investigate latest failure
              </button>
            </div>
          )}
          {current && data.items.length > 1 && (
            <select
              className={field}
              aria-label="Compare investigation"
              value={compare}
              onChange={(e) => select(e.target.value)}
            >
              <option value="">Compare with previous analysis</option>
              {data.items.slice(1).map((i) => (
                <option key={i.id} value={i.id}>
                  #{i.id} · {date(i.created)} · {i.state}
                </option>
              ))}
            </select>
          )}
          {current && (
            <div className={other ? "grid gap-4 lg:grid-cols-2" : ""}>
              <Analysis
                key={current.id}
                item={current}
                send={send}
                busy={busy || !data.options.enabled}
              />
              {other && (
                <Analysis
                  key={other.id}
                  item={other}
                  send={send}
                  busy={busy || !data.options.enabled}
                />
              )}
            </div>
          )}
          {ticket && (
            <>
              <Panel title="Failure and verification history">
                {ticket.failures?.map((f) => (
                  <details key={f.id + f.attempt}>
                    <summary className="cursor-pointer">
                      {date(f.finished)} · {f.sha.slice(0, 8)}
                    </summary>
                    <pre className="whitespace-pre-wrap text-xs">{f.evidence}</pre>
                    <a
                      className={link}
                      href={"https://github.com/" + ticket.repo + "/actions/runs/" + f.id}
                    >
                      GitHub run <ExternalLink size={12} className="inline" />
                    </a>
                  </details>
                ))}
                {ticket.history?.map((h, i) => (
                  <p key={i} className={muted}>
                    {date(h.created)} · {h.actor} · {h.note}
                  </p>
                ))}
              </Panel>
              <ResolutionForm
                ticket={ticket.id}
                previous={data.knowledge[0]}
                send={send}
                busy={busy}
              />
            </>
          )}
        </>
      )}
    </main>
  );
}
