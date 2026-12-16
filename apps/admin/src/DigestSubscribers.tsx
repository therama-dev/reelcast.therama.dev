import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAdminSession } from "./AdminSession";
import {
  EVENT_LABEL,
  FREQUENCIES,
  LEAVE_REASON_LABEL,
  STATUSES,
  STATUS_TONE,
  ageLabel,
  cadenceList,
  dayLabel,
  istLabel,
  percentOf,
  titleCase,
  type DigestFrequency,
  type DigestSummary,
  type EditionDetail,
  type EditionRow,
  type EmailKind,
  type EmailLogRow,
  type Paged,
  type RenderedEmail,
  type SubscriberDetail,
  type SubscriberRow,
} from "./digest-types";
import { api } from "./queries";

type Tab = "overview" | "subscribers" | "editions" | "preview" | "emails";
type PreviewSource =
  | { kind: "next"; frequency: DigestFrequency }
  | { kind: "confirm" }
  | { kind: "edition"; id: string };

const TABS: ReadonlyArray<{ id: Tab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "subscribers", label: "Subscribers" },
  { id: "editions", label: "Editions" },
  { id: "preview", label: "Preview" },
  { id: "emails", label: "Email log" },
];
const PAGE = 25;
const REFRESH_MS = 60_000;
const select = "h-9 rounded-md border border-input bg-background px-2 text-sm";
const card = "rounded-lg border bg-card p-4";

function Chip({ value, label }: { value: string; label?: string }) {
  return (
    <span
      className={
        "inline-flex rounded-full px-2 py-0.5 text-xs font-semibold " +
        (STATUS_TONE[value] ?? "bg-muted text-muted-foreground")
      }
    >
      {label ?? titleCase(value)}
    </span>
  );
}

function Pager({
  total,
  offset,
  onChange,
}: {
  total: number;
  offset: number;
  onChange: (offset: number) => void;
}) {
  const end = Math.min(total, offset + PAGE);
  return (
    <div className="flex items-center justify-between gap-2 border-t px-3 py-2 text-xs text-muted-foreground">
      <span>{total ? `Showing ${offset + 1}–${end} of ${total}` : "No rows"}</span>
      <span className="flex gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={offset === 0}
          onClick={() => onChange(Math.max(0, offset - PAGE))}
        >
          Previous
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={end >= total}
          onClick={() => onChange(offset + PAGE)}
        >
          Next
        </Button>
      </span>
    </div>
  );
}

function Problem({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p
      role="alert"
      className="rounded-md border border-destructive/40 p-3 text-sm text-destructive"
    >
      {(error as Error).message || "Request failed"}
    </p>
  );
}

export function DigestSubscribers() {
  const { csrf } = useAdminSession();
  const client = useQueryClient();
  const [tab, setTab] = useState<Tab>("overview");
  const [source, setSource] = useState<PreviewSource>({ kind: "next", frequency: "daily" });
  const [confirmingPause, setConfirmingPause] = useState(false);

  const summary = useQuery({
    queryKey: ["admin", "digests", "summary"],
    queryFn: () =>
      api<{ data: DigestSummary }>("v2/digests/admin/summary?days=30").then((r) => r.data),
    refetchInterval: REFRESH_MS,
  });

  const pause = useMutation({
    mutationFn: (sendPaused: boolean) =>
      api<{ data: { sendPaused: boolean } }>("v2/digests/settings/pause", {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ sendPaused }),
      }),
    onSuccess: () => {
      setConfirmingPause(false);
      return client.invalidateQueries({ queryKey: ["admin", "digests", "summary"] });
    },
  });

  const s = summary.data;
  const paused = s?.sending.paused ?? true;
  const openEdition = (id: string) => {
    setSource({ kind: "edition", id });
    setTab("preview");
  };

  return (
    <div className="grid min-w-0 gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">Analytics / Digest subscribers</p>
          <h1 className="font-display text-2xl font-semibold">Email digest</h1>
          <p className="text-sm text-muted-foreground">
            Subscribers, editions, email previews and sending controls.
          </p>
        </div>
        {s && (
          <div className="flex flex-wrap items-center gap-2">
            <Chip
              value={paused ? "pending" : "active"}
              label={paused ? "Sending paused" : "Sending live"}
            />
            <Button
              size="sm"
              onClick={() => setConfirmingPause(true)}
              disabled={s.sending.forcedByEnv && paused}
              title={
                s.sending.forcedByEnv && paused
                  ? "DIGEST_SEND_PAUSED=true on the server keeps sending paused"
                  : undefined
              }
            >
              {paused ? "Resume sending" : "Pause sending"}
            </Button>
          </div>
        )}
      </header>

      {s?.sending.forcedByEnv && (
        <p className="text-xs text-muted-foreground">
          The server's DIGEST_SEND_PAUSED setting keeps sending paused; the switch here cannot
          override it.
        </p>
      )}
      {s && !s.sending.schedulerEnabled && (
        <p className="text-xs text-muted-foreground">
          The digest scheduler is off (DIGEST_ENABLED=false): no editions, deliveries or reminders
          run.
        </p>
      )}

      {confirmingPause && (
        <div
          role="alertdialog"
          aria-label="Confirm sending change"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/60 bg-amber-500/10 p-3"
        >
          <span className="text-sm">
            {paused
              ? "Resume sending? Queued and future digests will go out to active subscribers."
              : "Pause sending? Nothing more goes out until you resume. Queued emails wait."}
          </span>
          <span className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setConfirmingPause(false)}>
              Cancel
            </Button>
            <Button size="sm" disabled={pause.isPending} onClick={() => pause.mutate(!paused)}>
              {paused ? "Yes, resume sending" : "Yes, pause sending"}
            </Button>
          </span>
        </div>
      )}
      <Problem error={pause.error} />

      {s && (
        <div className={card + " grid gap-3 sm:grid-cols-3"}>
          <Fact
            label="Next send"
            value={`${istLabel(s.sending.next.sendAt)} · ${titleCase(s.sending.next.frequency)}`}
          />
          <Fact
            label="Last edition"
            value={
              s.lastEdition
                ? `${titleCase(s.lastEdition.frequency)} · ${dayLabel(s.lastEdition.windowEnd)} · ${s.lastEdition.status}`
                : "None yet"
            }
          />
          <Fact
            label="Cadence rule"
            value="Month end monthly · Saturday weekly · else daily (21:00 UTC)"
          />
        </div>
      )}

      <nav aria-label="Digest sections" className="flex flex-wrap gap-1 border-b">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-current={tab === t.id ? "page" : undefined}
            onClick={() => setTab(t.id)}
            className={
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium " +
              (tab === t.id
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground")
            }
          >
            {t.label}
          </button>
        ))}
      </nav>

      <Problem error={summary.error} />
      {tab === "overview" && s && <Overview s={s} />}
      {tab === "overview" && summary.isLoading && (
        <p className="text-sm text-muted-foreground">Loading…</p>
      )}
      {tab === "subscribers" && <Subscribers />}
      {tab === "editions" && <Editions onPreview={openEdition} />}
      {tab === "preview" && <Preview source={source} onSource={setSource} />}
      {tab === "emails" && <EmailLog />}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm font-semibold">{value}</span>
    </div>
  );
}

function Tile({ label, value, note }: { label: string; value: number | string; note?: string }) {
  return (
    <div className={card + " grid gap-1"}>
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-2xl font-bold tabular-nums">{value}</span>
      {note && <span className="text-xs text-muted-foreground">{note}</span>}
    </div>
  );
}

function Overview({ s }: { s: DigestSummary }) {
  const activeTotal = Math.max(1, s.byStatus.active);
  const peak = Math.max(1, ...s.trend.map((d) => Math.max(d.signups, d.confirmed)));
  const totals = s.trend.reduce(
    (a, d) => ({
      unsubscribed: a.unsubscribed + d.unsubscribed,
      suppressed: a.suppressed + d.suppressed,
    }),
    { unsubscribed: 0, suppressed: 0 },
  );
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Tile label="Total" value={s.total} />
        <Tile label="Active" value={s.byStatus.active} note="confirmed" />
        <Tile label="Pending" value={s.byStatus.pending} note="awaiting confirmation" />
        <Tile label="Unsubscribed" value={s.byStatus.unsubscribed} />
        <Tile label="Suppressed" value={s.byStatus.suppressed} note="bounce or complaint" />
      </div>

      <section className={card + " grid gap-3"} aria-labelledby="digest-funnel">
        <h2 id="digest-funnel" className="text-sm font-semibold">
          Confirmation funnel, last {s.days} days
        </h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Tile label="Signups" value={s.funnel.signups} />
          <Tile
            label="Confirm emails sent"
            value={s.funnel.confirmSent}
            note={s.funnel.confirmFailed ? `${s.funnel.confirmFailed} failed` : undefined}
          />
          <Tile label="Reminders sent" value={s.funnel.remindersSent} />
          <Tile
            label="Confirmed"
            value={s.funnel.confirmed}
            note={`${percentOf(s.funnel.confirmed, s.funnel.signups)} of signups`}
          />
          <Tile
            label="Still pending"
            value={s.funnel.pending}
            note={s.funnel.pending ? `oldest ${ageLabel(s.funnel.oldestPendingAt)}` : undefined}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Confirmation and reminder emails are counted from the day logging was deployed.
        </p>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <section className={card + " grid content-start gap-3"} aria-labelledby="digest-cadence">
          <h2 id="digest-cadence" className="text-sm font-semibold">
            Active subscribers by cadence
          </h2>
          <p className="text-xs text-muted-foreground">A subscriber can pick several cadences.</p>
          {FREQUENCIES.map((f) => (
            <div key={f} className="grid gap-1">
              <div className="flex justify-between text-sm">
                <span className="font-medium">{titleCase(f)}</span>
                <span className="tabular-nums">{s.activeByFrequency[f]}</span>
              </div>
              <div className="h-2 rounded bg-muted">
                <div
                  className="h-2 rounded bg-primary"
                  style={{ width: `${(s.activeByFrequency[f] / activeTotal) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </section>
        <section className={card + " grid gap-3"} aria-labelledby="digest-trend">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="digest-trend" className="text-sm font-semibold">
              Signups and confirmations per day (UTC)
            </h2>
            <span className="flex gap-3 text-xs text-muted-foreground">
              <span>
                <span className="mr-1 inline-block size-2.5 rounded-sm bg-muted-foreground/40" />
                Signups
              </span>
              <span>
                <span className="mr-1 inline-block size-2.5 rounded-sm bg-primary" />
                Confirmed
              </span>
            </span>
          </div>
          <div
            className="flex h-32 items-end gap-1 border-b"
            role="img"
            aria-label={`Signups and confirmations over ${s.days} days`}
          >
            {s.trend.map((d) => (
              <div
                key={d.day}
                className="flex h-full flex-1 items-end gap-px"
                title={`${dayLabel(d.day)}: ${d.signups} signups, ${d.confirmed} confirmed`}
              >
                <div
                  className="flex-1 rounded-t-sm bg-muted-foreground/40"
                  style={{ height: `${(d.signups / peak) * 100}%` }}
                />
                <div
                  className="flex-1 rounded-t-sm bg-primary"
                  style={{ height: `${(d.confirmed / peak) * 100}%` }}
                />
              </div>
            ))}
          </div>
          {s.trend.length > 0 && (
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{dayLabel(s.trend[0].day)}</span>
              <span>{dayLabel(s.trend[s.trend.length - 1].day)}</span>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Unsubscribes {totals.unsubscribed} · Suppressed {totals.suppressed} in this period.
          </p>
        </section>
      </div>
    </div>
  );
}

function Subscribers() {
  const [status, setStatus] = useState("");
  const [frequency, setFrequency] = useState("");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);

  const params = new URLSearchParams({ limit: String(PAGE), offset: String(offset) });
  if (status) params.set("status", status);
  if (frequency) params.set("frequency", frequency);
  if (search) params.set("q", search);
  const list = useQuery({
    queryKey: ["admin", "digests", "subscribers", params.toString()],
    queryFn: () => api<Paged<SubscriberRow>>("v2/digests/admin/subscribers?" + params.toString()),
    placeholderData: keepPreviousData,
  });
  const detail = useQuery({
    queryKey: ["admin", "digests", "subscriber", selected],
    queryFn: () =>
      api<{ data: SubscriberDetail }>("v2/digests/admin/subscribers/" + selected).then(
        (r) => r.data,
      ),
    enabled: !!selected,
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setOffset(0);
    setSearch(q.trim());
  };

  return (
    <div className="grid gap-3">
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-xs text-muted-foreground">
          Status
          <select
            aria-label="Status"
            className={select}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setOffset(0);
            }}
          >
            <option value="">All</option>
            {STATUSES.map((v) => (
              <option key={v} value={v}>
                {titleCase(v)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          Cadence
          <select
            aria-label="Cadence"
            className={select}
            value={frequency}
            onChange={(e) => {
              setFrequency(e.target.value);
              setOffset(0);
            }}
          >
            <option value="">All</option>
            {FREQUENCIES.map((v) => (
              <option key={v} value={v}>
                {titleCase(v)}
              </option>
            ))}
          </select>
        </label>
        <label
          className="grid flex-1 gap-1 text-xs text-muted-foreground"
          style={{ minWidth: 220 }}
        >
          Search email
          <Input
            type="search"
            aria-label="Search email"
            placeholder="Part of an email"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>
      <Problem error={list.error} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full min-w-[640px] text-sm" aria-label="Digest subscribers">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th className="p-2">Email</th>
                <th className="p-2">Status</th>
                <th className="p-2">Cadences</th>
                <th className="p-2">Signed up</th>
                <th className="p-2">Last sent</th>
                <th className="p-2 text-right">Sent</th>
              </tr>
            </thead>
            <tbody>
              {list.data?.data.map((r) => (
                <tr key={r.id} className={"border-t " + (selected === r.id ? "bg-muted/60" : "")}>
                  <td className="p-2">
                    <button
                      type="button"
                      className="font-medium underline-offset-2 hover:underline"
                      onClick={() => setSelected(r.id)}
                    >
                      {r.email}
                    </button>
                  </td>
                  <td className="p-2">
                    <Chip value={r.status} />
                  </td>
                  <td className="p-2">{cadenceList(r.frequencies)}</td>
                  <td className="p-2">{istLabel(r.createdAt)}</td>
                  <td className="p-2">{istLabel(r.lastSentAt)}</td>
                  <td className="p-2 text-right tabular-nums">{r.sentCount}</td>
                </tr>
              ))}
              {list.data && list.data.data.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-muted-foreground">
                    No subscribers match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          {list.data && <Pager total={list.data.total} offset={offset} onChange={setOffset} />}
        </div>
        <aside className={card + " grid content-start gap-3"} aria-label="Subscriber details">
          {!selected && (
            <p className="text-sm text-muted-foreground">
              Select a subscriber to see their history.
            </p>
          )}
          <Problem error={detail.error} />
          {detail.data && <SubscriberPanel d={detail.data} />}
        </aside>
      </div>
    </div>
  );
}

function SubscriberPanel({ d }: { d: SubscriberDetail }) {
  return (
    <>
      <div>
        <p className="text-xs text-muted-foreground">Subscriber</p>
        <p className="break-all text-base font-semibold">{d.email}</p>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
          <Chip value={d.status} /> {cadenceList(d.frequencies)}
        </p>
        {d.suppressionReason && (
          <p className="mt-1 text-xs text-muted-foreground">Suppressed: {d.suppressionReason}</p>
        )}
      </div>
      <div>
        <h3 className="mb-1 text-sm font-semibold">Timeline</h3>
        <ol className="grid gap-1.5 text-sm">
          {d.events.map((e, i) => (
            <li key={i}>
              {EVENT_LABEL[e.type] ?? e.type} ·{" "}
              <span className="text-muted-foreground">{istLabel(e.createdAt)}</span>
              {typeof e.metadata?.reason === "string" && (
                <span className="text-muted-foreground">
                  {" "}
                  · {LEAVE_REASON_LABEL[e.metadata.reason] ?? e.metadata.reason}
                </span>
              )}
            </li>
          ))}
          {d.events.length === 0 && <li className="text-muted-foreground">No events.</li>}
        </ol>
      </div>
      <div>
        <h3 className="mb-1 text-sm font-semibold">Digests</h3>
        <ul className="grid gap-1.5 text-sm">
          {d.deliveries.map((x) => (
            <li key={x.id}>
              {titleCase(x.frequency)} {dayLabel(x.windowEnd)} · <Chip value={x.status} />
              {x.lastError && <span className="text-xs text-muted-foreground"> {x.lastError}</span>}
            </li>
          ))}
          {d.deliveries.length === 0 && <li className="text-muted-foreground">None yet.</li>}
        </ul>
      </div>
      {d.emails.length > 0 && (
        <div>
          <h3 className="mb-1 text-sm font-semibold">Other emails</h3>
          <ul className="grid gap-1.5 text-sm">
            {d.emails.map((x) => (
              <li key={x.id}>
                {titleCase(x.kind)} · <Chip value={x.status} /> ·{" "}
                <span className="text-muted-foreground">{istLabel(x.createdAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function Editions({ onPreview }: { onPreview: (id: string) => void }) {
  const [frequency, setFrequency] = useState("");
  const [status, setStatus] = useState("");
  const [offset, setOffset] = useState(0);
  const params = new URLSearchParams({ limit: String(PAGE), offset: String(offset) });
  if (frequency) params.set("frequency", frequency);
  if (status) params.set("status", status);
  const list = useQuery({
    queryKey: ["admin", "digests", "editions", params.toString()],
    queryFn: () => api<Paged<EditionRow>>("v2/digests/admin/editions?" + params.toString()),
    placeholderData: keepPreviousData,
  });
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-3">
        <label className="grid gap-1 text-xs text-muted-foreground">
          Cadence
          <select
            aria-label="Edition cadence"
            className={select}
            value={frequency}
            onChange={(e) => {
              setFrequency(e.target.value);
              setOffset(0);
            }}
          >
            <option value="">All</option>
            {FREQUENCIES.map((v) => (
              <option key={v} value={v}>
                {titleCase(v)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          Status
          <select
            aria-label="Edition status"
            className={select}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setOffset(0);
            }}
          >
            <option value="">All</option>
            {["queueing", "sent", "skipped", "frozen", "draft"].map((v) => (
              <option key={v} value={v}>
                {titleCase(v)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Problem error={list.error} />
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full min-w-[820px] text-sm" aria-label="Digest editions">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              <th className="p-2">Window</th>
              <th className="p-2">Cadence</th>
              <th className="p-2">Status</th>
              <th className="p-2 text-right">Stories</th>
              <th className="p-2 text-right">Sent</th>
              <th className="p-2 text-right">Queued</th>
              <th className="p-2 text-right">Deferred</th>
              <th className="p-2 text-right">Failed</th>
              <th className="p-2 text-right">Suppressed</th>
              <th className="p-2">Email</th>
            </tr>
          </thead>
          <tbody>
            {list.data?.data.map((e) => (
              <tr key={e.id} className="border-t">
                <td className="p-2 font-medium">
                  {dayLabel(e.windowStart)} → {dayLabel(e.windowEnd)}
                </td>
                <td className="p-2">{titleCase(e.frequency)}</td>
                <td className="p-2">
                  <Chip value={e.status} />
                </td>
                {[e.storyCount, e.sent, e.queued, e.deferred, e.failed, e.suppressed].map(
                  (n, i) => (
                    <td key={i} className="p-2 text-right tabular-nums">
                      {n}
                    </td>
                  ),
                )}
                <td className="p-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onPreview(e.id)}
                    aria-label={`Preview ${e.frequency} edition ending ${dayLabel(e.windowEnd)}`}
                  >
                    Preview
                  </Button>
                </td>
              </tr>
            ))}
            {list.data && list.data.data.length === 0 && (
              <tr>
                <td colSpan={10} className="p-6 text-center text-muted-foreground">
                  No editions yet. The first one is created at the next 21:00 UTC run.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {list.data && <Pager total={list.data.total} offset={offset} onChange={setOffset} />}
      </div>
    </div>
  );
}

function Preview({
  source,
  onSource,
}: {
  source: PreviewSource;
  onSource: (s: PreviewSource) => void;
}) {
  const { csrf } = useAdminSession();
  const [width, setWidth] = useState<"desktop" | "mobile">("desktop");
  const [format, setFormat] = useState<"html" | "text">("html");
  const [to, setTo] = useState("");

  const key =
    source.kind === "next" ? source.frequency : source.kind === "edition" ? source.id : "confirm";
  const email = useQuery({
    queryKey: ["admin", "digests", "preview", source.kind, key],
    queryFn: async (): Promise<RenderedEmail & { note?: string; edition?: EditionDetail }> => {
      if (source.kind === "confirm")
        return (await api<{ data: RenderedEmail }>("v2/digests/admin/templates/confirmation")).data;
      if (source.kind === "edition") {
        const e = (await api<{ data: EditionDetail }>("v2/digests/admin/editions/" + source.id))
          .data;
        return {
          subject: e.subject ?? "(no subject)",
          html: e.html ?? "",
          text: e.text ?? "",
          edition: e,
        };
      }
      const p = (
        await api<{ data: RenderedEmail & { storyCount: number } }>(
          "v2/digests/preview?frequency=" + source.frequency,
        )
      ).data;
      return {
        ...p,
        note: `${p.storyCount} ${p.storyCount === 1 ? "story" : "stories"} selected so far`,
      };
    },
  });

  const testSend = useMutation({
    mutationFn: () =>
      api<{ ok: true; storyCount: number }>("v2/digests/test-send", {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({
          to: to.trim(),
          frequency: source.kind === "next" ? source.frequency : undefined,
        }),
      }),
  });

  const pill = (on: boolean) =>
    "rounded-full border px-3 py-1 text-xs font-semibold " +
    (on ? "border-foreground bg-foreground text-background" : "hover:bg-muted");
  const edition = email.data?.edition;

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Email to preview" className="flex flex-wrap gap-1.5">
          {FREQUENCIES.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={source.kind === "next" && source.frequency === f}
              className={pill(source.kind === "next" && source.frequency === f)}
              onClick={() => onSource({ kind: "next", frequency: f })}
            >
              Next {f}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={source.kind === "confirm"}
            className={pill(source.kind === "confirm")}
            onClick={() => onSource({ kind: "confirm" })}
          >
            Confirmation email
          </button>
          {source.kind === "edition" && <span className={pill(true)}>Stored edition</span>}
        </div>
        <div className="flex gap-1.5">
          <div role="group" aria-label="Preview width" className="flex gap-1.5">
            <button
              type="button"
              aria-pressed={width === "desktop"}
              className={pill(width === "desktop")}
              onClick={() => setWidth("desktop")}
            >
              Desktop
            </button>
            <button
              type="button"
              aria-pressed={width === "mobile"}
              className={pill(width === "mobile")}
              onClick={() => setWidth("mobile")}
            >
              Mobile
            </button>
          </div>
          <div role="group" aria-label="Preview format" className="flex gap-1.5">
            <button
              type="button"
              aria-pressed={format === "html"}
              className={pill(format === "html")}
              onClick={() => setFormat("html")}
            >
              HTML
            </button>
            <button
              type="button"
              aria-pressed={format === "text"}
              className={pill(format === "text")}
              onClick={() => setFormat("text")}
            >
              Text
            </button>
          </div>
        </div>
      </div>

      {source.kind === "next" && (
        <form
          className={card + " flex flex-wrap items-end gap-3"}
          onSubmit={(e) => {
            e.preventDefault();
            testSend.mutate();
          }}
        >
          <label
            className="grid flex-1 gap-1 text-xs text-muted-foreground"
            style={{ minWidth: 240 }}
          >
            Send a test of this email to
            <Input
              type="email"
              required
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="you@example.com"
            />
          </label>
          <Button type="submit" disabled={testSend.isPending}>
            {testSend.isPending ? "Sending…" : "Send test"}
          </Button>
          <p className="basis-full text-xs text-muted-foreground" role="status">
            {testSend.isSuccess
              ? `Test sent to ${to.trim()} (${testSend.data.storyCount} stories). The subject starts with [TEST].`
              : "Sends only to this address, never to subscribers. The subject starts with [TEST]."}
          </p>
          <div className="basis-full">
            <Problem error={testSend.error} />
          </div>
        </form>
      )}

      <Problem error={email.error} />
      {email.data && (
        <>
          <p className="text-xs text-muted-foreground">
            Subject: <strong className="text-foreground">{email.data.subject}</strong>
            {email.data.note && <> · {email.data.note}</>} · Manage and unsubscribe links are
            disabled in previews.
          </p>
          {edition && (
            <p className="text-xs text-muted-foreground">
              {titleCase(edition.frequency)} {dayLabel(edition.windowStart)} →{" "}
              {dayLabel(edition.windowEnd)} · {edition.status} ·{" "}
              {Object.entries(edition.deliveries)
                .map(([k, v]) => `${v} ${k}`)
                .join(", ") || "no deliveries"}
            </p>
          )}
          <div className="flex justify-center rounded-lg bg-muted p-4">
            {format === "html" ? (
              <iframe
                title="Email preview"
                sandbox=""
                srcDoc={email.data.html}
                className="h-[720px] w-full rounded-md border bg-white"
                style={{ maxWidth: width === "mobile" ? 375 : 680 }}
              />
            ) : (
              <pre
                className="w-full overflow-auto whitespace-pre-wrap rounded-md border bg-background p-4 text-xs"
                style={{ maxWidth: width === "mobile" ? 375 : 680 }}
              >
                {email.data.text}
              </pre>
            )}
          </div>
          {edition && edition.problems.length > 0 && (
            <section className={card} aria-label="Problem deliveries">
              <h3 className="mb-2 text-sm font-semibold">Failed or deferred deliveries</h3>
              <ul className="grid gap-1 text-sm">
                {edition.problems.map((p) => (
                  <li key={p.id}>
                    {p.email} · <Chip value={p.status} />{" "}
                    {p.lastError && (
                      <span className="text-xs text-muted-foreground">{p.lastError}</span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function EmailLog() {
  const [kind, setKind] = useState<"" | EmailKind>("");
  const [offset, setOffset] = useState(0);
  const params = new URLSearchParams({ limit: String(PAGE), offset: String(offset) });
  if (kind) params.set("kind", kind);
  const list = useQuery({
    queryKey: ["admin", "digests", "emails", params.toString()],
    queryFn: () => api<Paged<EmailLogRow>>("v2/digests/admin/emails?" + params.toString()),
    placeholderData: keepPreviousData,
  });
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="grid gap-1 text-xs text-muted-foreground">
          Kind
          <select
            aria-label="Email kind"
            className={select}
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as "" | EmailKind);
              setOffset(0);
            }}
          >
            <option value="">All</option>
            <option value="confirm">Confirmation</option>
            <option value="reminder">Reminder</option>
            <option value="test">Test</option>
          </select>
        </label>
        <p className="text-xs text-muted-foreground">
          Confirmation, reminder and test emails, logged from the deploy of this page onward.
        </p>
      </div>
      <Problem error={list.error} />
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full min-w-[640px] text-sm" aria-label="Digest email log">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              <th className="p-2">Time</th>
              <th className="p-2">Kind</th>
              <th className="p-2">To</th>
              <th className="p-2">Result</th>
              <th className="p-2">Detail</th>
            </tr>
          </thead>
          <tbody>
            {list.data?.data.map((r) => (
              <tr key={r.id} className="border-t">
                <td className="p-2">{istLabel(r.createdAt)}</td>
                <td className="p-2">{titleCase(r.kind)}</td>
                <td className="p-2 break-all">{r.email ?? "—"}</td>
                <td className="p-2">
                  <Chip value={r.status} />
                </td>
                <td className="p-2 text-muted-foreground">
                  {r.error ?? (r.frequency ? titleCase(r.frequency) : "")}
                </td>
              </tr>
            ))}
            {list.data && list.data.data.length === 0 && (
              <tr>
                <td colSpan={5} className="p-6 text-center text-muted-foreground">
                  No emails logged yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {list.data && <Pager total={list.data.total} offset={offset} onChange={setOffset} />}
      </div>
    </div>
  );
}
