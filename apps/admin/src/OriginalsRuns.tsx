import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "./queries";

export type Run = {
  id: string;
  originalType: string;
  periodKey: string;
  scope: string;
  status: "planned" | "generating" | "published" | "drafted" | "skipped" | "failed";
  scheduledFor: string;
  attempts: number;
  reason: string | null;
  draftId: string | null;
  articleId: string | null;
};

const STATUS_LABELS: Record<Run["status"], string> = {
  planned: "Planned",
  generating: "Writing",
  published: "Published",
  drafted: "Held for review",
  skipped: "Skipped",
  failed: "Missed",
};

const path = "v2/editorial/originals/runs";

export const RUN_TYPE_LABELS: Record<string, string> = {
  ott_weekly: "Weekly OTT",
  ott_daily: "Daily OTT",
  theatre_weekly: "Weekly theatre",
  theatre_daily: "Daily theatre",
  box_office_daily: "Box office",
  ott_weekly_movies: "Weekly OTT movies",
  ott_weekly_series: "Weekly OTT series",
};
const CITY_NAMES: Record<string, string> = { delhi: "Delhi NCR", vizag: "Visakhapatnam" };
/** "Daily theatre, Hyderabad", "Weekly OTT, Telugu", "Box office". */
export function runLabel(type: string, scope: string) {
  const what = RUN_TYPE_LABELS[type] ?? type;
  if (!scope) return what;
  const where =
    CITY_NAMES[scope] ??
    scope.replace(/(^|-)(\w)/g, (_, d: string, c: string) => (d ? " " : "") + c.toUpperCase());
  return `${what}, ${where}`;
}

export type MorningReport = {
  day: string;
  yesterday: {
    day: string;
    counts: Record<
      "published" | "drafted" | "skipped" | "failed" | "planned" | "generating",
      number
    >;
  };
  today: Array<{ type: string; scope: string; at: string }>;
  waitingDrafts: Array<{ id: string; title: string; type: string | null; warnings: number }>;
  missed: number;
  claude: { requests: number; limit: number };
};

/** The morning report in one paragraph and a short schedule, the same facts as the 07:30 email. */
export function MorningReportCard({ onOpen }: { onOpen: (draftId: string) => void }) {
  const report = useQuery({
    queryKey: ["admin", "originals", "report"],
    queryFn: () => api<{ data: MorningReport }>("v2/editorial/originals/report"),
  });
  if (report.isError)
    return (
      <p role="alert" className="text-sm text-destructive">
        {report.error.message}
      </p>
    );
  const r = report.data?.data;
  if (!r) return null;
  const c = r.yesterday.counts;
  return (
    <div
      aria-label="Morning report"
      className="space-y-2 rounded-lg border bg-muted/30 p-3 text-sm"
    >
      <p>
        <span className="font-medium">Yesterday:</span> {c.published} published, {c.drafted} held
        for review, {c.skipped} skipped, {c.failed} missed. Claude: {r.claude.requests} of{" "}
        {r.claude.limit} a day.
      </p>
      <p>
        <span className="font-medium">Today:</span>{" "}
        {r.today.length
          ? r.today.map((t) => `${t.at} ${runLabel(t.type, t.scope)}`).join(" · ")
          : "nothing scheduled."}
      </p>
      {r.waitingDrafts.length > 0 && (
        <div>
          <span className="font-medium">Waiting for you:</span>
          <ul className="mt-1 space-y-1">
            {r.waitingDrafts.map((d) => (
              <li key={d.id} className="flex items-center gap-2">
                <button type="button" className="text-left underline" onClick={() => onOpen(d.id)}>
                  {d.title}
                </button>
                <span className="text-xs text-muted-foreground">
                  {d.warnings} warning{d.warnings === 1 ? "" : "s"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** "Mon 4 Jan, 09:00" in India time. */
export function runTime(iso: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

/** Automatic runs: missed ones first with Retry, and the recent history behind a toggle. */
export function OriginalsRuns({
  csrf,
  disabled,
  onOpen,
}: {
  csrf: string;
  disabled: boolean;
  onOpen: (draftId: string) => void;
}) {
  const queryClient = useQueryClient();
  const [all, setAll] = useState(false);
  const runs = useQuery({
    queryKey: ["admin", "originals", "runs", all],
    queryFn: () => api<{ data: Run[]; auto: boolean }>(`${path}?status=${all ? "all" : "missed"}`),
  });
  const [working, setWorking] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  async function retry(run: Run) {
    setWorking(run.id);
    setMessage("");
    try {
      await api(`${path}/${run.id}/retry`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: "{}",
      });
      setMessage("Queued. It runs within a minute.");
      await queryClient.invalidateQueries({ queryKey: ["admin", "originals", "runs"] });
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setWorking(null);
    }
  }

  const list = runs.data?.data ?? [];
  if (runs.data && !runs.data.auto && list.length === 0) return null;
  return (
    <section aria-label="Automatic runs" className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarClock className="h-4 w-4 text-primary" aria-hidden />
          <h2 className="font-medium">Automatic runs</h2>
          {runs.data && !runs.data.auto && (
            <span className="text-xs text-muted-foreground">Switched off on the server.</span>
          )}
        </div>
        <Button variant="ghost" size="sm" onClick={() => setAll((v) => !v)}>
          {all ? "Show missed only" : "Show all runs"}
        </Button>
      </div>
      {runs.data?.auto && <MorningReportCard onOpen={onOpen} />}
      {runs.isError && (
        <p role="alert" className="text-sm text-destructive">
          {runs.error.message}
        </p>
      )}
      {message && (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}
      {runs.data && list.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {all ? "No automatic runs yet." : "Nothing missed."}
        </p>
      )}
      {list.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {list.map((run) => (
            <li
              key={run.id}
              aria-label={`${run.scope} ${run.periodKey}`}
              className="flex flex-wrap items-center gap-3 p-3 text-sm"
            >
              <span className="w-44 shrink-0 font-medium">
                {runLabel(run.originalType, run.scope)}
              </span>
              <span className="w-36 shrink-0 text-muted-foreground">
                {runTime(run.scheduledFor)}
              </span>
              <span
                className={
                  "rounded px-1.5 py-0.5 text-xs " +
                  (run.status === "failed"
                    ? "bg-destructive/10 text-destructive"
                    : run.status === "drafted"
                      ? "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100"
                      : "bg-secondary")
                }
              >
                {STATUS_LABELS[run.status]}
              </span>
              {run.reason && (
                <span className="min-w-0 flex-1 text-xs text-muted-foreground">{run.reason}</span>
              )}
              <span className="ml-auto flex gap-2">
                {run.draftId && (
                  <Button size="sm" variant="outline" onClick={() => onOpen(run.draftId!)}>
                    Open
                  </Button>
                )}
                {run.status === "failed" && !run.articleId && (
                  <Button
                    size="sm"
                    disabled={disabled || working !== null}
                    onClick={() => void retry(run)}
                  >
                    {working === run.id ? "Retrying…" : "Retry"}
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
