import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { StudioPage } from "./StudioPage";
import { renderVideoUrl, studioConfigQuery, studioVideosQuery } from "./studio-queries";

const mb = (bytes: number) => (bytes / 1024 / 1024).toFixed(1) + " MB";
const dateTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

/** Every video Studio has saved and checked in Nextcloud. Read only: nothing here publishes. */
export function StudioVideos() {
  const videos = useQuery(studioVideosQuery());
  const config = useQuery(studioConfigQuery());
  const navigate = useNavigate();
  const labelFor = (key: string | null) =>
    key ? (config.data?.data.presets.find((p) => p.key === key)?.label ?? key) : null;

  return (
    <StudioPage>
      <div>
        <h1 className="font-display text-3xl font-semibold sm:text-4xl">Studio videos</h1>
        <p className="text-muted-foreground">
          Every video that Studio saved to Nextcloud and checked. Nothing here is published.
        </p>
      </div>
      {videos.isPending && <p className="text-muted-foreground">Loading videos…</p>}
      {videos.isError && (
        <p role="alert" className="text-destructive">
          {videos.error.message}
        </p>
      )}
      {videos.data && videos.data.data.length === 0 && (
        <p className="text-muted-foreground">
          No saved videos yet. Render a master from a project and it appears here.
        </p>
      )}
      <ul className="grid gap-2">
        {videos.data?.data.map((video) => (
          <li key={video.id} className="grid gap-2 rounded-md border p-3 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="grid gap-0.5">
                <span className="font-medium">{video.title}</span>
                <span className="text-muted-foreground">
                  {video.role === "master" ? "Master" : (labelFor(video.preset) ?? "Other format")}
                  {` · ${video.width}×${video.height} · ${(video.durationMs / 1000).toFixed(1)} s · ${mb(video.bytes)}`}
                </span>
                <span className="text-muted-foreground">
                  Checked {dateTime.format(new Date(video.verifiedAt))}
                  {video.articles.length > 0
                    ? ` · linked to ${video.articles.length} article${video.articles.length === 1 ? "" : "s"}`
                    : ""}
                </span>
                <span className="break-all text-xs text-muted-foreground">
                  Nextcloud: {video.path}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" asChild>
                  <a
                    href={renderVideoUrl(video.projectId, video.renderId)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open video
                  </a>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void navigate({ to: "/v2/studio/$id", params: { id: video.projectId } })
                  }
                >
                  Open project
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </StudioPage>
  );
}
