import { useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ArticleVideoPlayer } from "@/components/ArticleVideoPlayer";
import { useAdminSession } from "./AdminSession";
import { api } from "./queries";

type Placement = "after-summary" | "after-title";
const statusLabels = {
  queued: "Preparing playback",
  preparing: "Preparing playback",
  live: "Live on ReelCast",
  removing: "Removing playback",
  withdrawn: "Unpublished from ReelCast",
  failed: "Playback could not be prepared",
};
type Publication = {
  requestId: string;
  status: keyof typeof statusLabels;
  lastError: string | null;
};
export type ReelCastPublishing = {
  title: string;
  summary: string | null;
  articleUrl: string;
  activeJobId: string | null;
  enabled: boolean;
  publication: Publication | null;
};
export function publishingInProgress(site?: ReelCastPublishing | null) {
  const status = site?.publication?.status;
  return status === "queued" || status === "preparing" || status === "removing";
}

export function PublishOnReelCast({
  site,
  jobId,
  manifestSha256,
  duration,
  studioPlayed,
  studioPosterMs,
  onChange,
}: {
  site: ReelCastPublishing;
  jobId: string;
  manifestSha256?: string;
  duration: number;
  studioPlayed?: boolean;
  studioPosterMs?: number;
  onChange: () => Promise<unknown>;
}) {
  const { csrf } = useAdminSession();
  const [open, setOpen] = useState(false);
  const [played, setPlayed] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [removeConfirmed, setRemoveConfirmed] = useState(false);
  const [placement, setPlacement] = useState<Placement>("after-summary");
  const [posterMs, setPosterMs] = useState(0);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const video = useRef<HTMLVideoElement>(null);
  const effectivePlayed = Boolean(studioPlayed || played);
  const effectivePosterMs = studioPosterMs ?? posterMs;
  const endpoint = "v2/editorial/videos/jobs/" + encodeURIComponent(jobId) + "/reelcast/";
  const transcript = useQuery({
    queryKey: ["admin", "article-video-preview", jobId, manifestSha256],
    queryFn: ({ signal }) => api<{ data: string }>(endpoint + "preview/transcript", { signal }),
    enabled: open && Boolean(manifestSha256),
    retry: false,
  });
  const action = useMutation({
    mutationFn: async ({ path, body }: { path: string; body?: object }) =>
      api<{ data: Publication }>(endpoint + path, {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: body ? JSON.stringify(body) : undefined,
      }),
    onSuccess: async () => {
      setConfirmed(false);
      setRemoveConfirmed(false);
      setOpen(false);
      setPlayed(false);
      setRequestId(crypto.randomUUID());
      await onChange();
    },
  });
  const publication = site.publication;
  const active = publishingInProgress(site);
  const isLive = publication?.status === "live";
  const canPreview = Boolean(manifestSha256 && !active && !isLive && duration > 0);
  const ready = site.enabled && canPreview;
  const player = transcript.data && (
    <ArticleVideoPlayer
      media={{
        videoUrl: "/api/" + endpoint + "preview/video",
        captionsUrl: "/api/" + endpoint + "preview/captions.vtt",
        transcript: transcript.data.data,
        language: "en",
      }}
      videoRef={video}
      onPlaying={() => setPlayed(true)}
    />
  );

  return (
    <section aria-label="Publish on ReelCast" className="space-y-3 rounded-lg border p-3 text-sm">
      <h4 className="font-semibold">Publish on ReelCast</h4>
      {publication && (
        <p role="status" className="font-medium">
          {statusLabels[publication.status]}
        </p>
      )}
      {publication?.lastError && (
        <p role="alert" className="text-destructive">
          {publication.lastError}
        </p>
      )}
      {action.isError && (
        <p role="alert" className="text-destructive">
          {action.error.message}
        </p>
      )}
      {isLive && (
        <div className="flex flex-wrap items-center gap-2">
          <a className="underline" href={site.articleUrl} target="_blank" rel="noreferrer">
            View article video
          </a>
          <Button size="sm" variant="outline" onClick={() => setRemoveConfirmed(true)}>
            Unpublish
          </Button>
        </div>
      )}
      {isLive && removeConfirmed && (
        <div className="space-y-2 rounded-md border p-3">
          <p>Remove the video from the article?</p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="destructive"
              disabled={action.isPending}
              onClick={() => action.mutate({ path: publication.requestId + "/unpublish" })}
            >
              Confirm unpublish
            </Button>
            <Button size="sm" variant="outline" onClick={() => setRemoveConfirmed(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {!site.enabled && !isLive && (
        <p className="text-muted-foreground">ReelCast publishing is paused.</p>
      )}
      {ready && (
        <div className="space-y-3 border-t pt-3">
          {site.activeJobId && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              A video is already live on this article. Approval replaces it once playback is ready.
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="grid gap-1 text-xs">
              Video placement
              <select
                className="min-h-8 rounded-md border bg-background px-2 text-sm"
                value={placement}
                onChange={(event) => {
                  setPlacement(event.currentTarget.value as Placement);
                  setConfirmed(false);
                }}
              >
                <option value="after-summary">After the article summary</option>
                <option value="after-title">After the article title</option>
              </select>
            </label>
            <div className="text-xs text-muted-foreground">
              Poster at {(effectivePosterMs / 1000).toFixed(1)}s
            </div>
          </div>
          {canPreview && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setOpen(!open);
              }}
            >
              {open ? "Hide article layout preview" : "Preview in article layout"}
            </Button>
          )}
          {open && (
            <div className="space-y-2 rounded-lg border bg-background p-3">
              {transcript.isPending && <p role="status">Loading article preview…</p>}
              {transcript.isError && <p role="alert">{transcript.error.message}</p>}
              {transcript.data && (
                <>
                  <h5 className="font-display text-xl font-bold">{site.title}</h5>
                  {placement === "after-title" && player}
                  {site.summary && (
                    <p className="my-2 max-h-40 overflow-auto whitespace-pre-line">
                      {site.summary}
                    </p>
                  )}
                  {placement === "after-summary" && player}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!effectivePlayed}
                      onClick={() => {
                        const current = video.current;
                        if (!current) return;
                        current.pause();
                        setPosterMs(
                          Math.max(
                            0,
                            Math.min(
                              Math.floor(current.currentTime * 1000),
                              Math.floor(duration * 1000) - 100,
                            ),
                          ),
                        );
                        setConfirmed(false);
                      }}
                    >
                      Use current frame as poster
                    </Button>
                  </div>
                </>
              )}
            </div>
          )}
          <label className="flex items-start gap-2 text-xs">
            <Checkbox
              className="mt-0.5"
              disabled={!effectivePlayed}
              checked={confirmed}
              onCheckedChange={(checked) => setConfirmed(checked === true)}
            />
            <span>
              I reviewed playback, captions, and transcript and approve publishing this video on the
              article.
            </span>
          </label>
          <Button
            size="sm"
            disabled={!confirmed || !effectivePlayed || action.isPending}
            onClick={() =>
              action.mutate({
                path: "approve",
                body: { requestId, manifestSha256, posterMs: effectivePosterMs, placement },
              })
            }
          >
            Approve &amp; publish on ReelCast
          </Button>
        </div>
      )}
    </section>
  );
}
