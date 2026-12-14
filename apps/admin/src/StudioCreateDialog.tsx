import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ImagePlus, Search, Sparkles, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { api } from "./queries";
import { canAbortGeneration } from "./studio-platforms";
import {
  dateText,
  ProgressIcon,
  selectClass,
  studioKey,
  videoBase,
  type History,
} from "./StudioHistory";

export type Article = {
  articleId: string;
  title: string;
  publisher: string;
  articleUrl: string;
  imageUrl: string | null;
  summary: string | null;
};

export type GenerationOptions = { article: Article; voice: string; audioSpeed: number };

type Write = { path: string; body?: object };

export async function imageBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("The custom image could not be read."));
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1]);
    reader.readAsDataURL(file);
  });
}

export function ImageDropzone({
  onChange,
  compact = false,
}: {
  onChange: (file?: File) => void;
  compact?: boolean;
}) {
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const handleFile = (file?: File) => {
    if (!file) {
      if (preview) URL.revokeObjectURL(preview);
      setPreview(null);
      setFileName(null);
      setError("");
      onChange(undefined);
      return;
    }
    const invalid =
      !/\.(avif|png|jpe?g|webp)$/i.test(file.name) || file.size === 0 || file.size > 20_000_000;
    if (invalid) {
      setError("Choose a JPEG, PNG, WebP or AVIF up to 20 MB.");
      onChange(undefined);
      return;
    }
    if (preview) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(file));
    setFileName(file.name);
    setError("");
    onChange(file);
  };

  return (
    <div className="space-y-1.5">
      <label
        className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed transition-colors ${
          dragging
            ? "border-primary bg-primary/5"
            : "border-border hover:border-primary/50 hover:bg-muted/30"
        } ${compact ? "p-3" : "p-4"} text-center text-sm`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          handleFile(event.dataTransfer.files?.[0]);
        }}
      >
        <span className="sr-only">Custom image</span>
        {preview ? (
          <div className="flex w-full items-center gap-3 text-left">
            <img
              src={preview}
              alt="Custom upload preview"
              className="size-12 rounded object-cover"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{fileName}</p>
              <p className="text-xs text-muted-foreground">Click or drop to replace</p>
            </div>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              aria-label="Clear custom image"
              onClick={(event) => {
                event.preventDefault();
                handleFile(undefined);
              }}
            >
              <X className="size-3.5" />
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1 text-muted-foreground">
            <ImagePlus className="size-5" aria-hidden="true" />
            <span className="font-medium text-foreground">
              Drop custom image or click to upload
            </span>
            <span className="text-xs">JPEG, PNG, WebP or AVIF · up to 20 MB</span>
          </div>
        )}
        <input
          type="file"
          className="sr-only"
          accept=".jpg,.jpeg,.png,.webp,.avif"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (!file) {
              handleFile(undefined);
              return;
            }
            const invalid =
              !/\.(avif|png|jpe?g|webp)$/i.test(file.name) ||
              file.size === 0 ||
              file.size > 20_000_000;
            if (invalid) event.currentTarget.value = "";
            handleFile(file);
          }}
        />
      </label>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function CreateVideoForm({
  initial,
  article,
  setArticle,
  history,
  open,
  write,
  abort,
  aborting,
  onClose,
}: {
  initial?: GenerationOptions;
  article?: Article;
  setArticle: (article?: Article) => void;
  history?: History;
  open: (id: string) => void;
  write: <T>(request: Write) => Promise<T>;
  abort: (id: string) => void;
  aborting: boolean;
  onClose?: () => void;
}) {
  const [query, setQuery] = useState(initial?.article.title ?? "");
  const [search, setSearch] = useState(initial?.article.title ?? "");
  const [voice, setVoice] = useState(initial?.voice ?? "");
  const [audioSpeed, setAudioSpeed] = useState(initial?.audioSpeed ?? 0.94);
  const [image, setImage] = useState<File>();
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());

  // Debounced live search when typing >= 2 chars
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    const timer = setTimeout(() => setSearch(trimmed), 320);
    return () => clearTimeout(timer);
  }, [query]);

  const articles = useQuery({
    queryKey: [...studioKey, "search", search],
    enabled: search.trim().length > 0,
    refetchOnWindowFocus: false,
    queryFn: ({ signal }) =>
      api<{ data: Article[] }>(
        videoBase + "/articles?" + new URLSearchParams({ q: search.trim() }),
        { signal },
      ),
  });

  const versions = useQuery({
    queryKey: [...studioKey, "versions", article?.articleId],
    enabled: Boolean(article?.articleId),
    refetchOnWindowFocus: false,
    queryFn: ({ signal }) =>
      api<History>(
        videoBase + "/studio/history?article=" + encodeURIComponent(article!.articleId),
        { signal },
      ),
  });

  const existing = versions.data?.data ?? [];
  const active = existing.find((row) => row.status === "queued" || row.status === "running");
  const abortTarget = existing.find((row) => canAbortGeneration(row));

  const generate = useMutation({
    mutationFn: async () => {
      if (!article) throw new Error("Choose an article first.");
      return write<{ data: { id: string } }>({
        path: "/articles/" + encodeURIComponent(article.articleId) + "/generate",
        body: {
          requestId,
          voice: voice || history?.defaultVoice,
          audioSpeed,
          ...(image ? { customImage: await imageBase64(image) } : {}),
        },
      });
    },
    onSuccess: (result) => {
      setRequestId(crypto.randomUUID());
      setImage(undefined);
      toast.success("Video queued in Studio.");
      onClose?.();
      open(result.data.id);
    },
  });

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    setSearch(query);
    setRequestId(crypto.randomUUID());
  };

  return (
    <section aria-label="Create a video" className="space-y-4">
      <form onSubmit={submitSearch} className="flex flex-wrap items-end gap-2">
        <label className="grid min-w-0 flex-1 gap-1.5 text-sm font-medium">
          Search article
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              aria-label="Search articles"
              className="pl-9"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Title, article URL, or ID…"
              maxLength={250}
            />
          </div>
        </label>
        <Button type="submit" variant="secondary">
          Search articles
        </Button>
      </form>

      {articles.isPending && search.trim() && (
        <p role="status" className="text-sm text-muted-foreground">
          <ProgressIcon /> Searching articles…
        </p>
      )}
      {articles.isError && (
        <p role="alert" className="text-sm text-destructive">
          {articles.error.message}
        </p>
      )}
      {articles.data?.data.length === 0 && (
        <p className="text-sm text-muted-foreground">No matching articles found.</p>
      )}

      {!!articles.data?.data.length && (
        <div className="grid max-h-56 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
          {articles.data.data.map((item) => {
            const isSelected = article?.articleId === item.articleId;
            const recentCount =
              history?.data.filter((row) => row.articleUrl === item.articleUrl).length ?? 0;
            return (
              <button
                key={item.articleId}
                type="button"
                onClick={() => {
                  setArticle(item);
                  setImage(undefined);
                  setRequestId(crypto.randomUUID());
                }}
                className={`flex items-start gap-3 rounded-lg border p-2.5 text-left text-sm transition-colors ${
                  isSelected
                    ? "border-primary bg-primary/5 ring-1 ring-primary"
                    : "hover:border-primary/40 hover:bg-muted/40"
                }`}
              >
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt=""
                    className="size-12 shrink-0 rounded bg-muted object-cover"
                  />
                ) : (
                  <div className="flex size-12 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground">
                    <Upload className="size-4" aria-hidden="true" />
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <span className="line-clamp-2 font-medium leading-snug">{item.title}</span>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <Badge variant="outline" className="text-[11px]">
                      {item.publisher}
                    </Badge>
                    {recentCount > 0 && (
                      <Badge variant="secondary" className="text-[11px]">
                        {recentCount} {recentCount === 1 ? "recent video" : "recent videos"}
                      </Badge>
                    )}
                    {!item.imageUrl && (
                      <Badge variant="secondary" className="text-[11px]">
                        Custom image required
                      </Badge>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {article && (
        <div className="grid gap-5 rounded-xl border bg-muted/20 p-4 lg:grid-cols-2">
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge variant="secondary">{article.publisher}</Badge>
                {existing.length > 0 && (
                  <Badge variant="outline">
                    {existing.length} {existing.length === 1 ? "existing video" : "existing videos"}
                  </Badge>
                )}
              </div>
              <a
                href={article.articleUrl}
                target="_blank"
                rel="noreferrer"
                className="block font-semibold leading-snug hover:underline"
              >
                {article.title}
              </a>
              {article.summary && (
                <p className="line-clamp-4 text-xs leading-relaxed text-muted-foreground">
                  {article.summary}
                </p>
              )}
            </div>

            {existing.length > 0 && (
              <div className="space-y-1.5 border-t pt-3">
                <p className="text-xs font-medium text-muted-foreground">Existing video versions</p>
                <div className="flex flex-wrap gap-1.5">
                  {existing.map((row) => (
                    <Button
                      key={row.id}
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-auto py-1 text-xs"
                      onClick={() => {
                        onClose?.();
                        open(row.id);
                      }}
                    >
                      {row.archiveStatus === "verified"
                        ? "Review saved video"
                        : row.status === "cancelled"
                          ? "View aborted job"
                          : "Open " + row.status + " job"}{" "}
                      · {dateText(row.createdAt)} IST
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <div className="space-y-3">
              <label className="grid gap-1 text-sm font-medium">
                Narration voice
                <select
                  className={selectClass}
                  value={voice || history?.defaultVoice || ""}
                  disabled={generate.isPending}
                  onChange={(event) => setVoice(event.target.value)}
                >
                  {history?.voices.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-2 rounded-lg border bg-background p-3">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="studio-audio-speed" className="text-sm font-medium">
                    Audio speed
                  </label>
                  <div className="flex items-center gap-1.5">
                    <Input
                      id="studio-audio-speed"
                      aria-label="Audio speed"
                      type="number"
                      min={0.85}
                      max={1.3}
                      step={0.01}
                      className="h-7 w-20 px-2 text-right text-xs font-medium"
                      disabled={generate.isPending}
                      value={audioSpeed}
                      onChange={(event) => {
                        const val = Number(event.target.value);
                        if (Number.isFinite(val)) setAudioSpeed(Math.min(1.3, Math.max(0.85, val)));
                      }}
                    />
                    <span className="text-xs text-muted-foreground">×</span>
                  </div>
                </div>
                <Slider
                  aria-label="Audio speed slider"
                  min={0.85}
                  max={1.3}
                  step={0.01}
                  disabled={generate.isPending}
                  value={[audioSpeed]}
                  onValueChange={([val]) => {
                    if (val != null) setAudioSpeed(Number(val.toFixed(2)));
                  }}
                />
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <div className="flex flex-wrap gap-1">
                    {[0.85, 0.94, 1, 1.1, 1.2, 1.3].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        disabled={generate.isPending}
                        onClick={() => setAudioSpeed(preset)}
                        className={`rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                          Math.abs(audioSpeed - preset) < 0.005
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {preset.toFixed(2)}x
                      </button>
                    ))}
                  </div>
                  <span className="text-[11px] text-muted-foreground">180s narration cap</span>
                </div>
              </div>
            </div>

            <ImageDropzone key={article.articleId} onChange={setImage} compact />

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                disabled={
                  !history?.enabled ||
                  (!article.imageUrl && !image) ||
                  generate.isPending ||
                  aborting ||
                  Boolean(active)
                }
                onClick={() => generate.mutate()}
              >
                {generate.isPending ? (
                  <>
                    <ProgressIcon /> Queueing video…
                  </>
                ) : (
                  <>
                    <Sparkles className="size-4" aria-hidden="true" /> Generate video in Studio
                  </>
                )}
              </Button>
              {abortTarget && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={aborting || generate.isPending}
                  onClick={() => abort(abortTarget.id)}
                >
                  {aborting ? "Aborting…" : "Abort generation"}
                </Button>
              )}
            </div>

            {history && !history.enabled && (
              <p className="text-xs text-muted-foreground">Video generation is paused.</p>
            )}
            {generate.isError && (
              <p role="alert" className="text-xs text-destructive">
                {generate.error.message}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export function StudioCreateDialog({
  openDialog,
  onOpenChange,
  ...formProps
}: React.ComponentProps<typeof CreateVideoForm> & {
  openDialog: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={openDialog} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create a new Studio video</DialogTitle>
          <DialogDescription>
            Search for a published ReelCast article, configure narration voice and speed, and queue
            rendering.
          </DialogDescription>
        </DialogHeader>
        <CreateVideoForm {...formProps} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
