import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "./queries";

type Fields = { title: string; summary: string; body: string; ctaLabel: string | null; ctaUrl: string | null };
type Draft = Fields & { id: string; articleId: string | null; updatedAt: string };
type Drafts = { data: Draft[]; destinations: string[]; template: Fields };
type Delivery = { destination: string; status: string; attempts: number; postUrl: string | null; lastError: string | null };

const template = {
  title: "",
  summary: "",
  body: "",
  ctaLabel: null,
  ctaUrl: null,
};

export function EditorialPanel({ csrf }: { csrf: string }) {
  const { data, error, refetch } = useQuery({
    queryKey: ["admin", "editorial"],
    queryFn: () => api<Drafts>("editorial/drafts"),
  });
  const [fields, setFields] = useState<Fields>(template);
  const [current, setCurrent] = useState<Draft | null>(null);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [publishedUrl, setPublishedUrl] = useState("");
  const deliveries = useQuery({
    queryKey: ["admin", "editorial", current?.id, "deliveries"],
    queryFn: () => api<{ data: Delivery[] }>("editorial/drafts/" + current!.id + "/deliveries"),
    enabled: Boolean(current?.articleId),
    refetchInterval: 10_000,
  });

  async function retry(destination: string) {
    if (!current?.articleId || !window.confirm("Have you checked that this post is missing from " + destination + "?")) return;
    setBusy(true);
    setMessage("");
    try {
      await api("editorial/drafts/" + current.id + "/deliveries/" + encodeURIComponent(destination) + "/retry", {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ confirmedMissing: true }),
      });
      await deliveries.refetch();
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  }


  function edit(draft: Draft | null) {
    setCurrent(draft);
    setFields(draft ?? data?.template ?? template);
    setPreview(false);
    setMessage("");
    setPublishedUrl("");
  }

  function update(name: keyof Fields, value: string) {
    setFields((old) => ({ ...old, [name]: value }));
    setPreview(false);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const url = current ? "editorial/drafts/" + current.id : "editorial/drafts";
      const { data: saved } = await api<{ data: Draft }>(url, {
        method: current ? "PUT" : "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ ...fields, ctaLabel: fields.ctaLabel || null, ctaUrl: fields.ctaUrl || null }),
      });
      setCurrent(saved);
      setFields(saved);
      setPreview(true);
      await refetch();
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function publish() {
    if (!current || current.articleId || !preview || !data?.destinations.length) return;
    if (!window.confirm("Publish this article on Reelcast and queue all configured destinations?")) return;
    setBusy(true);
    setMessage("");
    try {
      const { data: result } = await api<{ data: { articleId: string; articleUrl: string } }>(
        "editorial/drafts/" + current.id + "/publish", {
          method: "POST", headers: { "x-csrf-token": csrf },
        },
      );
      setPublishedUrl(result.articleUrl);
      setCurrent({ ...current, articleId: result.articleId });
      await refetch();
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-5 space-y-4 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Reelcast originals</h2>
        <Button variant="outline" onClick={() => edit(null)}>New draft</Button>
      </div>
      {error && <p role="alert">{error.message}</p>}
      {data?.data.length ? (
        <ul className="space-y-1">
          {data.data.map((draft) => (
            <li key={draft.id}>
              <Button variant="ghost" onClick={() => edit(draft)}>
                {draft.title} · {draft.articleId ? "Published" : "Draft"}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <form className="grid max-w-2xl gap-3" onSubmit={save}>
        <fieldset disabled={busy || Boolean(current?.articleId)} className="grid gap-3">
          <label className="grid gap-1">Headline<Input value={fields.title} onChange={(e) => update("title", e.target.value)} required maxLength={180} /></label>
          <label className="grid gap-1">Summary<Textarea value={fields.summary} onChange={(e) => update("summary", e.target.value)} required maxLength={500} /></label>
          <label className="grid gap-1">Article<Textarea rows={9} value={fields.body} onChange={(e) => update("body", e.target.value)} required maxLength={20000} /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1">Optional link label<Input value={fields.ctaLabel ?? ""} onChange={(e) => update("ctaLabel", e.target.value)} /></label>
            <label className="grid gap-1">Optional link URL<Input value={fields.ctaUrl ?? ""} type="url" onChange={(e) => update("ctaUrl", e.target.value)} /></label>
          </div>
          <Button type="submit" className="w-fit">Save draft and preview</Button>
        </fieldset>
      </form>
      {message && <p role="alert" className="text-destructive">{message}</p>}
      {current?.articleId && (
        <section className="max-w-2xl space-y-2">
          <h3 className="font-medium">
            {deliveries.data?.data.length && deliveries.data.data.every((delivery) => delivery.status === "sent")
              ? "Published everywhere"
              : "Platform delivery"}
          </h3>
          {deliveries.error && <p role="alert">{deliveries.error.message}</p>}
          <ul className="space-y-2">
            {deliveries.data?.data.map((delivery) => (
              <li key={delivery.destination} className="flex flex-wrap items-center gap-2 rounded-md border p-2">
                <span className="capitalize">{delivery.destination}</span>
                <span className="text-sm text-muted-foreground">{delivery.status} · {delivery.attempts} attempts</span>
                {delivery.postUrl && <a className="text-primary underline" href={delivery.postUrl} target="_blank" rel="noreferrer">View post</a>}
                {delivery.status === "failed" && <Button variant="outline" size="sm" disabled={busy} onClick={() => void retry(delivery.destination)}>Retry</Button>}
                {delivery.lastError && <p className="w-full break-words text-xs text-muted-foreground">{delivery.lastError}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {preview && current && (
        <section className="max-w-2xl space-y-3 rounded-lg border p-4">
          <h3 className="text-sm text-muted-foreground">Article preview</h3>
          <p className="text-2xl font-semibold">{current.title}</p>
          <p>{current.summary}</p>
          <p className="whitespace-pre-wrap">{current.body}</p>
          {current.ctaLabel && <p className="text-primary">{current.ctaLabel}</p>}
          <p className="text-sm text-muted-foreground">Destinations · {data?.destinations.join(", ") || "None configured"}</p>
          {publishedUrl ? (
            <a href={publishedUrl} target="_blank" rel="noreferrer" className="text-primary underline">Open published article</a>
          ) : !current.articleId ? (
            <Button onClick={() => void publish()} disabled={busy || !data?.destinations.length}>Approve and publish</Button>
          ) : null}
        </section>
      )}
    </section>
  );
}
