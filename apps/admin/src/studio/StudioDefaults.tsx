import { StudioPage } from "./StudioPage";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useAdminSession } from "../AdminSession";
import { StudioPreview } from "./StudioPreview";
import { StudioSettingsForm } from "./StudioSettingsForm";
import { studioConfigQuery, studioDefaultsQuery, studioWrite } from "./studio-queries";
import type { Orientation, StudioDefaults as Defaults, StudioSettings } from "./studio-types";

export function StudioDefaults() {
  const { csrf } = useAdminSession();
  const cache = useQueryClient();
  const defaults = useQuery(studioDefaultsQuery());
  const config = useQuery(studioConfigQuery());
  const [settings, setSettings] = useState<StudioSettings>();
  const [orientation, setOrientation] = useState<Orientation>("landscape");
  const current = defaults.data?.data;
  useEffect(() => {
    if (current) setSettings(current.settings);
  }, [current?.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = useMutation({
    mutationFn: () =>
      studioWrite<{ data: Defaults }>(csrf, "PUT", "/defaults", {
        version: current!.version,
        settings,
      }),
    onSuccess: ({ data }) => cache.setQueryData(studioDefaultsQuery().queryKey, { data }),
  });
  if (defaults.error)
    return (
      <StudioPage>
        <p role="alert" className="text-destructive">
          {defaults.error.message}
        </p>
      </StudioPage>
    );
  if (!current || !settings) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const dirty = JSON.stringify(settings) !== JSON.stringify(current.settings);
  return (
    <StudioPage>
      <div>
        <h1 className="font-display text-3xl font-semibold sm:text-4xl">Studio defaults</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          New projects copy these settings. Changing them never alters existing projects.
          {current.version > 0
            ? ` Version ${current.version}.`
            : " Not saved yet, showing the built-in values."}
        </p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <StudioSettingsForm
          settings={settings}
          onChange={setSettings}
          config={config.data?.data}
          disabled={save.isPending}
        />
        <aside className="grid content-start gap-4 lg:sticky lg:top-20">
          <label className="grid max-w-xs gap-1 text-sm">
            Preview format
            <select
              className="rounded-md border bg-background px-3 py-2"
              value={orientation}
              onChange={(e) => setOrientation(e.currentTarget.value as Orientation)}
            >
              <option value="landscape">16:9 landscape</option>
              <option value="vertical">9:16 vertical</option>
            </select>
          </label>
          <StudioPreview settings={settings} orientation={orientation} config={config.data?.data} />
          <div className="flex gap-2">
            <Button onClick={() => save.mutate()} disabled={!dirty || save.isPending}>
              {save.isPending ? "Saving…" : "Save defaults"}
            </Button>
            <Button
              variant="outline"
              onClick={() => setSettings(current.settings)}
              disabled={!dirty || save.isPending}
            >
              Discard changes
            </Button>
          </div>
          {save.isSuccess && !dirty && (
            <p role="status" className="text-sm">
              Saved as version {current.version}.
            </p>
          )}
          {save.error && (
            <p role="alert" className="text-sm text-destructive">
              {save.error.message}
            </p>
          )}
        </aside>
      </div>
    </StudioPage>
  );
}
