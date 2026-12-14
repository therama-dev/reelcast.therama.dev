import { useState, type FormEvent } from "react";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  LoaderCircle,
  RotateCcw,
  AlertTriangle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "./queries";
import { destinations, platforms, type Platform } from "./studio-platforms";

export const videoBase = "v2/editorial/videos";
export const studioKey = ["admin", "editorial-studio"] as const;
export const selectClass = "min-h-10 rounded-md border bg-background px-2";
export const activeStages = [
  "queued",
  "preparing",
  "uploading",
  "processing",
  "sending",
  "publishing",
  "captions",
];
export const stageText: Record<string, string> = {
  queued: "Queued",
  scheduled: "Scheduled",
  cancelled: "Schedule cancelled",
  preparing: "Preparing verified video",
  uploading: "Uploading",
  processing: "Platform processing",
  sending: "Sending",
  publishing: "Confirming publication",
  captions: "Verifying captions and visibility",
  sent: "Published",
  ready: "Checking visibility",
  private: "Private upload",
  failed: "Failed",
  manual: "Manually recorded",
  unconfirmed: "Needs confirmation",
};
export function deliveryStage(platform: Platform, status: string) {
  if (platform === "bluesky") {
    if (status === "preparing") return "Uploading verified video to Bluesky";
    if (status === "processing") return "Bluesky is processing the video";
    if (status === "sending") return "Confirming the Bluesky post";
  }
  return stageText[status] ?? status;
}
export const dateText = (value: string) =>
  new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
export type Delivery = {
  destination: Platform;
  status: string;
  attemptCount: number | null;
  lastError: string | null;
  updatedAt: string | null;
  postUrl: string | null;
  postId: string | null;
  target: string | null;
  retryable: boolean;
  scheduledAt?: string | null;
  copy?: string;
  metrics: Record<string, number> | null;
  metricsState: string | null;
  syncedAt: string | null;
  history?:
    | { id: string; stage: string; attempt: number | null; error: string | null; at: string }[]
    | null;
};
export type History = {
  data: {
    id: string;
    title: string;
    articleUrl: string;
    imageUrl: string | null;
    archiveStatus: string;
    status: string;
    voice: string;
    duration: number | null;
    createdAt: string;
    deliveries: Delivery[];
  }[];
  nextCursor: string | null;
  voices: { id: string; label: string }[];
  defaultVoice: string;
  enabled: boolean;
  archiveEnabled: boolean;
};

export function ProgressIcon() {
  return (
    <LoaderCircle
      aria-hidden="true"
      className="inline size-4 animate-spin motion-reduce:animate-none"
    />
  );
}

export function Metrics({ delivery }: { delivery: Delivery }) {
  if (!delivery.metricsState) return null;
  const state = {
    pending: "Waiting for provider metrics",
    permission: "Metrics permission required",
    unavailable: "Metrics unavailable",
    manual: "Manual receipt · metrics unavailable",
  }[delivery.metricsState];
  return (
    <div className="space-y-0.5 text-xs text-muted-foreground">
      {delivery.metrics && (
        <p>
          {Object.entries(delivery.metrics)
            .map(([label, count]) => new Intl.NumberFormat("en-IN").format(count) + " " + label)
            .join(" · ")}
        </p>
      )}
      {delivery.syncedAt && <p>Synced {dateText(delivery.syncedAt)} IST</p>}
      {state && <p>{state}</p>}
    </div>
  );
}

export function DeliverySummary({ delivery }: { delivery: Delivery }) {
  return (
    <>
      <p className={delivery.status === "failed" ? "font-medium text-destructive" : "font-medium"}>
        {activeStages.includes(delivery.status) && (
          <>
            <ProgressIcon />{" "}
          </>
        )}
        {deliveryStage(delivery.destination, delivery.status)}
      </p>
      {delivery.status === "scheduled" && delivery.scheduledAt && (
        <p className="text-xs text-muted-foreground">Due {dateText(delivery.scheduledAt)} IST</p>
      )}
      {delivery.attemptCount !== null && (
        <p className="text-xs text-muted-foreground">
          {delivery.attemptCount} tracked {delivery.attemptCount === 1 ? "attempt" : "attempts"}
        </p>
      )}
      {delivery.updatedAt && (
        <p className="text-xs text-muted-foreground">{dateText(delivery.updatedAt)} IST</p>
      )}
      {delivery.lastError && (
        <p className="break-words text-xs text-destructive">{delivery.lastError}</p>
      )}
      {delivery.postUrl && (
        <a className="text-sm underline" href={delivery.postUrl} target="_blank" rel="noreferrer">
          {delivery.destination === "youtube" &&
          delivery.status !== "sent" &&
          delivery.status !== "manual"
            ? "Open in YouTube Studio"
            : "View post"}
        </a>
      )}
      {!delivery.postUrl && delivery.status === "sent" && (
        <p className="text-xs text-muted-foreground">Provider confirmed the post without a link.</p>
      )}
      <Metrics delivery={delivery} />
    </>
  );
}

function dotColor(delivery?: Delivery) {
  if (!delivery) return "bg-muted-foreground/25 border-border";
  if (delivery.status === "sent" || delivery.status === "manual")
    return "bg-emerald-500 border-emerald-600";
  if (delivery.status === "scheduled") return "bg-amber-500 border-amber-600";
  if (activeStages.includes(delivery.status)) return "bg-blue-500 border-blue-600 animate-pulse";
  if (["failed", "unconfirmed", "private"].includes(delivery.status))
    return "bg-rose-500 border-rose-600";
  return "bg-muted-foreground/40 border-border";
}

function jobBadge(row: History["data"][number]) {
  if (row.archiveStatus === "verified") {
    return (
      <Badge
        variant="secondary"
        className="gap-1 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
      >
        <CheckCircle2 className="size-3" aria-hidden="true" />
        Verified
      </Badge>
    );
  }
  if (row.status === "cancelled") {
    return <Badge variant="outline">Aborted</Badge>;
  }
  if (row.status === "failed" || row.archiveStatus === "failed") {
    return (
      <Badge variant="destructive" className="gap-1">
        <AlertTriangle className="size-3" aria-hidden="true" />
        Failed
      </Badge>
    );
  }
  if (row.status === "queued" || row.status === "running") {
    return (
      <Badge variant="secondary" className="gap-1 bg-blue-500/10 text-blue-700 dark:text-blue-300">
        <ProgressIcon />
        Rendering
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className="gap-1">
      <Clock className="size-3" aria-hidden="true" />
      Saving ({row.archiveStatus})
    </Badge>
  );
}

export function VideoHistory({
  history,
  params,
  onParams,
  open,
  jobId,
}: {
  history: UseQueryResult<History>;
  params: URLSearchParams;
  onParams: (params: URLSearchParams) => void;
  open: (id: string, platform?: Platform) => void;
  jobId?: string;
}) {
  const [q, setQ] = useState(params.get("q") ?? "");
  const [platformFilter, setPlatformFilter] = useState(params.get("platform") ?? "");
  const [outcome, setOutcome] = useState(params.get("outcome") ?? "");
  const [from, setFrom] = useState(params.get("from") ?? "");
  const [to, setTo] = useState(params.get("to") ?? "");

  const apply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = new URLSearchParams();
    if (q.trim()) next.set("q", q.trim());
    if (platformFilter) next.set("platform", platformFilter);
    if (outcome) next.set("outcome", outcome);
    if (from) next.set("from", from);
    if (to) next.set("to", to);
    onParams(next);
  };
  const clear = () => {
    setQ("");
    setPlatformFilter("");
    setOutcome("");
    setFrom("");
    setTo("");
    onParams(new URLSearchParams());
  };
  const page = (cursor?: string | null) => {
    const next = new URLSearchParams(params);
    if (cursor) next.set("before", cursor);
    else next.delete("before");
    onParams(next);
  };
  const visibleDestinations = params.has("platform")
    ? [params.get("platform") as Platform]
    : destinations;
  const voices = history.data?.voices ?? [];

  return (
    <div className="space-y-4">
      <form
        onSubmit={apply}
        className="flex flex-wrap items-end gap-2 rounded-lg border bg-muted/20 p-3"
      >
        <label className="grid min-w-[12rem] flex-1 gap-1 text-xs font-medium">
          Article
          <Input
            name="q"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Title or article ID"
            maxLength={250}
          />
        </label>
        <label className="grid gap-1 text-xs font-medium">
          Platform
          <select
            name="platform"
            className={selectClass + " text-sm"}
            value={platformFilter}
            onChange={(event) => setPlatformFilter(event.target.value)}
          >
            <option value="">All platforms</option>
            {destinations.map((id) => (
              <option key={id} value={id}>
                {platforms[id]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium">
          Status
          <select
            name="outcome"
            className={selectClass + " text-sm"}
            value={outcome}
            onChange={(event) => setOutcome(event.target.value)}
          >
            <option value="">All statuses</option>
            <option value="draft">Ready to review</option>
            <option value="active">In progress</option>
            <option value="scheduled">Scheduled</option>
            <option value="sent">Published</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Aborted</option>
            <option value="unconfirmed">Needs confirmation</option>
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium">
          From
          <Input
            name="from"
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        <label className="grid gap-1 text-xs font-medium">
          To
          <Input name="to" type="date" value={to} onChange={(event) => setTo(event.target.value)} />
        </label>
        <Button variant="secondary" type="submit">
          Apply filters
        </Button>
        <Button variant="outline" type="button" onClick={clear}>
          Clear
        </Button>
      </form>

      {history.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          <ProgressIcon /> Loading video history…
        </p>
      )}
      {history.isError && (
        <p role="alert" className="text-sm text-destructive">
          {history.error.message}
        </p>
      )}
      {history.data?.data.length === 0 && (
        <p className="text-sm text-muted-foreground">No video jobs match these filters.</p>
      )}

      {!!history.data?.data.length && (
        <div className="space-y-2.5" aria-label="Video publishing list">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-muted-foreground">
            <span>Showing {history.data.data.length} video jobs</span>
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-emerald-500" /> Published
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-amber-500" /> Scheduled
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-blue-500" /> Sending
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-rose-500" /> Needs attention
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-muted-foreground/25" /> Not sent
              </span>
            </div>
          </div>

          {history.data.data.map((row) => {
            const retryTarget = row.deliveries.find((d) => d.retryable);
            const checkTarget = row.deliveries.find(
              (d) => ["failed", "unconfirmed", "private"].includes(d.status) && !d.retryable,
            );
            const isSelected = row.id === jobId;
            return (
              <article
                key={row.id}
                className={`flex flex-col gap-3 rounded-xl border p-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                  isSelected ? "border-primary bg-primary/5" : "bg-card hover:bg-muted/20"
                }`}
              >
                <div className="flex min-w-0 items-start gap-3">
                  {row.imageUrl ? (
                    <img
                      src={row.imageUrl}
                      alt=""
                      className="hidden size-12 shrink-0 rounded-md bg-muted object-cover sm:block"
                    />
                  ) : null}
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {jobBadge(row)}
                      <span className="text-xs text-muted-foreground">
                        {voices.find((voice) => voice.id === row.voice)?.label ?? row.voice}
                        {row.duration == null ? "" : " · " + row.duration.toFixed(1) + "s"} ·{" "}
                        {dateText(row.createdAt)} IST
                      </span>
                    </div>
                    <button
                      type="button"
                      className="block text-left font-medium leading-snug underline-offset-4 hover:underline"
                      aria-pressed={isSelected}
                      onClick={() => open(row.id)}
                    >
                      {row.title}
                    </button>
                    <a
                      href={row.articleUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline"
                    >
                      Open article <ArrowUpRight className="size-3" aria-hidden="true" />
                    </a>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 sm:shrink-0">
                  <div
                    className="flex items-center gap-1.5 rounded-full border bg-muted/30 px-2.5 py-1.5"
                    aria-label="Platform delivery statuses"
                  >
                    {visibleDestinations.map((id) => {
                      const delivery = row.deliveries.find((item) => item.destination === id);
                      const statusLabel = delivery
                        ? deliveryStage(id, delivery.status)
                        : "Not sent";
                      return (
                        <button
                          key={id}
                          type="button"
                          title={`${platforms[id]}: ${statusLabel}`}
                          aria-label={`${platforms[id]}: ${statusLabel}`}
                          onClick={() => open(row.id, id)}
                          className={`size-3 rounded-full border transition-transform hover:scale-125 ${dotColor(delivery)}`}
                        />
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {retryTarget && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1 text-rose-600 dark:text-rose-400"
                        onClick={() => open(row.id, retryTarget.destination)}
                      >
                        <RotateCcw className="size-3.5" aria-hidden="true" />
                        Retry {platforms[retryTarget.destination]}
                      </Button>
                    )}
                    {!retryTarget && checkTarget && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => open(row.id, checkTarget.destination)}
                      >
                        Check {platforms[checkTarget.destination]}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant={isSelected ? "default" : "secondary"}
                      onClick={() => open(row.id)}
                    >
                      {isSelected ? "In Studio" : "Open Studio"}
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div className="flex gap-2">
        {params.has("before") && (
          <Button size="sm" variant="outline" onClick={() => page()}>
            Newest
          </Button>
        )}
        {history.data?.nextCursor && (
          <Button size="sm" variant="outline" onClick={() => page(history.data?.nextCursor)}>
            Older videos
          </Button>
        )}
      </div>
    </div>
  );
}

type ArticleMatrix = {
  configuredDestinations: string[];
  articleMatrix: {
    eventKey: string;
    title: string;
    articleUrl: string;
    deliveries: Record<
      string,
      { status: string; postUrl: string | null; lastError: string | null }
    >;
  }[];
};
export function ArticlePostingHistory() {
  const [filter, setFilter] = useState("");
  const article = useQuery({
    queryKey: [...studioKey, "article-posts"],
    queryFn: ({ signal }) => api<{ social: ArticleMatrix | null }>("social?days=30", { signal }),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  if (article.isPending)
    return (
      <p role="status">
        <ProgressIcon /> Loading article posts…
      </p>
    );
  if (article.isError || !article.data.social)
    return (
      <p role="alert" className="text-destructive">
        Article posting history is unavailable.
      </p>
    );
  const { configuredDestinations, articleMatrix } = article.data.social;
  const columns = Array.from(
    new Set([
      ...configuredDestinations,
      ...articleMatrix.flatMap((row) => Object.keys(row.deliveries)),
    ]),
  );
  const rows = articleMatrix.filter((row) =>
    [row.title, row.articleUrl].some((value) =>
      value.toLowerCase().includes(filter.trim().toLowerCase()),
    ),
  );
  return (
    <>
      <label className="grid max-w-sm gap-1 text-sm">
        Find in recent article posts
        <Input value={filter} onChange={(event) => setFilter(event.target.value)} />
      </label>
      {!rows.length ? (
        <p className="text-muted-foreground">No article posts match.</p>
      ) : (
        <div
          className="overflow-x-auto rounded-md border"
          tabIndex={0}
          aria-label="Article posting table"
        >
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th scope="col" className="p-3">
                  Article
                </th>
                {columns.map((key) => (
                  <th key={key} scope="col" className="p-3 capitalize">
                    {platforms[key as Platform] ?? key}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.eventKey} className="border-t align-top">
                  <th scope="row" className="min-w-52 p-3">
                    <a href={row.articleUrl} className="underline" target="_blank" rel="noreferrer">
                      {row.title}
                    </a>
                  </th>
                  {columns.map((key) => {
                    const receipt = row.deliveries[key];
                    return (
                      <td key={key} className="min-w-28 space-y-1 p-3">
                        <p>{receipt ? (stageText[receipt.status] ?? receipt.status) : "—"}</p>
                        {receipt?.postUrl && (
                          <a
                            href={receipt.postUrl}
                            className="underline"
                            target="_blank"
                            rel="noreferrer"
                          >
                            View post
                          </a>
                        )}
                        {receipt?.lastError && (
                          <p className="break-words text-xs text-destructive">
                            {receipt.lastError}
                          </p>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
