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
              <span className="w-28 shrink-0 font-medium capitalize">{run.scope}</span>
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
