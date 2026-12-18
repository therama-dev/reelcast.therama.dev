import { useTransient } from "./use-transient";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useAdminSession } from "../AdminSession";
import { renderVideoUrl, studioRendersQuery, studioWrite } from "./studio-queries";
import type { StudioConfig, StudioRender } from "./studio-types";

const stageLabel: Record<StudioRender["stage"], string> = {
  narration: "Making the voice",
  compose: "Preparing pictures and clips",
  encode: "Encoding the video",
  validation: "Checking the video",
  archive: "Saving to storage",
};
const mb = (bytes: number) => (bytes / 1024 / 1024).toFixed(1) + " MB";

function status(render: StudioRender) {
  if (render.status === "queued") return "Waiting for the renderer";
  if (render.status === "running") return stageLabel[render.stage];
  if (render.status === "completed") return "Ready";
  if (render.status === "cancelled") return "Cancelled";
  return "Failed";
}

const renderLabel = (kind: string) =>
  kind === "master"
    ? "Master"
    : kind === "draft"
      ? "Preview"
      : kind === "narration"
        ? "Voice"
        : kind === "derivative"
          ? "Other format"
          : kind;

export function StudioRenders({
  projectId,
  orientation,
  presets = [],
}: {
  projectId: string;
  orientation: "landscape" | "vertical";
  presets?: StudioConfig["presets"];
}) {
  const { csrf } = useAdminSession();
  const cache = useQueryClient();
  const renders = useQuery(studioRendersQuery(projectId));
  const [error, setError] = useTransient();
  const [playing, setPlaying] = useState<string>();
  const items = renders.data?.data ?? [];
  const refresh = () =>
    cache.invalidateQueries({ queryKey: studioRendersQuery(projectId).queryKey });
  const start = useMutation({
    mutationFn: (kind: "draft" | "master") =>
      studioWrite(csrf, "POST", `/projects/${projectId}/renders`, {
        requestId: crypto.randomUUID(),
        kind,
      }),
    onMutate: () => setError(undefined),
    onSuccess: () => void refresh(),
    onError: (e) => setError(e instanceof Error ? e.message : "The render could not be started."),
  });
  const cancel = useMutation({
    mutationFn: (id: string) =>
      studioWrite(csrf, "POST", `/projects/${projectId}/renders/${id}/cancel`),
    onSuccess: () => void refresh(),
    onError: (e) => setError(e instanceof Error ? e.message : "That could not be cancelled."),
  });
  const derive = useMutation({
    mutationFn: (v: { masterId: string; preset: string }) =>
      studioWrite(csrf, "POST", `/projects/${projectId}/renders/${v.masterId}/derivatives`, {
        requestId: crypto.randomUUID(),
        preset: v.preset,
      }),
    onMutate: () => setError(undefined),
    onSuccess: () => void refresh(),
    onError: (e) => setError(e instanceof Error ? e.message : "That format could not be started."),
  });
  const active = (kind: string) =>
    items.some((r) => r.kind === kind && (r.status === "queued" || r.status === "running"));
  const shown = items.find((r) => r.id === playing);

  return (
    <section className="grid gap-3" aria-labelledby="studio-renders-heading">
      <h2 id="studio-renders-heading" className="text-lg font-semibold">
        Videos
      </h2>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={start.isPending || active("draft")}
          onClick={() => start.mutate("draft")}
        >
          Render a preview
        </Button>
        <Button
          disabled={start.isPending || active("master")}
          onClick={() => start.mutate("master")}
        >
          Render the {orientation === "landscape" ? "1920×1080" : "1080×1920"} master
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        A preview is half size and quick. The master is checked and saved to Nextcloud. Nothing is
        published from here. Render from the saved version, so save your changes first.
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {shown && (
        <video
          key={shown.id}
          controls
          autoPlay
          className="max-h-[70vh] w-full rounded-md bg-black"
          src={renderVideoUrl(projectId, shown.id)}
        />
      )}
      <ul className="grid gap-2">
        {items.map((render) => (
          <li
            key={render.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm"
          >
            <div className="grid gap-0.5">
              <span className="font-medium">
                {render.kind === "derivative" && render.preset
                  ? (presets.find((p) => p.key === render.preset)?.label ?? render.preset)
                  : renderLabel(render.kind)}
                {render.artifact
                  ? render.kind === "narration"
                    ? ` · ${render.artifact.duration.toFixed(1)} s · audio only`
                    : ` · ${render.artifact.width}×${render.artifact.height} · ${render.artifact.duration.toFixed(1)} s · ${mb(render.artifact.bytes)}`
                  : ""}
              </span>
              <span
                className={
                  render.status === "failed" ? "text-destructive" : "text-muted-foreground"
                }
              >
                {status(render)}
                {render.status === "failed" && render.lastError ? `: ${render.lastError}` : ""}
                {" · "}
                {new Date(render.createdAt).toLocaleString()}
              </span>
              {render.status === "completed" && render.kind === "master" && render.videoPath && (
                <span className="break-all text-xs text-muted-foreground">
                  Saved in Nextcloud: {render.videoPath}
                </span>
              )}
            </div>
            {render.kind === "master" &&
              render.status === "completed" &&
              render.archiveStatus === "verified" &&
              presets.length > 0 && (
                <div className="flex w-full flex-wrap items-center gap-2 text-xs">
                  <span className="text-muted-foreground">Other formats:</span>
                  {presets.map((preset) => (
                    <Button
                      key={preset.key}
                      size="sm"
                      variant="outline"
                      disabled={derive.isPending}
                      onClick={() => derive.mutate({ masterId: render.id, preset: preset.key })}
                    >
                      {preset.label}
                    </Button>
                  ))}
                </div>
              )}
            <div className="flex gap-2">
              {render.status === "completed" && (
                <Button size="sm" variant="outline" onClick={() => setPlaying(render.id)}>
                  Play
                </Button>
              )}
              {render.status === "queued" && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={cancel.isPending}
                  onClick={() => cancel.mutate(render.id)}
                >
                  Cancel
                </Button>
              )}
            </div>
          </li>
        ))}
        {!renders.isPending && items.length === 0 && (
          <li className="text-sm text-muted-foreground">No videos yet.</li>
        )}
      </ul>
    </section>
  );
}
