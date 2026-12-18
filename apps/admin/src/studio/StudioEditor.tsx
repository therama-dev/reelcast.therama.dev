import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAdminSession } from "../AdminSession";
import { StudioMediaPanel } from "./StudioMedia";
import { StudioRenders } from "./StudioRenders";
import { StudioScriptPanel } from "./StudioScript";
import { StudioTagsPanel } from "./StudioTags";
import { StudioPreview } from "./StudioPreview";
import { StudioSettingsForm } from "./StudioSettingsForm";
import {
  studioConfigQuery,
  studioDefaultsQuery,
  studioKey,
  studioProjectQuery,
  studioWrite,
} from "./studio-queries";
import type { Orientation, StudioDefaults, StudioProject, StudioSettings } from "./studio-types";

export function StudioEditor() {
  const { id } = useParams({ strict: false }) as { id: string };
  const { csrf } = useAdminSession();
  const cache = useQueryClient();
  const navigate = useNavigate();
  const project = useQuery(studioProjectQuery(id));
  const config = useQuery(studioConfigQuery());
  const defaults = useQuery(studioDefaultsQuery());
  const [title, setTitle] = useState("");
  const [orientation, setOrientation] = useState<Orientation>("landscape");
  const [settings, setSettings] = useState<StudioSettings>();
  const [notice, setNotice] = useState<string>();
  const saved = project.data?.data;

  // Load the saved project into the form, and again after every successful save or reload (the revision changes).
  useEffect(() => {
    if (!saved) return;
    setTitle(saved.title);
    setOrientation(saved.orientation);
    setSettings(saved.settings);
  }, [saved?.id, saved?.revision]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useMutation({
    mutationFn: () =>
      studioWrite<{ data: StudioProject }>(csrf, "PATCH", `/projects/${id}`, {
        revision: saved!.revision,
        title,
        orientation,
        settings,
        voice: settings!.narration.voice,
        audioSpeed: settings!.narration.audioSpeed,
      }),
    onSuccess: ({ data }) => {
      setNotice("Saved.");
      cache.setQueryData(studioProjectQuery(id).queryKey, { data });
      void cache.invalidateQueries({ queryKey: [...studioKey, "projects"] });
    },
    onError: () => setNotice(undefined),
  });
  const saveDefaults = useMutation({
    mutationFn: () =>
      studioWrite<{ data: StudioDefaults }>(csrf, "PUT", "/defaults", {
        version: defaults.data!.data.version,
        settings,
      }),
    onSuccess: ({ data }) => {
      setNotice(
        `Saved as defaults (version ${data.version}). Existing projects keep their own settings.`,
      );
      cache.setQueryData(studioDefaultsQuery().queryKey, { data });
    },
    onError: () => setNotice(undefined),
  });
  const duplicate = useMutation({
    mutationFn: () =>
      studioWrite<{ data: StudioProject }>(csrf, "POST", `/projects/${id}/duplicate`, {
        requestId: crypto.randomUUID(),
      }),
    onSuccess: ({ data }) => {
      void cache.invalidateQueries({ queryKey: [...studioKey, "projects"] });
      void navigate({ to: "/v2/studio/$id", params: { id: data.id } });
    },
  });
  const archive = useMutation({
    mutationFn: () => studioWrite(csrf, "DELETE", `/projects/${id}`),
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: [...studioKey, "projects"] });
      void navigate({ to: "/v2/studio" });
    },
  });

  if (project.error)
    return (
      <p role="alert" className="text-destructive">
        {project.error.message}
      </p>
    );
  if (!saved || !settings) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const dirty =
    title !== saved.title ||
    orientation !== saved.orientation ||
    JSON.stringify(settings) !== JSON.stringify(saved.settings);
  const error = save.error ?? saveDefaults.error ?? duplicate.error ?? archive.error;
  const stale = save.error && "status" in save.error && save.error.status === 409;
  const busy = save.isPending || saveDefaults.isPending || duplicate.isPending || archive.isPending;

  function resetToDefaults() {
    if (!defaults.data) return;
    setSettings({
      ...defaults.data.data.settings,
      title: { ...defaults.data.data.settings.title, text: settings!.title.text },
    });
    setNotice("Settings reset to the current defaults. Save to keep them.");
  }
  return (
    <div className="grid gap-6">
      <div>
        <button
          type="button"
          className="text-sm text-muted-foreground underline"
          onClick={() => void navigate({ to: "/v2/studio" })}
        >
          ← All projects
        </button>
        <h1 className="mt-1 font-display text-3xl font-semibold">{saved.title}</h1>
        <p className="text-sm text-muted-foreground">
          Revision {saved.revision} · created with defaults version{" "}
          {saved.defaultsVersion ?? "none"}
          {saved.articleUrl && (
            <>
              {" "}
              · source{" "}
              <a
                className="underline"
                href={saved.articleUrl}
                rel="noreferrer noopener"
                target="_blank"
              >
                link
              </a>
            </>
          )}
        </p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="grid gap-4">
          <label className="grid gap-1 text-sm">
            Title
            <Input
              value={title}
              maxLength={200}
              disabled={busy}
              onChange={(e) => setTitle(e.currentTarget.value)}
            />
          </label>
          <label className="grid max-w-xs gap-1 text-sm">
            Format
            <select
              className="rounded-md border bg-background px-3 py-2"
              value={orientation}
              disabled={busy}
              onChange={(e) => setOrientation(e.currentTarget.value as Orientation)}
            >
              <option value="landscape">16:9 landscape, 1920×1080</option>
              <option value="vertical">9:16 vertical, 1080×1920</option>
            </select>
          </label>
          <StudioMediaPanel
            projectId={id}
            hasArticle={Boolean(saved?.articleId)}
            config={config.data?.data}
            locked={busy}
          />
          <StudioScriptPanel
            projectId={id}
            revision={saved.revision}
            input={saved.input}
            locked={busy}
          />
          <StudioTagsPanel projectId={id} locked={busy} />
          <StudioRenders
            projectId={id}
            orientation={orientation}
            presets={config.data?.data.presets}
          />
          <StudioSettingsForm
            settings={settings}
            onChange={setSettings}
            config={config.data?.data}
            disabled={busy}
          />
        </div>
        <aside className="grid content-start gap-4 lg:sticky lg:top-20">
          <StudioPreview settings={settings} orientation={orientation} config={config.data?.data} />
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => save.mutate()} disabled={!dirty || busy}>
              {save.isPending ? "Saving…" : "Save"}
            </Button>
            <Button variant="outline" onClick={resetToDefaults} disabled={busy || !defaults.data}>
              Reset to defaults
            </Button>
            <Button
              variant="outline"
              onClick={() => saveDefaults.mutate()}
              disabled={busy || !defaults.data}
            >
              Save as defaults
            </Button>
            <Button variant="outline" onClick={() => duplicate.mutate()} disabled={busy}>
              Duplicate
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                if (window.confirm("Archive this project? Nothing is deleted from storage."))
                  archive.mutate();
              }}
              disabled={busy}
            >
              Archive
            </Button>
          </div>
          {dirty && <p className="text-sm text-muted-foreground">You have unsaved changes.</p>}
          {notice && (
            <p role="status" className="text-sm">
              {notice}
            </p>
          )}
          {error && (
            <div role="alert" className="grid gap-2 text-sm text-destructive">
              <p>{error.message}</p>
              {stale && (
                <div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      save.reset();
                      void project.refetch();
                    }}
                  >
                    Reload the latest version
                  </Button>
                </div>
              )}
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Script, narration and rendering arrive in the next Studio phases.
          </p>
        </aside>
      </div>
    </div>
  );
}
