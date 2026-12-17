import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getRouteApi, useBlocker } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Sparkles, Star, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { ArticleBody } from "@/components/ArticleBody";
import { ArticleGallery } from "@/components/ArticleGallery";
import { OriginalBadge } from "@/components/OriginalBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useAdminSession } from "./AdminSession";
import { OriginalsIdeas, type ComposeInput } from "./OriginalsIdeas";
import { OriginalsPollPosts } from "./OriginalsPollPosts";
import { OriginalsRuns } from "./OriginalsRuns";
import { api } from "./queries";

const route = getRouteApi("/v2/editorial/originals");
const base = "v2/editorial/originals";
export const MAX_IMAGES = 10;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export const TYPE_LABELS: Record<OriginalType, string> = {
  ott_weekly: "OTT weekly",
  ott_daily: "OTT daily",
  theatre_weekly: "Theatre weekly",
  theatre_daily: "Theatre daily",
  box_office_daily: "Box office daily",
  ott_weekly_movies: "OTT weekly movies",
  ott_weekly_series: "OTT weekly series",
  release_changes: "Release date changes",
  theatre_to_streaming: "Theatres to streaming",
  explainer: "Explainer",
  feature: "Feature",
};
export type OriginalType =
  | "ott_daily"
  | "ott_weekly"
  | "theatre_daily"
  | "theatre_weekly"
  | "box_office_daily"
  | "ott_weekly_movies"
  | "ott_weekly_series"
  | "release_changes"
  | "theatre_to_streaming"
  | "explainer"
  | "feature";
type Tab = "draft" | "published" | "hidden";

export type Media = {
  id: string;
  position: number;
  url: string;
  alt: string;
  credit: string | null;
  width: number | null;
  height: number | null;
  cover: boolean;
};
export type Original = {
  id: string;
  title: string;
  summary: string;
  body: string;
  ctaLabel: string | null;
  ctaUrl: string | null;
  originalType: OriginalType;
  origin: "manual" | "claude" | "automatic";
  language: string | null;
  city: string | null;
  destinations: string[];
  revision: number;
  articleId: string | null;
  hidden: boolean;
  updatedAt: string;
  publishedAt: string | null;
  mediaCount: number;
  coverUrl: string | null;
  checkWarnings: unknown[];
  media?: Media[];
};
type Catalogue = {
  data: Original[];
  enabled: boolean;
  types: OriginalType[];
  languages: string[];
  cities: string[];
  destinations: string[];
  /** True when Claude may write; otherwise generated drafts get a facts-only intro. */
  claude?: boolean;
  generateTypes?: OriginalType[];
  /** Automatic types switched on; empty while automatic Originals are off. */
  autoTypes?: OriginalType[];
};
export type GenerateJob = {
  id: string;
  draftId: string | null;
  state: "queued" | "running" | "done" | "failed" | "limited";
  reason: string | null;
  tries: number;
};
export const JOB_POLL_MS = 1500;

/** Monday to Sunday of the week that holds `day` (a YYYY-MM-DD date). */
export function weekOf(day: string) {
  const d = new Date(day + "T00:00:00Z");
  const monday = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86_400_000);
  const sunday = new Date(monday.getTime() + 6 * 86_400_000);
  return { from: monday.toISOString().slice(0, 10), to: sunday.toISOString().slice(0, 10) };
}

/** Today in India, as YYYY-MM-DD. */
export function todayInIndia(now = new Date()) {
  return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}

/** What the editor sees while a job runs or after it ends. */
export function jobMessage(job: GenerateJob) {
  switch (job.state) {
    case "queued":
      return job.tries > 0
        ? "Claude could not be reached. Trying again in a few minutes."
        : "Queued. Writing starts in a moment.";
    case "running":
      return "Writing the draft…";
    case "done":
      return job.reason
        ? `Draft ready, with ${job.reason}. Check them before publishing.`
        : "Draft ready. Read it before publishing.";
    case "limited":
      return "Today's Claude limit is used up, so the draft has a facts-only intro.";
    case "failed":
      return job.reason ?? "The draft could not be written.";
  }
}

const warningsOf = (o: Pick<Original, "checkWarnings">) =>
  (o.checkWarnings ?? []).filter((w): w is string => typeof w === "string");
export type Fields = Pick<
  Original,
  | "title"
  | "summary"
  | "body"
  | "ctaLabel"
  | "ctaUrl"
  | "originalType"
  | "language"
  | "city"
  | "destinations"
>;

const blank: Fields = {
  title: "",
  summary: "",
  body: "",
  ctaLabel: null,
  ctaUrl: null,
  originalType: "ott_weekly",
  language: null,
  city: null,
  destinations: [],
};

/** Hints from the ReelCast house style: headline 60 to 90 characters, summary under 300. */
export function fieldHints(fields: Pick<Fields, "title" | "summary">) {
  const hints: string[] = [];
  const t = fields.title.trim().length;
  if (t > 0 && (t < 60 || t > 90)) hints.push(`Headline is ${t} characters; aim for 60 to 90.`);
  if (fields.summary.trim().length >= 300) hints.push("Summary should be under 300 characters.");
  if (/featureplus/i.test(`${fields.title} ${fields.summary}`))
    hints.push("Remove the internal word FeaturePlus.");
  return hints;
}

const tabOf = (o: Original): Tab => (!o.articleId ? "draft" : o.hidden ? "hidden" : "published");
const scope = (o: Pick<Original, "language" | "city">) =>
  [o.language, o.city].filter(Boolean).join(" · ");

function readFile(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => reject(new Error("Could not read the image."));
    reader.readAsDataURL(file);
  });
}

export function OriginalsAdmin() {
  const { csrf } = useAdminSession();
  const { tab = "draft", id } = route.useSearch();
  const navigate = route.useNavigate();
  const queryClient = useQueryClient();
  const catalogue = useQuery({
    queryKey: ["admin", "originals"],
    queryFn: () => api<Catalogue>(base),
  });
  const [current, setCurrent] = useState<Original | null>(null);
  const [fields, setFields] = useState<Fields | null>(null);
  const [mode, setMode] = useState<"write" | "preview">("write");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [job, setJob] = useState<GenerateJob | null>(null);
  useBlocker({
    shouldBlockFn: ({ current: from, next }) =>
      dirty &&
      (from.pathname !== next.pathname || from.searchStr !== next.searchStr) &&
      !window.confirm("Discard unsaved changes to this Original?"),
    enableBeforeUnload: dirty,
  });

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    setBusy(true);
    setError("");
    void api<{ data: Original }>(`${base}/${id}`, { signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setCurrent(data);
        setFields(pick(data));
        setDirty(false);
      })
      .catch((e: Error) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [id]);

  // Follow a generation job until it ends, then open its draft.
  useEffect(() => {
    if (!job || !["queued", "running"].includes(job.state)) return;
    let stopped = false;
    const poll = async () => {
      try {
        const { data: next } = await api<{ data: GenerateJob }>(`${base}/jobs/${job.id}`);
        if (stopped) return;
        if (next.state === job.state && next.tries === job.tries) return;
        setJob(next);
        if (next.draftId && !["queued", "running"].includes(next.state)) {
          void queryClient.invalidateQueries({ queryKey: ["admin", "originals"] });
          void navigate({ search: { tab: "draft", id: next.draftId }, ignoreBlocker: true });
          // A rewrite of the open draft keeps the same id, so reload it by hand.
          if (next.draftId === id) await reload(next.draftId, "draft");
        }
      } catch (e) {
        if (!stopped) setError((e as Error).message);
      }
    };
    const timer = setInterval(() => void poll(), JOB_POLL_MS);
    void poll();
    return () => {
      stopped = true;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.id, job?.state, job?.tries]);

  const data = catalogue.data;
  const rows = (data?.data ?? []).filter((o) => tabOf(o) === tab);
  const writeHeaders = { "content-type": "application/json", "x-csrf-token": csrf };

  function update<K extends keyof Fields>(key: K, value: Fields[K]) {
    setFields((f) => (f ? { ...f, [key]: value } : f));
    setDirty(true);
    setNotice("");
  }

  async function run<T>(action: () => Promise<T>, done?: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await action();
      if (done) setNotice(done);
      void queryClient.invalidateQueries({ queryKey: ["admin", "originals"] });
      return result;
    } catch (e) {
      setError((e as Error).message);
      return undefined;
    } finally {
      setBusy(false);
    }
  }

  function startNew(seed?: ComposeInput) {
    if (dirty && !window.confirm("Discard unsaved changes to this Original?")) return;
    setCurrent(null);
    setFields(
      seed
        ? {
            ...blank,
            originalType: (data?.types.includes(seed.originalType as OriginalType)
              ? seed.originalType
              : "feature") as OriginalType,
            language: seed.language,
            title: seed.title,
          }
        : { ...blank, language: data?.languages[0] ?? null },
    );
    setDirty(false);
    setMode("write");
    if (id) void navigate({ search: { tab }, ignoreBlocker: true });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!fields) return;
    const body = {
      ...fields,
      ctaLabel: fields.ctaLabel?.trim() || null,
      ctaUrl: fields.ctaUrl?.trim() || null,
    };
    const saved = await run(
      () =>
        api<{ data: Original }>(current ? `${base}/${current.id}` : base, {
          method: current ? "PUT" : "POST",
          headers: writeHeaders,
          body: JSON.stringify(current ? { ...body, revision: current.revision } : body),
        }),
      current?.articleId
        ? "Correction saved. The live article is updated; nothing new was posted to social."
        : "Draft saved.",
    );
    if (!saved) return;
    setCurrent(saved.data);
    setFields(pick(saved.data));
    setDirty(false);
    if (saved.data.id !== id)
      void navigate({ search: { tab: tabOf(saved.data), id: saved.data.id }, ignoreBlocker: true });
  }

  async function publish() {
    if (!current || dirty) return;
    const done = await run(
      () =>
        api(`v2/editorial/drafts/${current.id}/publish`, {
          method: "POST",
          headers: writeHeaders,
          body: JSON.stringify({ revision: current.revision }),
        }),
      "Published on ReelCast.",
    );
    if (done) await reload(current.id, "published");
  }

  async function visibility(action: "unpublish" | "restore") {
    if (!current) return;
    if (
      action === "unpublish" &&
      !window.confirm("Take this Original off the site? You can restore it later.")
    )
      return;
    const done = await run(
      () =>
        api(`${base}/${current.id}/${action}`, {
          method: "POST",
          headers: writeHeaders,
          body: "{}",
        }),
      action === "unpublish"
        ? "Unpublished. It no longer appears on the site."
        : "Restored on the site.",
    );
    if (done) await reload(current.id, action === "unpublish" ? "hidden" : "published");
  }

  async function reload(originalId: string, nextTab: Tab) {
    const { data: fresh } = await api<{ data: Original }>(`${base}/${originalId}`);
    setCurrent(fresh);
    setFields(pick(fresh));
    void navigate({ search: { tab: nextTab, id: originalId }, ignoreBlocker: true });
  }

  async function generate(input: GenerateBody) {
    if (dirty && !window.confirm("Discard unsaved changes to this Original?")) return;
    const queued = await run(() =>
      api<{ data: GenerateJob }>(`${base}/generate`, {
        method: "POST",
        headers: writeHeaders,
        body: JSON.stringify(input),
      }),
    );
    if (queued) {
      setDirty(false);
      setJob(queued.data);
    }
  }

  async function rewrite() {
    if (!current) return;
    if (!window.confirm("Rewrite this draft from fresh facts? Your text edits will be replaced."))
      return;
    const queued = await run(() =>
      api<{ data: GenerateJob }>(`${base}/${current.id}/regenerate`, {
        method: "POST",
        headers: writeHeaders,
        body: "{}",
      }),
    );
    if (queued) {
      setDirty(false);
      setJob(queued.data);
    }
  }

  const jobActive = !!job && ["queued", "running"].includes(job.state);

  function setMedia(media: Media[]) {
    setCurrent((c) => (c ? { ...c, media, mediaCount: media.length } : c));
    void queryClient.invalidateQueries({ queryKey: ["admin", "originals"] });
  }

  const preview = fields && (
    <article className="space-y-3" data-testid="original-preview">
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <OriginalBadge overlay={false} />
        <span>{TYPE_LABELS[fields.originalType]}</span>
        {scope(fields) && <span>· {scope(fields)}</span>}
      </div>
      <h3 className="break-words font-display text-2xl font-semibold">
        {fields.title || "Headline"}
      </h3>
      <p className="text-muted-foreground">{fields.summary}</p>
      {current?.media?.length ? (
        <ArticleGallery media={current.media} title={fields.title} original />
      ) : null}
      <ArticleBody body={fields.body} />
    </article>
  );

  return (
    <main className="mx-auto max-w-7xl space-y-5 px-4 py-7 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold sm:text-4xl">Originals</h1>
        <Button onClick={() => startNew()} disabled={busy || !data?.enabled}>
          New Original
        </Button>
      </div>
      {catalogue.isPending && <p role="status">Loading Originals…</p>}
      {catalogue.isError && (
        <p role="alert" className="text-destructive">
          {catalogue.error.message}
        </p>
      )}
      {data && !data.enabled && (
        <p
          role="status"
          className="rounded-lg border border-amber-400/50 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100"
        >
          Originals are switched off on the server. You can look around, but saving needs
          ORIGINALS_ENABLED=true.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">
          {notice}
        </p>
      )}

      {data && (data.generateTypes ?? []).length > 0 && (
        <GeneratePanel
          types={data.generateTypes ?? []}
          languages={data.languages}
          cities={data.cities}
          claude={data.claude ?? false}
          disabled={busy || jobActive || !data.enabled}
          job={job}
          onGenerate={(input) => void generate(input)}
        />
      )}

      {data?.enabled && (
        <OriginalsRuns
          csrf={csrf}
          disabled={busy}
          onOpen={(draftId) => void navigate({ search: { tab, id: draftId } })}
        />
      )}

      {data?.enabled && <OriginalsPollPosts csrf={csrf} disabled={busy} />}

      {data?.enabled && (
        <OriginalsIdeas
          csrf={csrf}
          disabled={busy || jobActive}
          onGenerate={(input) => void generate(input)}
          onCompose={(seed) => startNew(seed)}
        />
      )}

      {data && (
        <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
          <section aria-label="Originals list" className="space-y-3">
            <div
              role="tablist"
              aria-label="Original status"
              className="flex gap-1 rounded-lg border bg-card p-1"
            >
              {(
                [
                  ["draft", "Drafts"],
                  ["published", "Published"],
                  ["hidden", "Unpublished"],
                ] as const
              ).map(([value, label]) => {
                const count = data.data.filter((o) => tabOf(o) === value).length;
                return (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={tab === value}
                    onClick={() => void navigate({ search: { tab: value } })}
                    className={cn(
                      "flex-1 rounded-md px-2 py-1.5 text-sm",
                      tab === value
                        ? "bg-secondary font-medium"
                        : "text-muted-foreground hover:bg-muted",
                    )}
                  >
                    {label} <span className="text-xs text-muted-foreground">{count}</span>
                  </button>
                );
              })}
            </div>
            {rows.length === 0 ? (
              <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
                Nothing here yet.
              </p>
            ) : (
              <ul className="divide-y rounded-lg border bg-card">
                {rows.map((o) => (
                  <li key={o.id}>
                    <button
                      type="button"
                      disabled={busy}
                      aria-current={o.id === current?.id ? "true" : undefined}
                      onClick={() => void navigate({ search: { tab, id: o.id } })}
                      className="flex w-full gap-3 p-3 text-left hover:bg-muted disabled:opacity-50 aria-[current=true]:bg-secondary"
                    >
                      <span className="relative h-12 w-20 shrink-0 overflow-hidden rounded bg-muted">
                        {o.coverUrl && (
                          <img src={o.coverUrl} alt="" className="h-full w-full object-cover" />
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="line-clamp-2 text-sm font-medium">{o.title}</span>
                        <span className="block text-xs text-muted-foreground">
                          {TYPE_LABELS[o.originalType] ?? o.originalType}
                          {scope(o) && ` · ${scope(o)}`} · {ORIGIN_LABELS[o.origin] ?? o.origin}
                          {warningsOf(o).length > 0 && ` · ${warningsOf(o).length} to check`}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {fields ? (
            <section aria-label="Original editor" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  role="tablist"
                  aria-label="Editor mode"
                  className="flex gap-1 rounded-lg border bg-card p-1"
                >
                  {(["write", "preview"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="tab"
                      aria-selected={mode === m}
                      onClick={() => setMode(m)}
                      className={cn(
                        "rounded-md px-3 py-1 text-sm capitalize",
                        mode === m ? "bg-secondary font-medium" : "text-muted-foreground",
                      )}
                    >
                      {m}
                    </button>
                  ))}
                </div>
                <span className="text-xs text-muted-foreground">
                  {current
                    ? current.articleId
                      ? current.hidden
                        ? "Unpublished"
                        : "Published"
                      : "Draft"
                    : "New"}
                  {dirty && " · unsaved changes"}
                </span>
              </div>

              {current && warningsOf(current).length > 0 && (
                <div
                  role="note"
                  aria-label="Things to check"
                  className="rounded-lg border border-amber-400/50 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100"
                >
                  <p className="font-medium">Check these before publishing</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5">
                    {warningsOf(current).map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                  <p className="mt-1 text-xs">
                    These come from saving the generated draft. Edits you make are not re-checked.
                  </p>
                </div>
              )}

              {mode === "preview" ? (
                <div className="rounded-xl border bg-card p-4 sm:p-6">{preview}</div>
              ) : (
                <form onSubmit={save} className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
                  <fieldset disabled={busy || !data.enabled} className="grid gap-3">
                    <div className="grid gap-3 sm:grid-cols-3">
                      <label className="grid gap-1 text-sm" htmlFor="original-type">
                        Type
                        <select
                          id="original-type"
                          aria-label="Type"
                          className="h-9 rounded-md border bg-background px-2"
                          value={fields.originalType}
                          onChange={(e) => update("originalType", e.target.value as OriginalType)}
                        >
                          {data.types.map((t) => (
                            <option key={t} value={t}>
                              {TYPE_LABELS[t] ?? t}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="grid gap-1 text-sm" htmlFor="original-language">
                        Language
                        <select
                          id="original-language"
                          aria-label="Language"
                          className="h-9 rounded-md border bg-background px-2"
                          value={fields.language ?? ""}
                          onChange={(e) => update("language", e.target.value || null)}
                        >
                          <option value="">None</option>
                          {data.languages.map((l) => (
                            <option key={l} value={l}>
                              {l}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="grid gap-1 text-sm" htmlFor="original-city">
                        City
                        <select
                          id="original-city"
                          aria-label="City"
                          className="h-9 rounded-md border bg-background px-2"
                          value={fields.city ?? ""}
                          onChange={(e) => update("city", e.target.value || null)}
                        >
                          <option value="">None</option>
                          {data.cities.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label className="grid gap-1 text-sm">
                      <span className="flex justify-between">
                        Headline{" "}
                        <span className="text-xs text-muted-foreground">
                          {fields.title.trim().length} / 90
                        </span>
                      </span>
                      <Input
                        aria-label="Headline"
                        required
                        minLength={3}
                        maxLength={180}
                        value={fields.title}
                        onChange={(e) => update("title", e.target.value)}
                      />
                    </label>
                    <label className="grid gap-1 text-sm">
                      <span className="flex justify-between">
                        Summary{" "}
                        <span className="text-xs text-muted-foreground">
                          {fields.summary.trim().length} / 300
                        </span>
                      </span>
                      <Textarea
                        aria-label="Summary"
                        required
                        maxLength={500}
                        value={fields.summary}
                        onChange={(e) => update("summary", e.target.value)}
                      />
                    </label>
                    <label className="grid gap-1 text-sm">
                      Article body
                      <span className="text-xs text-muted-foreground">
                        Use ## and ### for headings and - for lists. Nothing else is formatted.
                      </span>
                      <Textarea
                        aria-label="Article body"
                        required
                        rows={14}
                        maxLength={20_000}
                        value={fields.body}
                        onChange={(e) => update("body", e.target.value)}
                      />
                    </label>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <label className="grid gap-1 text-sm">
                        Optional link label
                        <Input
                          maxLength={100}
                          value={fields.ctaLabel ?? ""}
                          onChange={(e) => update("ctaLabel", e.target.value)}
                        />
                      </label>
                      <label className="grid gap-1 text-sm">
                        Optional HTTPS link
                        <Input
                          type="url"
                          maxLength={2048}
                          value={fields.ctaUrl ?? ""}
                          onChange={(e) => update("ctaUrl", e.target.value)}
                        />
                      </label>
                    </div>
                    {!current?.articleId && (
                      <fieldset className="space-y-2 rounded-lg border p-3">
                        <legend className="px-1 text-sm font-medium">Social destinations</legend>
                        <p className="text-sm text-muted-foreground">
                          Leave all unchecked to publish on ReelCast only.
                        </p>
                        <div className="flex flex-wrap gap-3">
                          {data.destinations.map((d) => (
                            <label key={d} className="flex items-center gap-1.5 text-sm capitalize">
                              <input
                                type="checkbox"
                                className="accent-primary"
                                checked={fields.destinations.includes(d)}
                                onChange={(e) =>
                                  update(
                                    "destinations",
                                    e.target.checked
                                      ? [...fields.destinations, d]
                                      : fields.destinations.filter((x) => x !== d),
                                  )
                                }
                              />
                              {d}
                            </label>
                          ))}
                          {!data.destinations.length && (
                            <span className="text-sm text-muted-foreground">
                              No destinations configured.
                            </span>
                          )}
                        </div>
                      </fieldset>
                    )}
                    {fieldHints(fields).map((hint) => (
                      <p key={hint} className="text-xs text-amber-700 dark:text-amber-400">
                        {hint}
                      </p>
                    ))}
                    <Button type="submit" className="w-fit">
                      {busy ? "Working…" : current?.articleId ? "Save correction" : "Save draft"}
                    </Button>
                  </fieldset>
                </form>
              )}

              {current && (
                <div className="flex flex-wrap items-center gap-2">
                  {!current.articleId && (
                    <Button
                      disabled={busy || dirty || !data.enabled}
                      onClick={() => void publish()}
                    >
                      {current.destinations.length
                        ? `Publish and queue ${current.destinations.length} social post${current.destinations.length > 1 ? "s" : ""}`
                        : "Publish on ReelCast only"}
                    </Button>
                  )}
                  {current.articleId && !current.hidden && (
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => void visibility("unpublish")}
                    >
                      Unpublish
                    </Button>
                  )}
                  {current.articleId && current.hidden && (
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => void visibility("restore")}
                    >
                      Restore
                    </Button>
                  )}
                  {current.articleId && (
                    <a
                      className="text-sm text-primary underline"
                      href={`https://reelcast.therama.dev/article/${current.articleId}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open article
                    </a>
                  )}
                  {!current.articleId && current.origin !== "manual" && (
                    <Button
                      variant="outline"
                      disabled={busy || jobActive || !data.enabled}
                      onClick={() => void rewrite()}
                    >
                      Rewrite with fresh facts
                    </Button>
                  )}
                  {dirty && !current.articleId && (
                    <span className="text-xs text-muted-foreground">Save before publishing.</span>
                  )}
                </div>
              )}

              {current ? (
                <MediaPanel
                  original={current}
                  disabled={busy || !data.enabled}
                  csrf={csrf}
                  onChange={setMedia}
                  onError={setError}
                />
              ) : (
                <p className="text-sm text-muted-foreground">Save the draft to add images.</p>
              )}
            </section>
          ) : (
            <p className="rounded-xl border bg-card p-6 text-muted-foreground">
              Pick an Original from the list, or start a new one.
            </p>
          )}
        </div>
      )}
    </main>
  );
}

const ORIGIN_LABELS: Record<Original["origin"], string> = {
  manual: "hand-written",
  claude: "Claude draft",
  automatic: "automatic",
};

/** The types Claude can write from ReelCast's data, in the order the editor sees them. */
export const GENERATE_LABELS: Partial<Record<OriginalType, string>> = {
  ott_weekly: "Weekly OTT guide",
  ott_daily: "Daily OTT guide",
  theatre_weekly: "Weekly theatre guide",
  theatre_daily: "Daily theatre guide",
  box_office_daily: "Daily box office",
  ott_weekly_movies: "Weekly OTT movies",
  ott_weekly_series: "Weekly OTT series",
};

const CITY_NAMES: Record<string, string> = { delhi: "Delhi NCR", vizag: "Visakhapatnam" };
export const cityLabel = (slug: string) =>
  CITY_NAMES[slug] ??
  slug.replace(/(^|-)(\w)/g, (_, dash: string, c: string) => (dash ? " " : "") + c.toUpperCase());

/** Friday to Thursday of the theatre week that holds `day`. */
export function theatreWeekOf(day: string) {
  const d = new Date(day + "T00:00:00Z");
  const friday = new Date(d.getTime() - ((d.getUTCDay() + 2) % 7) * 86_400_000);
  const thursday = new Date(friday.getTime() + 6 * 86_400_000);
  return { from: friday.toISOString().slice(0, 10), to: thursday.toISOString().slice(0, 10) };
}

export type GenerateBody = {
  originalType: OriginalType;
  language?: string;
  city?: string;
  from: string;
  to: string;
};

/** The request for a type, scope and chosen day, or null when something is missing. */
export function generateBody(
  type: OriginalType,
  scope: { language: string; city: string },
  day: string,
): GenerateBody | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  // Movies follow the Friday release week; the other weekly OTT guides run Monday to Sunday.
  const period =
    type === "ott_weekly" || type === "ott_weekly_series"
      ? weekOf(day)
      : type === "theatre_weekly" || type === "ott_weekly_movies"
        ? theatreWeekOf(day)
        : { from: day, to: day };
  if (type.startsWith("ott_"))
    return scope.language ? { originalType: type, language: scope.language, ...period } : null;
  if (type.startsWith("theatre_"))
    return scope.city ? { originalType: type, city: scope.city, ...period } : null;
  return { originalType: type, ...period };
}

function periodNote(body: GenerateBody) {
  if (body.originalType === "box_office_daily")
    return "Uses the latest day on the box office chart";
  if (body.from === body.to) return `On ${body.from}`;
  return body.originalType === "theatre_weekly" || body.originalType === "ott_weekly_movies"
    ? `Friday ${body.from} to Thursday ${body.to}`
    : `Monday ${body.from} to Sunday ${body.to}`;
}

function GeneratePanel({
  types,
  languages,
  cities,
  claude,
  disabled,
  job,
  onGenerate,
}: {
  types: OriginalType[];
  languages: string[];
  cities: string[];
  claude: boolean;
  disabled: boolean;
  job: GenerateJob | null;
  onGenerate: (input: GenerateBody) => void;
}) {
  const [type, setType] = useState<OriginalType>(types[0] ?? "ott_weekly");
  const [language, setLanguage] = useState(languages[0] ?? "");
  const [city, setCity] = useState(cities[0] ?? "");
  const [day, setDay] = useState(() => todayInIndia());
  const body = generateBody(type, { language, city }, day);
  const weekly = type.includes("_weekly");
  return (
    <section
      aria-label="Write with Claude"
      className="space-y-3 rounded-xl border bg-card p-4 sm:p-5"
    >
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-primary" aria-hidden />
        <h2 className="font-medium">Write a guide from our data</h2>
      </div>
      <p className="text-sm text-muted-foreground">
        Facts come from the release calendar, cinema listings or the box office chart.{" "}
        {claude ? "Claude" : "A plain facts-only intro"} writes the words around them. You get a
        draft to read and edit; nothing is published.
      </p>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (body) onGenerate(body);
        }}
      >
        <label className="grid gap-1 text-sm" htmlFor="generate-type">
          Guide
          <select
            id="generate-type"
            aria-label="Guide to write"
            className="h-9 rounded-md border bg-background px-2"
            value={type}
            onChange={(e) => setType(e.target.value as OriginalType)}
          >
            {types.map((t) => (
              <option key={t} value={t}>
                {GENERATE_LABELS[t] ?? t}
              </option>
            ))}
          </select>
        </label>
        {type.startsWith("ott_") && (
          <label className="grid gap-1 text-sm" htmlFor="generate-language">
            Language
            <select
              id="generate-language"
              aria-label="Guide language"
              className="h-9 rounded-md border bg-background px-2"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
            >
              {languages.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        )}
        {type.startsWith("theatre_") && (
          <label className="grid gap-1 text-sm" htmlFor="generate-city">
            City
            <select
              id="generate-city"
              aria-label="Guide city"
              className="h-9 rounded-md border bg-background px-2"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            >
              {cities.map((c) => (
                <option key={c} value={c}>
                  {cityLabel(c)}
                </option>
              ))}
            </select>
          </label>
        )}
        {type !== "box_office_daily" && (
          <label className="grid gap-1 text-sm" htmlFor="generate-week">
            {weekly ? "Any day in the week" : "Day"}
            <Input
              id="generate-week"
              aria-label={weekly ? "Week" : "Day"}
              type="date"
              className="w-44"
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </label>
        )}
        <Button type="submit" disabled={disabled || !body}>
          {job && ["queued", "running"].includes(job.state) ? "Writing…" : "Write draft"}
        </Button>
        {body && <span className="pb-2 text-xs text-muted-foreground">{periodNote(body)}</span>}
      </form>
      {!claude && (
        <p className="text-xs text-muted-foreground">
          Claude writing is off on the server (ORIGINALS_CLAUDE_DAILY_LIMIT is 0).
        </p>
      )}
      {job && (
        <p
          role="status"
          aria-live="polite"
          className={cn(
            "text-sm",
            job.state === "failed" ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {jobMessage(job)}
        </p>
      )}
    </section>
  );
}

function pick(o: Original): Fields {
  const { title, summary, body, ctaLabel, ctaUrl, originalType, language, city, destinations } = o;
  return { title, summary, body, ctaLabel, ctaUrl, originalType, language, city, destinations };
}

/** Checks a chosen file before it is sent: type, size, alt text and the ten-image limit. */
export function imageProblem(file: Pick<File, "type" | "size"> | null, alt: string, count: number) {
  if (count >= MAX_IMAGES) return `An Original can have at most ${MAX_IMAGES} images.`;
  if (!file) return "Choose an image.";
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    return "Use a JPEG, PNG or WebP image.";
  if (file.size > MAX_IMAGE_BYTES) return "Images must be 5 MB or smaller.";
  if (!alt.trim()) return "Describe the image in the alt text.";
  return null;
}

function MediaPanel({
  original,
  disabled,
  csrf,
  onChange,
  onError,
}: {
  original: Original;
  disabled: boolean;
  csrf: string;
  onChange: (media: Media[]) => void;
  onError: (message: string) => void;
}) {
  const media = original.media ?? [];
  const [file, setFile] = useState<File | null>(null);
  const [alt, setAlt] = useState("");
  const [credit, setCredit] = useState("");
  const [working, setWorking] = useState(false);
  const headers = { "content-type": "application/json", "x-csrf-token": csrf };
  const path = `${base}/${original.id}/media`;

  async function act(action: () => Promise<Media[]>) {
    setWorking(true);
    onError("");
    try {
      onChange(await action());
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setWorking(false);
    }
  }

  async function upload(event: FormEvent) {
    event.preventDefault();
    const problem = imageProblem(file, alt, media.length);
    if (problem) return onError(problem);
    await act(async () => {
      const image = await readFile(file!);
      await api(path, {
        method: "POST",
        headers,
        body: JSON.stringify({ image, alt: alt.trim(), credit: credit.trim() || null }),
      });
      setFile(null);
      setAlt("");
      setCredit("");
      return (await api<{ data: Media[] }>(path)).data;
    });
  }

  const order = (ids: string[], coverId: string | null) =>
    act(
      async () =>
        (
          await api<{ data: Media[] }>(path + "/order", {
            method: "PUT",
            headers,
            body: JSON.stringify({ ids, coverId }),
          })
        ).data,
    );
  const move = (index: number, by: number) => {
    const ids = media.map((m) => m.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(index + by, 0, moved!);
    void order(ids, media.find((m) => m.cover)?.id ?? null);
  };

  return (
    <section
      aria-labelledby="original-images"
      className="space-y-3 rounded-xl border bg-card p-4 sm:p-5"
    >
      <div className="flex items-center justify-between">
        <h2 id="original-images" className="font-display text-lg font-semibold">
          Images
        </h2>
        <span className="text-xs text-muted-foreground">
          {media.length} / {MAX_IMAGES} · the cover shows on cards and shares
        </span>
      </div>
      {media.length > 0 && (
        <ol className="space-y-2">
          {media.map((m, i) => (
            <li key={m.id} className="flex items-center gap-3 rounded-lg border p-2">
              <img src={m.url} alt={m.alt} className="h-14 w-24 shrink-0 rounded object-cover" />
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate">{m.alt}</p>
                <p className="text-xs text-muted-foreground">
                  {m.cover ? "Cover · " : ""}
                  {m.credit ?? "No credit"}
                </p>
              </div>
              <div className="flex gap-1">
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Make image ${i + 1} the cover`}
                  disabled={disabled || working || m.cover}
                  onClick={() =>
                    void order(
                      media.map((x) => x.id),
                      m.id,
                    )
                  }
                >
                  <Star className="size-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Move image ${i + 1} up`}
                  disabled={disabled || working || i === 0}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUp className="size-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Move image ${i + 1} down`}
                  disabled={disabled || working || i === media.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown className="size-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Delete image ${i + 1}`}
                  disabled={disabled || working}
                  onClick={() => {
                    if (window.confirm("Delete this image?"))
                      void act(
                        async () =>
                          (
                            await api<{ data: Media[] }>(`${path}/${m.id}`, {
                              method: "DELETE",
                              headers: { "x-csrf-token": csrf },
                            })
                          ).data,
                      );
                  }}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </li>
          ))}
        </ol>
      )}
      {media.length < MAX_IMAGES && (
        <form onSubmit={upload} className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
          <label className="grid gap-1 text-sm">
            Image (JPEG, PNG or WebP, up to 5 MB)
            <input
              type="file"
              aria-label="Image file"
              accept="image/jpeg,image/png,image/webp"
              disabled={disabled || working}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="text-sm"
            />
          </label>
          <label className="grid gap-1 text-sm">
            Alt text
            <Input
              aria-label="Alt text"
              value={alt}
              maxLength={300}
              disabled={disabled || working}
              onChange={(e) => setAlt(e.target.value)}
              placeholder="What the image shows"
            />
          </label>
          <label className="grid gap-1 text-sm">
            Credit (optional)
            <Input
              value={credit}
              maxLength={120}
              disabled={disabled || working}
              onChange={(e) => setCredit(e.target.value)}
            />
          </label>
          <Button type="submit" disabled={disabled || working}>
            {working ? "Uploading…" : "Add image"}
          </Button>
        </form>
      )}
    </section>
  );
}
