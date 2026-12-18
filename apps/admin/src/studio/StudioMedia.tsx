import { useTransient } from "./use-transient";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAdminSession } from "../AdminSession";
import { mediaUrl, studioMediaQuery, studioUpload, studioWrite } from "./studio-queries";
import { itemSeconds } from "./studio-timing";
import type { StudioConfig, StudioMedia as Media } from "./studio-types";

const mb = (bytes: number) => (bytes / 1024 / 1024).toFixed(1) + " MB";

export function StudioMediaPanel({
  projectId,
  hasArticle,
  config,
  locked,
}: {
  projectId: string;
  hasArticle: boolean;
  config?: StudioConfig;
  locked: boolean;
}) {
  const { csrf } = useAdminSession();
  const cache = useQueryClient();
  const media = useQuery(studioMediaQuery(projectId));
  const [error, setError] = useTransient();
  const [status, setStatus] = useState<string>();
  const [url, setUrl] = useState("");
  const imageInput = useRef<HTMLInputElement>(null);
  const clipInput = useRef<HTMLInputElement>(null);
  const items = media.data?.data ?? [];
  const limits = config?.limits;
  const total = items.reduce((sum, item) => sum + itemSeconds(item), 0);
  const narrationTimed = items.filter(
    (item) => item.kind === "image" && item.timing.mode !== "fixed",
  ).length;
  const refresh = () => cache.invalidateQueries({ queryKey: studioMediaQuery(projectId).queryKey });
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : "That did not work.");

  const upload = useMutation({
    mutationFn: async ({ files, kind }: { files: File[]; kind: "image" | "clip" }) => {
      for (const [index, file] of files.entries()) {
        const cap = kind === "clip" ? limits?.maxClipBytes : limits?.maxImageBytes;
        if (cap && file.size > cap)
          throw new Error(`${file.name} is ${mb(file.size)}. The limit is ${mb(cap)}.`);
        setStatus(`Uploading ${file.name} (${index + 1} of ${files.length})…`);
        await studioUpload(
          csrf,
          `/projects/${projectId}/media?kind=${kind}&name=${encodeURIComponent(file.name.slice(0, 200))}`,
          file,
        );
        await refresh();
      }
    },
    onMutate: () => setError(undefined),
    onError: fail,
    onSettled: () => setStatus(undefined),
  });
  const importFrom = useMutation({
    mutationFn: (body: { from: "article" } | { from: "url"; url: string }) =>
      studioWrite(csrf, "POST", `/projects/${projectId}/media/import`, body),
    onMutate: () => setError(undefined),
    onSuccess: () => {
      setUrl("");
      void refresh();
    },
    onError: fail,
  });
  const patch = useMutation({
    mutationFn: ({ id, body }: { id: string; body: object }) =>
      studioWrite(csrf, "PATCH", `/projects/${projectId}/media/${id}`, body),
    onMutate: () => setError(undefined),
    onSuccess: () => void refresh(),
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: (id: string) => studioWrite(csrf, "DELETE", `/projects/${projectId}/media/${id}`),
    onMutate: () => setError(undefined),
    onSuccess: () => void refresh(),
    onError: fail,
  });
  const reorder = useMutation({
    mutationFn: (ids: string[]) =>
      studioWrite(csrf, "PUT", `/projects/${projectId}/media/order`, { ids }),
    onMutate: () => setError(undefined),
    onSuccess: () => void refresh(),
    onError: fail,
  });

  const busy =
    upload.isPending ||
    importFrom.isPending ||
    patch.isPending ||
    remove.isPending ||
    reorder.isPending;
  const move = (index: number, by: -1 | 1) => {
    const ids = items.map((item) => item.id);
    [ids[index], ids[index + by]] = [ids[index + by], ids[index]];
    reorder.mutate(ids);
  };
  const full = limits ? items.length >= limits.maxItems : false;
  const over = limits ? total > limits.maxTotalSeconds : false;
  const pick = (kind: "image" | "clip") => (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.currentTarget.files ?? []);
    e.currentTarget.value = "";
    if (files.length) upload.mutate({ files, kind });
  };

  return (
    <section className="grid gap-3" aria-labelledby="studio-media-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="studio-media-heading" className="text-lg font-semibold">
          Pictures and clips
        </h2>
        <p className={"text-sm " + (over ? "text-destructive" : "text-muted-foreground")}>
          {items.length}
          {limits ? ` of ${limits.maxItems}` : ""} items ·{" "}
          {narrationTimed === 0
            ? `${total.toFixed(1)} s${limits ? ` of ${limits.maxTotalSeconds} s` : ""}`
            : narrationTimed === items.length
              ? "timed to the narration"
              : `${total.toFixed(1)} s plus ${narrationTimed} timed to the narration`}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          ref={imageInput}
          type="file"
          multiple
          hidden
          accept="image/jpeg,image/png,image/webp,image/avif"
          aria-label="Choose pictures"
          onChange={pick("image")}
        />
        <input
          ref={clipInput}
          type="file"
          multiple
          hidden
          accept="video/mp4,video/quicktime,video/webm"
          aria-label="Choose clips"
          onChange={pick("clip")}
        />
        <Button
          variant="outline"
          disabled={busy || locked || full}
          onClick={() => imageInput.current?.click()}
        >
          Add pictures
        </Button>
        <Button
          variant="outline"
          disabled={busy || locked || full}
          onClick={() => clipInput.current?.click()}
        >
          Add clips
        </Button>
        {hasArticle && (
          <Button
            variant="outline"
            disabled={busy || locked || full}
            onClick={() => importFrom.mutate({ from: "article" })}
          >
            Use the article picture
          </Button>
        )}
      </div>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (url.trim()) importFrom.mutate({ from: "url", url: url.trim() });
        }}
      >
        <label className="grid min-w-64 flex-1 gap-1 text-sm">
          Picture from a web address
          <Input
            type="url"
            value={url}
            placeholder="https://"
            disabled={busy || locked || full}
            onChange={(e) => setUrl(e.currentTarget.value)}
          />
        </label>
        <Button type="submit" variant="outline" disabled={busy || locked || full || !url.trim()}>
          Add
        </Button>
      </form>
      {limits && (
        <p className="text-xs text-muted-foreground">
          Pictures up to {mb(limits.maxImageBytes)}. Clips up to {mb(limits.maxClipBytes)} and{" "}
          {limits.maxClipSeconds} s. Check that you have the right to use everything you add.
        </p>
      )}
      {status && (
        <p role="status" className="text-sm">
          {status}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {over && (
        <p role="alert" className="text-sm text-destructive">
          The items add up to more than the {limits?.maxTotalSeconds} second limit. Shorten or
          remove some.
        </p>
      )}
      {media.isPending && <p className="text-sm text-muted-foreground">Loading…</p>}
      {!media.isPending && items.length === 0 && (
        <p className="text-sm text-muted-foreground">No pictures or clips yet.</p>
      )}
      <ol className="grid gap-2">
        {items.map((item, index) => (
          <li key={item.id} className="grid grid-cols-[auto_1fr_auto] gap-3 rounded-md border p-2">
            {item.hasThumb ? (
              <img
                src={mediaUrl(projectId, item.id, "thumb")}
                alt=""
                width={96}
                height={64}
                className="h-16 w-24 rounded object-cover"
                loading="lazy"
              />
            ) : (
              <div className="h-16 w-24 rounded bg-muted" />
            )}
            <div className="grid min-w-0 gap-1 text-sm">
              <p className="truncate font-medium">
                {index + 1}. {item.name ?? (item.kind === "clip" ? "Clip" : "Picture")}
              </p>
              <p className="text-xs text-muted-foreground">
                {item.kind === "clip" ? "Clip" : "Picture"} · {item.width}×{item.height} ·{" "}
                {mb(item.bytes)}
                {item.kind === "clip" && item.durationMs
                  ? ` · ${(item.durationMs / 1000).toFixed(1)} s`
                  : ""}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1">
                  Fit
                  <select
                    className="rounded-md border bg-background px-2 py-1"
                    value={item.fit}
                    disabled={busy || locked}
                    onChange={(e) =>
                      patch.mutate({ id: item.id, body: { fit: e.currentTarget.value } })
                    }
                  >
                    <option value="blur-pad">Blurred sides</option>
                    <option value="cover">Fill the frame</option>
                    <option value="contain">Whole picture</option>
                  </select>
                </label>
                {item.kind === "image" && item.timing.mode === "fixed" && (
                  <label className="flex items-center gap-1">
                    Seconds
                    <Input
                      className="w-20"
                      type="number"
                      min={0.5}
                      max={60}
                      step={0.5}
                      defaultValue={item.timing.seconds}
                      disabled={busy || locked}
                      onBlur={(e) => {
                        const seconds = Number(e.currentTarget.value);
                        if (
                          seconds >= 0.5 &&
                          seconds <= 60 &&
                          item.timing.mode === "fixed" &&
                          seconds !== item.timing.seconds
                        )
                          patch.mutate({
                            id: item.id,
                            body: { timing: { mode: "fixed", seconds } },
                          });
                      }}
                    />
                  </label>
                )}
                {item.kind === "image" && item.timing.mode !== "fixed" && (
                  <span className="text-muted-foreground">Timed to the narration</span>
                )}
                {item.kind === "clip" && item.clip && (
                  <>
                    <label className="flex items-center gap-1">
                      From
                      <Input
                        className="w-20"
                        type="number"
                        min={0}
                        step={0.1}
                        defaultValue={item.clip.inSec}
                        disabled={busy || locked}
                        onBlur={(e) =>
                          item.clip &&
                          Number(e.currentTarget.value) !== item.clip.inSec &&
                          patch.mutate({
                            id: item.id,
                            body: { clip: { ...item.clip, inSec: Number(e.currentTarget.value) } },
                          })
                        }
                      />
                    </label>
                    <label className="flex items-center gap-1">
                      To
                      <Input
                        className="w-20"
                        type="number"
                        min={0.1}
                        step={0.1}
                        defaultValue={item.clip.outSec}
                        disabled={busy || locked}
                        onBlur={(e) =>
                          item.clip &&
                          Number(e.currentTarget.value) !== item.clip.outSec &&
                          patch.mutate({
                            id: item.id,
                            body: { clip: { ...item.clip, outSec: Number(e.currentTarget.value) } },
                          })
                        }
                      />
                    </label>
                  </>
                )}
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <Button
                size="icon"
                variant="ghost"
                aria-label={`Move ${index + 1} up`}
                disabled={busy || locked || index === 0}
                onClick={() => move(index, -1)}
              >
                <ArrowUp className="size-4" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label={`Move ${index + 1} down`}
                disabled={busy || locked || index === items.length - 1}
                onClick={() => move(index, 1)}
              >
                <ArrowDown className="size-4" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label={`Remove ${index + 1}`}
                disabled={busy || locked}
                onClick={() => remove.mutate(item.id)}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
