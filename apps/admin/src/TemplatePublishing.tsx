import { useQuery } from "@tanstack/react-query";
import { getRouteApi, useBlocker } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AdminLink } from "./AdminLink";
import { useAdminSession } from "./AdminSession";
import { api } from "./queries";
import { XComposerLink } from "./XComposerLink";

const route = getRouteApi("/v2/editorial/publishing");
const path = "v2/editorial/drafts";
type Section = "featured" | "ott" | "theatrical" | "casting";
type Template = { id: string; label: string; body: string; sections: Section[]; original: boolean };
type DraftFields = {
  templateId: string;
  title: string;
  summary: string;
  body: string;
  ctaLabel: string | null;
  ctaUrl: string | null;
  sections: Section[];
  destinations: string[];
};
type Draft = DraftFields & {
  id: string;
  revision: number;
  articleId: string | null;
  articleUrl: string;
  captions: { destination: string; text: string }[];
  importSource?: {
    name: string; url: string; publishedAt: string | null; title: string | null;
    socialPending?: boolean; warnings: string[]; evidence: { claim: string; excerpt: string }[];
  };
};
type Catalogue = {
  data: Pick<Draft, "id" | "title" | "articleId">[];
  templates: Template[];
  sections: { id: Section; label: string }[];
  destinations: string[];
};
type Delivery = { id: string; destination: string; status: string };
type DraftDetail = { data: Draft; deliveries?: Delivery[] };

function newFields(template: Template): DraftFields {
  return {
    templateId: template.id, title: "", summary: "", body: template.body,
    ctaLabel: null, ctaUrl: null, sections: template.sections, destinations: [],
  };
}

function fieldsFromDraft(draft: Draft): DraftFields {
  const { templateId, title, summary, body, ctaLabel, ctaUrl, sections, destinations } = draft;
  return { templateId, title, summary, body, ctaLabel, ctaUrl, sections, destinations };
}

function toggle<T>(items: T[], value: T, checked: boolean) {
  return checked ? [...items, value] : items.filter((item) => item !== value);
}

export function TemplatePublishing() {
  const { csrf } = useAdminSession();
  const { draft: requestedDraftId } = route.useSearch();
  const navigate = route.useNavigate();
  const catalogue = useQuery({ queryKey: ["admin", "template-drafts"], queryFn: () => api<Catalogue>(path) });
  const [fields, setFields] = useState<DraftFields | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [preview, setPreview] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useBlocker({
    shouldBlockFn: ({ current, next }) => dirty &&
      (current.pathname !== next.pathname || current.searchStr !== next.searchStr) &&
      !window.confirm("Discard unsaved changes to this draft?"),
    enableBeforeUnload: dirty,
  });

  useEffect(() => {
    if (!requestedDraftId) return;
    const controller = new AbortController();
    setBusy(true);
    setError("");
    void api<DraftDetail>(path + "/" + encodeURIComponent(requestedDraftId), { signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setDraft(data);
        setFields(fieldsFromDraft(data));
        setDirty(false);
        setPreview(true);
      })
      .catch((error: Error) => { if (!controller.signal.aborted) setError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [requestedDraftId]);

  const publishedId = draft?.articleId ? draft.id : null;
  const deliveries = useQuery({
    queryKey: ["admin", "template-draft-deliveries", publishedId],
    queryFn: () => api<DraftDetail>(path + "/" + encodeURIComponent(publishedId ?? "")),
    enabled: Boolean(publishedId && (draft?.importSource || draft?.destinations.length)),
    refetchInterval: ({ state }) =>
      !state.data || state.data.data?.importSource?.socialPending || state.data.deliveries?.some(({ status }) => status === "pending" || status === "sending") ? 5_000 : false,
  });
  const data = catalogue.data;
  const template = data?.templates.find(({ id }) => id === fields?.templateId);

  function update<K extends keyof DraftFields>(key: K, value: DraftFields[K]) {
    setFields((current) => current ? { ...current, [key]: value } : null);
    setDirty(true);
    setPreview(false);
  }

  function start(template: Template) {
    if (dirty && !window.confirm("Discard unsaved changes to this draft?")) return;
    setDirty(false);
    setDraft(null);
    setFields(newFields(template));
    if (requestedDraftId) void navigate({ search: {}, ignoreBlocker: true });
    setPreview(false);
    setError("");
  }

  function open(id: string) {
    void navigate({ search: { draft: id } });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!fields || draft?.articleId) return;
    setBusy(true);
    setError("");
    try {
      const body = { ...fields, ctaLabel: fields.ctaLabel?.trim() || null, ctaUrl: fields.ctaUrl?.trim() || null };
      const { data: saved } = await api<DraftDetail>(draft ? path + "/" + draft.id : path, {
        method: draft ? "PUT" : "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify(draft ? { ...body, revision: draft.revision } : body),
      });
      setDraft(saved);
      setFields(fieldsFromDraft(saved));
      setDirty(false);
      setPreview(true);
      void catalogue.refetch();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function publish() {
    if (!draft || draft.articleId || !preview) return;
    setBusy(true);
    setError("");
    try {
      const { data: published } = await api<DraftDetail>(path + "/" + draft.id + "/publish", {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ revision: draft.revision }),
      });
      setDraft(published);
      void catalogue.refetch();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-7 sm:px-6">
      <h1 className="font-display text-3xl font-semibold sm:text-4xl">Publishing</h1>
      {catalogue.isPending && <p role="status">Loading templates and drafts…</p>}
      {catalogue.isError && (
        <div className="space-y-2">
          <p role="alert" className="text-destructive">{catalogue.error.message}</p>
          <Button variant="outline" onClick={() => void catalogue.refetch()}>Reload templates and drafts</Button>
        </div>
      )}
      {data && (
        <>
          {draft?.importSource ? (
            <Button variant="outline" onClick={() => { if (template) start(template); }} disabled={busy || !template}>Start another draft</Button>
          ) : <section aria-labelledby="publishing-templates" className="space-y-2">
            <h2 id="publishing-templates" className="font-display text-lg font-semibold">Start from a template</h2>
            <div className="flex flex-wrap gap-2">
              {data.templates.map((item) => (
                <Button key={item.id} variant="outline" disabled={busy} onClick={() => start(item)}>{item.label}</Button>
              ))}
            </div>
          </section>}
          {data.data.length > 0 && (
            <section aria-labelledby="publishing-drafts" className="space-y-2">
              <h2 id="publishing-drafts" className="font-display text-lg font-semibold">Recent drafts and articles</h2>
              <ul className="max-h-48 divide-y overflow-y-auto rounded-lg border bg-card">
                {data.data.map((item) => (
                  <li key={item.id}>
                    <button type="button" disabled={busy} onClick={() => void open(item.id)}
                      className="flex w-full flex-wrap items-center justify-between gap-2 p-3 text-left text-sm hover:bg-muted disabled:opacity-50"
                      aria-current={item.id === draft?.id ? "true" : undefined}>
                      <span>{item.title}</span><span className="text-muted-foreground">{item.articleId ? "Published" : "Draft"}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="grid gap-5 xl:grid-cols-2">
            {fields && !draft?.articleId && (
              <form className="space-y-3 rounded-xl border bg-card p-4 sm:p-5" onSubmit={save}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-semibold">{template?.label ?? "Draft"}</h2>
                  {dirty && <span className="text-xs text-muted-foreground">Unsaved changes</span>}
                </div>
                <fieldset disabled={busy} className="grid gap-3">
                  <label className="grid gap-1 text-sm">Headline
                    <Input required minLength={3} maxLength={180} value={fields.title} onChange={(e) => update("title", e.target.value)} />
                  </label>
                  <label className="grid gap-1 text-sm">Summary
                    <Textarea required maxLength={500} value={fields.summary} onChange={(e) => update("summary", e.target.value)} />
                  </label>
                  <label className="grid gap-1 text-sm">Article body
                    <Textarea required rows={8} maxLength={20_000} value={fields.body} onChange={(e) => update("body", e.target.value)} />
                  </label>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <label className="grid gap-1 text-sm">Optional link label
                      <Input maxLength={100} value={fields.ctaLabel ?? ""} onChange={(e) => update("ctaLabel", e.target.value)} />
                    </label>
                    <label className="grid gap-1 text-sm">Optional HTTPS link
                      <Input type="url" maxLength={2048} value={fields.ctaUrl ?? ""} onChange={(e) => update("ctaUrl", e.target.value)} />
                    </label>
                  </div>
                  <fieldset className="space-y-2 rounded-lg border p-3">
                    <legend className="px-1 text-sm font-medium">ReelCast sections</legend>
                    <p className="text-sm text-muted-foreground">Every article appears in Articles. Choose additional sections.</p>
                    <div className="flex flex-wrap gap-3">
                      {data.sections.map(({ id, label }) => (
                        <label key={id} className="flex items-center gap-1.5 text-sm">
                          <input type="checkbox" className="accent-primary" checked={fields.sections.includes(id)}
                            disabled={id === "featured" && template?.original}
                            onChange={(e) => update("sections", toggle(fields.sections, id, e.target.checked))} />
                          {label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <fieldset className="space-y-2 rounded-lg border p-3">
                    <legend className="px-1 text-sm font-medium">Social destinations</legend>
                    <p className="text-sm text-muted-foreground">{draft?.importSource
                      ? "Leave all destinations unchecked to use the configured social channels after enrichment."
                      : "Leave all destinations unchecked to publish on ReelCast only."}</p>
                    <div className="flex flex-wrap gap-3">
                      {[...new Set([...data.destinations, ...fields.destinations])].map((destination) => (
                        <label key={destination} className="flex items-center gap-1.5 text-sm capitalize">
                          <input type="checkbox" className="accent-primary" checked={fields.destinations.includes(destination)}
                            onChange={(e) => update("destinations", toggle(fields.destinations, destination, e.target.checked))} />
                          {destination}{!data.destinations.includes(destination) && " (unavailable)"}
                        </label>
                      ))}
                    </div>
                    {!data.destinations.length && <p className="text-sm text-muted-foreground">No destinations configured.</p>}
                  </fieldset>
                  <Button type="submit" className="w-fit">{busy ? "Working…" : "Save draft and preview"}</Button>
                </fieldset>
              </form>
            )}
            {preview && draft && (
              <section aria-labelledby="article-preview" className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
                <h2 id="article-preview" className="text-sm font-medium text-muted-foreground">{draft.articleId ? "Published article" : "Article preview"}</h2>
                <article className="space-y-3">
                  <h3 className="break-words font-display text-2xl font-semibold">{draft.title}</h3>
                  <p className="text-muted-foreground">{draft.summary}</p>
                  <p className="whitespace-pre-wrap break-words">{draft.body}</p>
                  {draft.importSource && (
                    <a href={draft.importSource.url} target="_blank" rel="noreferrer" className="text-primary underline">
                      Read the source at {draft.importSource.name}
                    </a>
                  )}
                  {draft.ctaUrl && draft.ctaLabel && (
                    <a href={draft.ctaUrl} target="_blank" rel="noreferrer" className="text-primary underline">{draft.ctaLabel}</a>
                  )}
                </article>
                {draft.importSource && <details className="space-y-2 rounded-lg border p-3 text-sm" open>
                  <summary className="cursor-pointer font-medium">Source evidence</summary>
                  {draft.importSource.title && <p>{draft.importSource.title}</p>}
                  {draft.importSource.publishedAt && <time dateTime={draft.importSource.publishedAt}>
                    {new Date(draft.importSource.publishedAt).toLocaleDateString()}
                  </time>}
                  {draft.importSource.warnings.map((warning) => <p key={warning} className="text-muted-foreground">{warning}</p>)}
                  <ul className="space-y-2">{draft.importSource.evidence.map(({ claim, excerpt }, index) => (
                    <li key={index}><span className="font-medium">{claim}</span><blockquote className="text-muted-foreground">{excerpt}</blockquote></li>
                  ))}</ul>
                </details>}
                <div className="space-y-2 border-t pt-3 text-sm">
                  <p>Sections · {["Articles", ...data.sections.filter(({ id }) => draft.sections.includes(id)).map(({ label }) => label)].join(", ")}</p>
                  <p>{draft.destinations.length ? "Destinations · " + draft.destinations.join(", ") : "ReelCast only"}</p>
                  {!draft.articleId && draft.captions.map(({ destination, text }) => (
                    <details key={destination} className="rounded-md border p-2">
                      <summary className="cursor-pointer capitalize">{destination} caption preview</summary>
                      <p className="mt-2 whitespace-pre-wrap break-words">{text}</p>
                    </details>
                  ))}
                </div>
                {draft.articleId ? (
                  <div className="space-y-2">
                    <p role="status">Published on ReelCast{deliveries.data?.data?.importSource?.socialPending
                      ? ". Social delivery is waiting for article enrichment."
                      : draft.destinations.length > 0 ? ". Check social deliveries below." : "."}</p>
                    <div className="flex flex-wrap items-center gap-3">
                      <a href={draft.articleUrl} target="_blank" rel="noreferrer" className="text-primary underline">Open published article</a>
                      <XComposerLink title={draft.title} articleId={draft.articleId} downloadImage />
                    </div>
                    {deliveries.isError && <p role="alert" className="text-sm text-destructive">{deliveries.error.message}</p>}
                    {deliveries.data?.deliveries?.map((delivery) => (
                      <p key={delivery.id} className="text-sm">
                        <AdminLink to="/v2/publishing/deliveries/$id" params={{ id: delivery.id }} className="capitalize text-primary underline">
                          {delivery.destination} · {delivery.status}
                        </AdminLink>
                      </p>
                    ))}
                  </div>
                ) : (
                  <Button disabled={busy} onClick={() => void publish()}>
                    {busy ? "Working…" : draft.destinations.length
                      ? "Publish on ReelCast and queue " + draft.destinations.length + (draft.destinations.length === 1 ? " destination" : " destinations")
                      : draft.importSource && draft.captions.length ? "Publish on ReelCast and share automatically" : "Publish on ReelCast only"}
                  </Button>
                )}
              </section>
            )}
          </div>
        </>
      )}
    </main>
  );
}
