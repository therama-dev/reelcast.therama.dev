import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAdminSession } from "./AdminSession";
import { api } from "./queries";

type Platform = "x" | "threads" | "instagram" | "youtube";
type ContentType = "article" | "video";
type AutoPostStatus = "queued" | "posting" | "posted" | "failed";

type CandidateItem = {
  contentType: ContentType;
  articleId: string;
  videoJobId: string | null;
  title: string;
  source: string;
  mediaSource: "memory_image" | "nextcloud_video";
  createdAt: string;
};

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
  postedAt?: string | null;
  createdAt: string;
};

type RunnerSummary = {
  sessionValid: boolean | null;
  lastCheckedAt: string | null;
  postedToday: number;
  dailyLimit: number;
  minSpacingMinutes: number;
};

type AutoPostResponse = {
  runner: RunnerSummary;
  data: AutoPostItem[];
  nextOffset: number | null;
};

const autoPostKey = ["admin", "social-auto-post"] as const;
const candidatesKey = ["admin", "social-auto-post-candidates"] as const;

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
  const [candidateInput, setCandidateInput] = useState("");
  const [candidateSearch, setCandidateSearch] = useState("");
  const [candidateType, setCandidateType] = useState<ContentType | "all">("all");
  const [offset, setOffset] = useState(0);

  const candidates = useQuery({
    queryKey: [...candidatesKey, candidateType, candidateSearch],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ type: candidateType });
      if (candidateSearch) params.set("q", candidateSearch);
      return api<{ data: CandidateItem[] }>("v2/editorial/auto-post/candidates?" + params, { signal });
    },
  });

  const query = useQuery({
    queryKey: [...autoPostKey, platform, statusFilter, typeFilter, offset],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({
        platform,
        status: statusFilter,
        type: typeFilter,
        offset: String(offset),
      });
      return api<AutoPostResponse>("v2/editorial/auto-post?" + params, { signal });
    },
  });

  const queueItem = useMutation({
    mutationFn: (item: CandidateItem) =>
      api<{ queued: boolean; id: string | null }>("v2/editorial/auto-post/queue", {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({
          platform,
          contentType: item.contentType,
          articleId: item.articleId,
          videoJobId: item.videoJobId,
          caption: item.title,
        }),
      }),
    onSuccess: () => cache.invalidateQueries({ queryKey: autoPostKey }),
  });

  const runItem = useMutation({
    mutationFn: (id: string) =>
      api<{ status: string; postUrl?: string }>("v2/editorial/auto-post/" + encodeURIComponent(id) + "/run", {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ dryRun: false }),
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

  const busy = queueItem.isPending || runItem.isPending || removeItem.isPending;
  const runner = query.data?.runner;

  function submitCandidateSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCandidateSearch(candidateInput.trim());
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-7 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold sm:text-4xl">Social Auto-Post</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Search any ready article or Nextcloud video, queue it for posting, and publish via your Reelcast browser session.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={runner?.sessionValid ? "secondary" : "outline"} className="px-3 py-1 text-xs">
            {runner?.sessionValid === true
              ? "X Session: Connected"
              : runner?.sessionValid === false
                ? "X Session: Login Required"
                : "X Session: Run `npm run social:verify -- x`"}
          </Badge>
          <Badge variant="outline" className="px-3 py-1 text-xs">
            Today: {runner ? `${runner.postedToday} / ${runner.dailyLimit}` : "0 / 8"}
          </Badge>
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

      {/* 1. Search & Select Any Article or Video */}
      <section className="space-y-3 rounded-xl border bg-card p-4" aria-label="Select content to post">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold">1. Search &amp; Queue Any Article or Video</h2>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Candidate media filter">
            {(["all", "article", "video"] as const).map((kind) => (
              <Button
                key={kind}
                size="sm"
                variant={candidateType === kind ? "secondary" : "ghost"}
                aria-pressed={candidateType === kind}
                onClick={() => setCandidateType(kind)}
              >
                {kind === "all" ? "All" : kind === "article" ? "Articles (JPG)" : "Videos (MP4)"}
              </Button>
            ))}
          </div>
        </div>

        <form className="flex flex-wrap items-end gap-2" onSubmit={submitCandidateSearch}>
          <Input
            type="search"
            className="min-w-0 flex-1"
            value={candidateInput}
            onChange={(event) => setCandidateInput(event.target.value)}
            placeholder="Search any article title or ID…"
            maxLength={512}
          />
          <Button type="submit" size="sm">
            Search
          </Button>
        </form>

        {candidates.isError && (
          <p className="text-sm text-destructive" role="alert">
            {candidates.error.message}
          </p>
        )}
        {queueItem.isError && (
          <p className="text-sm text-destructive" role="alert">
            {queueItem.error.message}
          </p>
        )}
        {queueItem.isSuccess && (
          <p className="text-sm text-muted-foreground" role="status">
            {queueItem.data.queued ? "Added to queue below." : "Already in queue for this platform."}
          </p>
        )}
        {candidates.isPending && (
          <p className="text-sm text-muted-foreground" role="status">
            Loading articles and videos…
          </p>
        )}

        <ul className="divide-y rounded-lg border empty:hidden">
          {candidates.data?.data.map((item) => (
            <li
              key={`${item.contentType}-${item.articleId}-${item.videoJobId ?? "img"}`}
              className="flex flex-wrap items-center justify-between gap-3 p-3"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="gap-1">
                    {item.contentType === "video" ? (
                      <Film className="size-3" aria-hidden="true" />
                    ) : (
                      <ImageIcon className="size-3" aria-hidden="true" />
                    )}
                    {item.mediaSource === "nextcloud_video" ? "Nextcloud MP4" : "In-Memory JPG"}
                  </Badge>
                  <span className="text-xs text-muted-foreground">{item.source}</span>
                </div>
                <p className="break-words text-sm font-medium">{item.title}</p>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => queueItem.mutate(item)}
              >
                <Plus className="mr-1.5 size-3.5" aria-hidden="true" />
                Queue for {platform.toUpperCase()}
              </Button>
            </li>
          ))}
        </ul>
      </section>

      {/* 2. Queue & History */}
      <section className="space-y-3" aria-label="Auto-Post Queue">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold">2. Auto-Post Queue</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Status filter">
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
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Content type">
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
                  {kind === "all" ? "All media" : kind === "article" ? "Articles" : "Videos"}
                </Button>
              ))}
            </div>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          To publish queued items from your Mac Reelcast Chrome profile, run{" "}
          <code className="rounded bg-muted px-1.5 py-0.5">npm run social:post -- {platform}</code> in{" "}
          <code className="rounded bg-muted px-1.5 py-0.5">ott-ingest</code>.
        </p>

        {query.isError && (
          <p className="text-sm text-destructive" role="alert">
            {query.error.message}
          </p>
        )}
        {runItem.isError && (
          <p className="text-sm text-destructive" role="alert">
            {runItem.error.message}
          </p>
        )}
        {query.isPending && (
          <p className="text-sm text-muted-foreground" role="status">
            Loading auto-post queue…
          </p>
        )}
        {query.data?.data.length === 0 && (
          <p className="rounded-lg border p-4 text-sm text-muted-foreground">
            No items in this view. Search and queue an article or video above.
          </p>
        )}

        <ul className="divide-y rounded-xl border bg-card empty:hidden">
          {query.data?.data.map((item) => (
            <li key={item.id} className="space-y-2 p-4">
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

                <div className="flex flex-wrap items-center gap-1.5">
                  {item.postUrl && (
                    <Button size="sm" variant="outline" asChild>
                      <a href={item.postUrl} target="_blank" rel="noreferrer">
                        <ExternalLink className="mr-1.5 size-3.5" aria-hidden="true" />
                        View post
                      </a>
                    </Button>
                  )}
                  {item.status !== "posted" && (
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => runItem.mutate(item.id)}
                    >
                      <Send className="mr-1.5 size-3.5" aria-hidden="true" />
                      {item.status === "failed" ? "Retry" : "Post Now"}
                    </Button>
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
      </section>
    </main>
  );
}
