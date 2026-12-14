import { useState, type FormEvent } from "react";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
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
  const apply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = new URLSearchParams();
    new FormData(event.currentTarget).forEach((value, key) => {
      if (String(value).trim()) next.set(key, String(value).trim());
    });
    onParams(next);
  };
  const page = (cursor?: string | null) => {
    const next = new URLSearchParams(params);
    if (cursor) next.set("before", cursor);
    else next.delete("before");
    onParams(next);
  };
  const columns = params.has("platform") ? [params.get("platform") as Platform] : destinations;
  const voices = history.data?.voices ?? [];
  return (
    <div className="space-y-4">
      <form onSubmit={apply} className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-sm">
          Article
          <Input name="q" placeholder="Title or article ID" maxLength={250} />
        </label>
        <label className="grid gap-1 text-sm">
          Platform
          <select name="platform" className={selectClass}>
            <option value="">All platforms</option>
            {destinations.map((id) => (
              <option key={id} value={id}>
                {platforms[id]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          Status
          <select name="outcome" className={selectClass}>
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
        <label className="grid gap-1 text-sm">
          From
          <Input name="from" type="date" />
        </label>
        <label className="grid gap-1 text-sm">
          To
          <Input name="to" type="date" />
        </label>
        <Button variant="secondary" type="submit">
          Apply filters
        </Button>
        <Button variant="outline" type="reset" onClick={() => onParams(new URLSearchParams())}>
          Clear
        </Button>
      </form>
      {history.isPending && (
        <p role="status">
          <ProgressIcon /> Loading video history…
        </p>
      )}
      {history.isError && (
        <p role="alert" className="text-destructive">
          {history.error.message}
        </p>
      )}
      {history.data?.data.length === 0 && (
        <p className="text-muted-foreground">No video jobs match these filters.</p>
      )}
      {!!history.data?.data.length && (
        <div
          className="overflow-x-auto rounded-md border"
          tabIndex={0}
          aria-label="Video publishing table"
        >
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th scope="col" className="p-3">
                  Article and video
                </th>
                {columns.map((id) => (
                  <th key={id} scope="col" className="p-3">
                    {platforms[id]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {history.data.data.map((row) => (
                <tr key={row.id} className="border-t align-top">
                  <th scope="row" className="min-w-52 p-3 text-left">
                    <button
                      type="button"
                      className="text-left underline-offset-4 hover:underline"
                      aria-pressed={row.id === jobId}
                      onClick={() => open(row.id)}
                    >
                      {row.title}
                    </button>
                    <p className="mt-1 text-xs font-normal text-muted-foreground">
                      {voices.find((voice) => voice.id === row.voice)?.label ?? row.voice}
                      {row.duration == null ? "" : " · " + row.duration.toFixed(1) + "s"}
                    </p>
                    <p className="text-xs font-normal text-muted-foreground">
                      {dateText(row.createdAt)} IST
                    </p>
                    <p className="text-xs font-normal">
                      {row.archiveStatus === "verified"
                        ? "Nextcloud verified"
                        : row.status === "cancelled"
                          ? "Generation aborted"
                          : row.status === "failed"
                            ? "Generation failed"
                            : "Archive " + row.archiveStatus}
                    </p>
                    <a
                      href={row.articleUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-normal underline"
                    >
                      Open article
                    </a>
                  </th>
                  {columns.map((id) => {
                    const delivery = row.deliveries.find((item) => item.destination === id);
                    return (
                      <td key={id} className="min-w-36 space-y-1 p-3">
                        {delivery ? (
                          <DeliverySummary delivery={delivery} />
                        ) : (
                          <p className="text-muted-foreground">—</p>
                        )}
                        {delivery?.retryable && (
                          <Button size="sm" variant="outline" onClick={() => open(row.id, id)}>
                            Retry
                          </Button>
                        )}
                        {delivery &&
                          ["failed", "unconfirmed", "private"].includes(delivery.status) &&
                          !delivery.retryable && (
                            <Button size="sm" variant="outline" onClick={() => open(row.id, id)}>
                              Check post
                            </Button>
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
