import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { HomepageSections } from "@/components/HomepageSections";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { homepageTopics, type HomepageContent, type HomepageSection } from "@/lib/homepage";
import { useAdminSession } from "./AdminSession";
import { api } from "./queries";

const path = "v2/editorial/homepage";
const historyKey = ["admin", "homepage-versions"] as const;
const labels: Record<HomepageSection["kind"], string> = {
  articles: "Articles feed",
  spotlight: "Featured spotlight",
  topic: "Latest by topic",
  curated: "Curated articles",
  releases: "Upcoming OTT releases",
  text: "Text and link",
};
const kinds = Object.keys(labels) as HomepageSection["kind"][];
type Version = { version: number; publishedAt: string; restoredFrom: number | null };
type Layout = { revision: number; draft: HomepageSection[]; live: Version & { sections: HomepageSection[] } };
type Preview = { content: HomepageContent; version?: number; signature?: string };
type VersionPage = { data: Version[]; nextCursor: number | null };
const selectClass = "h-9 w-full rounded-md border bg-background px-3 text-sm";
const versionTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

function newSection(kind: HomepageSection["kind"]): HomepageSection {
  const base = { id: crypto.randomUUID(), title: kind === "articles" ? "Articles" : labels[kind], hidden: false };
  switch (kind) {
    case "articles": return { ...base, kind };
    case "spotlight": return { ...base, kind };
    case "topic": return { ...base, kind, topic: "all", limit: 6 };
    case "curated": return { ...base, kind, articleIds: [] };
    case "releases": return { ...base, kind, limit: 6 };
    case "text": return { ...base, kind, body: "", link: null };
  }
}

function normalizeSections(sections: HomepageSection[]): HomepageSection[] {
  return sections.map((section) => {
    const base = { ...section, title: section.title.trim() };
    if (base.kind === "curated") {
      const articleIds = base.articleIds.map((line) => line.trim()).filter(Boolean).map((line) =>
        /\/article\/([0-9a-f-]{36})(?:[/?#]|$)/i.exec(line)?.[1] ?? line);
      return { ...base, articleIds: [...new Set(articleIds.map((id) => id.toLowerCase()))] };
    }
    if (base.kind === "text") {
      const label = base.link?.label.trim();
      const url = base.link?.url.trim();
      return { ...base, body: base.body.trim(), link: label || url ? { label: label ?? "", url: url ?? "" } : null };
    }
    return base;
  });
}

function SectionSettings({ item, update }: { item: HomepageSection; update: (item: HomepageSection) => void }) {
  return (
    <div className="mt-3 space-y-3">
      <label className="grid gap-1 text-sm">Section title
        <Input maxLength={100} value={item.title} onChange={(event) => update({ ...item, title: event.target.value })} />
      </label>
      {item.kind === "topic" && (
        <label className="grid gap-1 text-sm">Topic
          <select className={selectClass} value={item.topic} onChange={(event) => {
            const topic = homepageTopics.find(({ id }) => id === event.target.value);
            if (topic) update({ ...item, topic: topic.id });
          }}>
            {homepageTopics.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
      )}
      {(item.kind === "topic" || item.kind === "releases") && (
        <label className="grid gap-1 text-sm">Maximum items
          <Input type="number" min={1} max={12} value={item.limit}
            onChange={(event) => update({ ...item, limit: Number(event.target.value) })} />
        </label>
      )}
      {item.kind === "curated" && (
        <label className="grid gap-1 text-sm">ReelCast article URLs or IDs, one per line
          <Textarea rows={4} value={item.articleIds.join("\n")}
            onChange={(event) => update({ ...item, articleIds: event.target.value.split("\n") })} />
        </label>
      )}
      {item.kind === "text" && (
        <>
          <label className="grid gap-1 text-sm">Text
            <Textarea rows={4} maxLength={3000} value={item.body} onChange={(event) => update({ ...item, body: event.target.value })} />
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">Link label
              <Input maxLength={100} value={item.link?.label ?? ""}
                onChange={(event) => update({ ...item, link: { label: event.target.value, url: item.link?.url ?? "" } })} />
            </label>
            <label className="grid gap-1 text-sm">HTTPS link
              <Input type="url" maxLength={2048} value={item.link?.url ?? ""}
                onChange={(event) => update({ ...item, link: { label: item.link?.label ?? "", url: event.target.value } })} />
            </label>
          </div>
        </>
      )}
    </div>
  );
}

export function HomepageEditor() {
  const query = useQuery({ queryKey: ["admin", "homepage"], queryFn: () => api<{ data: Layout }>(path) });
  return (
    <main className="mx-auto max-w-7xl space-y-5 px-4 py-7 sm:px-6">
      <h1 className="font-display text-3xl font-semibold sm:text-4xl">Homepage</h1>
      {query.isPending && <p role="status">Loading the homepage editor…</p>}
      {query.isError && <p role="alert" className="text-destructive">{query.error.message}</p>}
      {query.data && <LayoutEditor initial={query.data.data} />}
    </main>
  );
}

function LayoutEditor({ initial }: { initial: Layout }) {
  const { csrf } = useAdminSession();
  const cache = useQueryClient();
  const [layout, setLayout] = useState(initial);
  const [sections, setSections] = useState(initial.draft);
  const [kind, setKind] = useState<HomepageSection["kind"]>("topic");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [mobile, setMobile] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const normalized = normalizeSections(sections);
  const signature = JSON.stringify(normalized);
  const saved = JSON.stringify(layout.draft);
  const dirty = signature !== saved;
  const hasChanges = saved !== JSON.stringify(layout.live.sections);
  const history = useInfiniteQuery({
    queryKey: historyKey,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api<VersionPage>(
      path + "/versions" + (pageParam ? "?before=" + pageParam : ""),
    ),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

  async function work(action: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    setError("");
    try { await action(); }
    catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }

  function write<T>(suffix: string, method: "PUT" | "POST", data: unknown) {
    return api<{ data: T }>(path + suffix, {
      method,
      headers: { "content-type": "application/json", "x-csrf-token": csrf },
      body: JSON.stringify(data),
    });
  }

  function move(index: number, direction: number) {
    const target = index + direction;
    if (target < 0 || target >= sections.length) return;
    const reordered = [...sections];
    [reordered[index], reordered[target]] = [reordered[target]!, reordered[index]!];
    setSections(reordered);
  }

  async function saveDraft() {
    const { data } = await write<Pick<Layout, "revision" | "draft">>("/draft", "PUT", { sections: normalized, revision: layout.revision });
    setLayout({ ...layout, ...data });
    setSections(data.draft);
    cache.setQueryData(["admin", "homepage"], { data: { ...layout, ...data } });
    setMessage("Draft saved.");
  }

  async function previewDraft() {
    const { data } = await write<HomepageContent>("/preview", "POST", { sections: normalized });
    setPreview({ content: data, signature });
  }

  async function activate(version?: number) {
    const endpoint = version === undefined ? "/publish" : "/versions/" + version + "/restore";
    const { data } = await write<Layout>(endpoint, "POST", { revision: layout.revision });
    setLayout(data);
    cache.setQueryData(["admin", "homepage"], { data });
    void cache.invalidateQueries({ queryKey: historyKey });
    setMessage(version === undefined ? "Published version " + data.live.version + "."
      : "Version " + data.live.version + " is live. Your draft is still available.");
  }

  const alreadyIncluded = (value: HomepageSection["kind"]) =>
    (value === "articles" || value === "spotlight") && sections.some(({ kind }) => kind === value);
  const currentPreview = preview?.signature === signature && preview?.version === undefined;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p><strong>Live version {layout.live.version}</strong> · {dirty ? "Unsaved changes" : hasChanges ? "Saved draft differs from live" : "Saved draft matches live"}</p>
        <a href="https://reelcast.therama.dev/" target="_blank" rel="noreferrer" className="text-primary underline">Open live homepage</a>
      </div>
      {error && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-sm text-destructive">{error}</p>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => {
            if (dirty && !window.confirm("Discard unsaved changes and reload the homepage draft?")) return;
            void work(async () => {
              const { data } = await api<{ data: Layout }>(path);
              setLayout(data);
              setSections(data.draft);
              setPreview(null);
              cache.setQueryData(["admin", "homepage"], { data });
              void cache.invalidateQueries({ queryKey: historyKey });
            });
          }}>Reload layout</Button>
        </div>
      )}
      {message && <p role="status" className="text-sm">{message}</p>}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section className="space-y-4 rounded-xl border bg-card p-4" aria-labelledby="homepage-editor-sections">
          <h2 className="font-display text-lg font-semibold" id="homepage-editor-sections">Draft sections</h2>
          <div className="flex flex-wrap items-end gap-2">
            <label className="grid min-w-40 flex-1 gap-1 text-sm">Section type
              <select className={selectClass} value={kind} disabled={busy}
                onChange={(event) => setKind(event.target.value as HomepageSection["kind"])}>
                {kinds.map((option) => <option key={option} value={option} disabled={alreadyIncluded(option)}>{labels[option]}</option>)}
              </select>
            </label>
            <Button variant="outline" disabled={busy || alreadyIncluded(kind) || sections.length >= 12}
              onClick={() => setSections([...sections, newSection(kind)])}>Add section</Button>
          </div>
          <ol className="space-y-2">
            {sections.map((item, index) => (
              <li key={item.id} className="rounded-lg border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 break-words font-medium">{item.title || labels[item.kind]}</span>
                  <div className="flex flex-wrap gap-1">
                    <Button size="icon" variant="ghost" aria-label={"Move " + item.title + " up"}
                      disabled={busy || index === 0} onClick={() => move(index, -1)}><ArrowUp aria-hidden="true" /></Button>
                    <Button size="icon" variant="ghost" aria-label={"Move " + item.title + " down"}
                      disabled={busy || index === sections.length - 1} onClick={() => move(index, 1)}><ArrowDown aria-hidden="true" /></Button>
                    <Button size="sm" variant="outline" aria-label={(item.hidden ? "Show " : "Hide ") + item.title}
                      disabled={busy} onClick={() => setSections(sections.map((section) =>
                        section.id === item.id ? { ...item, hidden: !item.hidden } : section))}>
                      {item.hidden ? "Show" : "Hide"}
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">{labels[item.kind]} · {item.hidden ? "Hidden" : "Visible"}</p>
                <details>
                  <summary className="mt-2 cursor-pointer text-sm">Settings</summary>
                  <fieldset disabled={busy}>
                    <SectionSettings item={item} update={(next) => setSections(sections.map((section) => section.id === next.id ? next : section))} />
                    <Button size="sm" variant="ghost" className="mt-2 text-destructive"
                      onClick={() => setSections(sections.filter(({ id }) => id !== item.id))}>Remove section</Button>
                  </fieldset>
                </details>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2 border-t pt-3">
            <Button variant="outline" disabled={busy || !dirty} onClick={() => void work(saveDraft)}>Save draft</Button>
            <Button variant="outline" disabled={busy} onClick={() => void work(previewDraft)}>Preview draft</Button>
            <Button disabled={busy || dirty || !hasChanges || !currentPreview}
              onClick={() => void work(() => activate())}>Publish layout</Button>
          </div>
        </section>
        <section aria-labelledby="homepage-preview" className="min-w-0 space-y-4 rounded-xl border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="homepage-preview" className="font-display text-lg font-semibold">
              {preview?.version !== undefined ? "Preview of version " + preview.version : "Draft preview"}
            </h2>
            <div role="group" aria-label="Preview size" className="flex gap-1">
              <Button size="sm" variant={mobile ? "ghost" : "secondary"} aria-pressed={!mobile} onClick={() => setMobile(false)}>Desktop</Button>
              <Button size="sm" variant={mobile ? "secondary" : "ghost"} aria-pressed={mobile} onClick={() => setMobile(true)}>Mobile</Button>
            </div>
          </div>
          {preview ? (
            <>
              {preview.version === undefined && !currentPreview && <p className="text-sm text-muted-foreground">Preview again to see your latest changes.</p>}
              {preview.content.sections.length === 0 && <p className="text-sm text-muted-foreground">No visible sections.</p>}
              <div className={mobile ? "mx-auto max-w-[390px]" : undefined}>
                <HomepageSections content={preview.content} preview />
              </div>
              {preview.version !== undefined && preview.version !== layout.live.version && (
                <div className="space-y-2 border-t pt-3">
                  <p className="text-sm text-muted-foreground">Restore this layout to the live homepage. Your draft stays available.</p>
                  <Button variant="outline" disabled={busy} onClick={() => {
                    if (window.confirm("Restore homepage version " + preview.version + " to the live site?")) {
                      void work(() => activate(preview.version));
                    }
                  }}>Restore version {preview.version}</Button>
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Preview the draft or select a version from history.</p>
          )}
        </section>
      </div>
      <section aria-labelledby="homepage-history" className="space-y-3">
        <h2 id="homepage-history" className="font-display text-lg font-semibold">Published versions</h2>
        {history.isError && <p role="alert" className="text-sm text-destructive">{history.error.message}</p>}
        <ul className="divide-y rounded-lg border">
          {history.data?.pages.flatMap((page) => page.data).map((item) => (
            <li key={item.version} className="flex flex-wrap items-center gap-2 p-3 text-sm">
              <span className="mr-auto">
                Version {item.version}{item.version === layout.live.version && " · Live"}
                {item.restoredFrom != null && " · Restored from " + item.restoredFrom}
                {" · " + versionTime.format(new Date(item.publishedAt)) + " IST"}
              </span>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void work(async () => {
                const { data } = await api<{ data: HomepageContent & { version: number } }>(path + "/versions/" + item.version);
                setPreview({ content: data, version: data.version });
              })}>Preview version {item.version}</Button>
            </li>
          ))}
        </ul>
        {history.hasNextPage && <Button variant="outline" disabled={history.isFetching} onClick={() => void history.fetchNextPage()}>
          Load older versions
        </Button>}
      </section>
    </>
  );
}
