import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAdminSession } from "./AdminSession";
import { ApiError, api } from "./queries";

type Platform = "x" | "threads" | "instagram" | "youtube";
type ContentType = "article" | "video";
type AutoPostStatus = "queued" | "posting" | "posted" | "failed";

type AutoPostItem = {
  id: string;
  articleId: string;
  videoJobId?: string | null;
  title: string;
  articleUrl: string;
  shortUrl: string | null;
  platform: Platform;
  contentType: ContentType;
  mediaSource: "memory_image" | "nextcloud_video";
  caption: string;
  hashtags: string[];
  charCount: number;
  maxChars: number;
  status: AutoPostStatus;
  postUrl?: string | null;
  error?: string | null;
  scheduledFor?: string | null;
  postedAt?: string | null;
  createdAt: string;
};

type RunnerSummary = {
  sessionValid: boolean | null;
  lastCheckedAt: string | null;
  postedToday: number;
  dailyLimit: number;
  minSpacingMinutes: number;
  runnerHost: "mac-chrome" | "docker-xvfb";
};

type AutoPostResponse = {
  runner: RunnerSummary;
  data: AutoPostItem[];
  nextOffset: number | null;
};

const autoPostKey = ["admin", "social-auto-post"] as const;

const platforms: { id: Platform; label: string; enabled: boolean }[] = [
  { id: "x", label: "X.com", enabled: true },
  { id: "threads", label: "Threads", enabled: false },
  { id: "instagram", label: "Instagram", enabled: false },
  { id: "youtube", label: "YouTube", enabled: false },
];

function statusBadge(status: AutoPostStatus) {
  if (status === "posted") {
    return (
      <Badge variant="secondary" className="gap-1">
        <CheckCircle2 className="size-3" aria-hidden="true" /> Posted
      </Badge>
    );
  }
  if (status === "posting") {
    return (
      <Badge variant="secondary" className="gap-1">
        <RefreshCw className="size-3 animate-spin" aria-hidden="true" /> Posting
      </Badge>
    );
  }
  if (status === "failed") {
    return (
      <Badge variant="destructive" className="gap-1">
        <TriangleAlert className="size-3" aria-hidden="true" /> Failed
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="gap-1">
      <Clock className="size-3" aria-hidden="true" /> Queued
    </Badge>
  );
}

export function SocialAutoPost() {
  const { csrf } = useAdminSession();
  const cache = useQueryClient();
  const [platform, setPlatform] = useState<Platform>("x");
  const [statusFilter, setStatusFilter] = useState<AutoPostStatus | "all">("queued");
  const [typeFilter, setTypeFilter] = useState<ContentType | "all">("all");
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [dryRun, setDryRun] = useState(true);

  const query = useQuery({
    queryKey: [...autoPostKey, platform, statusFilter, typeFilter, search, offset],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({
        platform,
        status: statusFilter,
        type: typeFilter,
        offset: String(offset),
      });
      if (search) params.set("q", search);
      return api<AutoPostResponse>("v2/editorial/auto-post?" + params, { signal });
    },
  });

  const runItem = useMutation({
    mutationFn: ({ id, isDryRun }: { id: string; isDryRun: boolean }) =>
      api<{ data: AutoPostItem }>("v2/editorial/auto-post/" + encodeURIComponent(id) + "/run", {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ dryRun: isDryRun }),
      }),
    onSuccess: () => cache.invalidateQueries({ queryKey: autoPostKey }),
  });

  const runNext = useMutation({
    mutationFn: () =>
      api<{ triggered: boolean }>("v2/editorial/auto-post/run-next", {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ platform, dryRun }),
      }),
    onSuccess: () => cache.invalidateQueries({ queryKey: autoPostKey }),
  });

  const verifySession = useMutation({
    mutationFn: () =>
      api<{ valid: boolean }>("v2/editorial/auto-post/verify-session", {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ platform }),
      }),
    onSuccess: () => cache.invalidateQueries({ queryKey: autoPostKey }),
  });

  const removeItem = useMutation({
    mutationFn: (id: string) =>
      api<{ removed: boolean }>("v2/editorial/auto-post/" + encodeURIComponent(id), {
        method: "DELETE",
        headers: { "x-csrf-token": csrf },
      }),
    onSuccess: () => cache.invalidateQueries({ queryKey: autoPostKey }),
  });

  const busy = runItem.isPending || runNext.isPending || verifySession.isPending || removeItem.isPending;
  const runner = query.data?.runner;
  const backendUnavailable =
    query.error instanceof ApiError && [404, 501, 502, 503].includes(query.error.status);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch(input.trim());
    setOffset(0);
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-7 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold sm:text-4xl">Social Auto-Post</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Zero-touch browser publishing for ready articles (in-memory image) and archived Nextcloud videos.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => setDryRun((prev) => !prev)}
            aria-pressed={dryRun}
          >
            {dryRun ? "Mode: Dry-Run" : "Mode: Live Post"}
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => verifySession.mutate()}>
            <ShieldCheck className="mr-1.5 size-3.5" aria-hidden="true" />
            Verify Session
          </Button>
          <Button size="sm" disabled={busy} onClick={() => runNext.mutate()}>
            <Play className="mr-1.5 size-3.5" aria-hidden="true" />
            {dryRun ? "Dry-Run Next" : "Post Next Now"}
          </Button>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Target platform">
        {platforms.map((item) => (
          <Button
            key={item.id}
            size="sm"
            variant={platform === item.id ? "secondary" : "ghost"}
            disabled={!item.enabled}
            aria-pressed={platform === item.id}
            onClick={() => {
              setPlatform(item.id);
              setOffset(0);
            }}
          >
            {item.label}
            {!item.enabled && <span className="ml-1.5 text-[11px] text-muted-foreground">Soon</span>}
          </Button>
        ))}
      </div>

      <section aria-label="Runner status" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Chrome Session</p>
          <p className="mt-1 text-lg font-semibold">
            {runner?.sessionValid === true
              ? "Connected"
              : runner?.sessionValid === false
                ? "Login Required"
                : "Not Checked"}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {runner?.runnerHost === "docker-xvfb" ? "Docker Xvfb" : "Mac Chrome Profile"}
          </p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Media Pipeline</p>
          <p className="mt-1 text-lg font-semibold">RAM + Nextcloud</p>
          <p className="mt-0.5 text-xs text-muted-foreground">JPG in memory · MP4 streamed</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Daily Pacing</p>
          <p className="mt-1 text-lg font-semibold">
            {runner ? `${runner.postedToday} / ${runner.dailyLimit}` : "0 / 8"}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Min {runner?.minSpacingMinutes ?? 45}m between posts
          </p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Execution Mode</p>
          <p className="mt-1 text-lg font-semibold">{dryRun ? "Dry-Run Safe" : "Live Publishing"}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {dryRun ? "Attaches media without posting" : "Publishes via X composer"}
          </p>
        </div>
      </section>

      <div className="space-y-3">
        <form className="flex flex-wrap items-end gap-2" onSubmit={submitSearch}>
          <label className="grid min-w-0 flex-1 gap-1.5 text-sm font-medium">
            Filter queue
            <Input
              type="search"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Title, article ID, or hashtag"
              maxLength={512}
            />
          </label>
          <Button type="submit">Search</Button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Status filter">
            {(["queued", "posted", "failed", "all"] as const).map((tab) => (
              <Button
                key={tab}
                size="sm"
                variant={statusFilter === tab ? "secondary" : "ghost"}
                aria-pressed={statusFilter === tab}
                onClick={() => {
                  setStatusFilter(tab);
                  setOffset(0);
                }}
              >
                {tab === "queued"
                  ? "Queued"
                  : tab === "posted"
                    ? "Posted"
                    : tab === "failed"
                      ? "Failed"
                      : "All"}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Content type">
            {(["all", "article", "video"] as const).map((kind) => (
              <Button
                key={kind}
                size="sm"
                variant={typeFilter === kind ? "secondary" : "ghost"}
                aria-pressed={typeFilter === kind}
                onClick={() => {
                  setTypeFilter(kind);
                  setOffset(0);
                }}
              >
                {kind === "all" ? "All media" : kind === "article" ? "Articles (JPG)" : "Videos (MP4)"}
              </Button>
            ))}
          </div>
        </div>
      </div>

      {backendUnavailable && (
        <div className="rounded-xl border border-dashed bg-card p-5 text-sm text-muted-foreground" role="status">
          <p className="font-medium text-foreground">Auto-post worker endpoint is not connected yet.</p>
          <p className="mt-1">
            Once <code className="rounded bg-muted px-1 py-0.5 text-xs">/api/v2/editorial/auto-post</code> is
            deployed in <code className="rounded bg-muted px-1 py-0.5 text-xs">ott-ingest</code>, queued
            articles and Nextcloud videos will appear here.
          </p>
        </div>
      )}

      {query.isError && !backendUnavailable && (
        <p className="text-sm text-destructive" role="alert">
          {query.error.message}
        </p>
      )}
      {runItem.isError && (
        <p className="text-sm text-destructive" role="alert">
          {runItem.error.message}
        </p>
      )}
      {runNext.isError && (
        <p className="text-sm text-destructive" role="alert">
          {runNext.error.message}
        </p>
      )}
      {verifySession.isError && (
        <p className="text-sm text-destructive" role="alert">
          {verifySession.error.message}
        </p>
      )}

      {query.isPending && (
        <p className="text-sm text-muted-foreground" role="status">
          Loading auto-post queue…
        </p>
      )}

      {query.data?.data.length === 0 && (
        <p className="rounded-lg border p-4 text-sm text-muted-foreground">
          {search ? "No matching items in the queue." : "No items in this view."}
        </p>
      )}

      <ul className="divide-y rounded-xl border bg-card empty:hidden">
        {query.data?.data.map((item) => (
          <li key={item.id} className="space-y-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 basis-72 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  {statusBadge(item.status)}
                  <Badge variant="outline" className="gap-1">
                    {item.contentType === "video" ? (
                      <Film className="size-3" aria-hidden="true" />
                    ) : (
                      <ImageIcon className="size-3" aria-hidden="true" />
                    )}
                    {item.mediaSource === "nextcloud_video" ? "Nextcloud MP4" : "In-Memory JPG"}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {item.charCount} / {item.maxChars} chars
                  </span>
                </div>
                <a
                  href={item.articleUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="block break-words font-medium hover:underline"
                >
                  {item.title}
                </a>
                <p className="text-xs text-muted-foreground">{item.caption}</p>
                {item.hashtags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {item.hashtags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
                {item.shortUrl && (
                  <p className="text-xs text-muted-foreground">
                    Short URL: <span className="font-mono">{item.shortUrl}</span>
                  </p>
                )}
                {item.error && (
                  <p className="text-xs text-destructive" role="alert">
                    {item.error}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={"Actions for " + item.title}>
                {item.postUrl && (
                  <Button size="sm" variant="outline" asChild>
                    <a href={item.postUrl} target="_blank" rel="noreferrer">
                      <ExternalLink className="mr-1.5 size-3.5" aria-hidden="true" />
                      View post
                    </a>
                  </Button>
                )}
                {item.status !== "posted" && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => runItem.mutate({ id: item.id, isDryRun: true })}
                    >
                      Dry Run
                    </Button>
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => runItem.mutate({ id: item.id, isDryRun: false })}
                    >
                      <Send className="mr-1.5 size-3.5" aria-hidden="true" />
                      {item.status === "failed" ? "Retry" : "Post Now"}
                    </Button>
                  </>
                )}
                {item.status === "queued" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    aria-label={"Remove " + item.title}
                    onClick={() => removeItem.mutate(item.id)}
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </Button>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>

      {(offset > 0 || query.data?.nextOffset != null) && (
        <div className="flex gap-2">
          {offset > 0 && (
            <Button size="sm" variant="outline" onClick={() => setOffset(Math.max(0, offset - 20))}>
              Previous
            </Button>
          )}
          {query.data?.nextOffset != null && (
            <Button size="sm" variant="outline" onClick={() => setOffset(query.data?.nextOffset ?? offset)}>
              Next
            </Button>
          )}
        </div>
      )}
    </main>
  );
}
