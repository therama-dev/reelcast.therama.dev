import { StudioPage } from "./StudioPage";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAdminSession } from "../AdminSession";
import { api } from "../queries";
import { studioKey, studioProjectsQuery, studioWrite } from "./studio-queries";
import type { Orientation, StudioInput, StudioProject } from "./studio-types";

type Kind = "text" | "script" | "external_article" | "internal_article";
type Article = { articleId: string; title: string; publisher: string };
const kindLabel: Record<Kind, string> = {
  text: "Text or summary (drafted into a script)",
  script: "Script (spoken exactly as typed)",
  external_article: "Link to an article elsewhere",
  internal_article: "ReelCast article",
};
const dateTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

function NewProject() {
  const { csrf } = useAdminSession();
  const cache = useQueryClient();
  const navigate = useNavigate();
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [kind, setKind] = useState<Kind>("text");
  const [orientation, setOrientation] = useState<Orientation>("landscape");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [articleQuery, setArticleQuery] = useState("");
  const [article, setArticle] = useState<Article>();
  const articles = useQuery({
    queryKey: ["admin", "studio", "article-search", articleQuery],
    queryFn: ({ signal }) =>
      api<{ data: Article[] }>(
        "v2/editorial/videos/articles?offset=0" +
          (articleQuery ? "&q=" + encodeURIComponent(articleQuery) : ""),
        { signal },
      ),
    enabled: kind === "internal_article",
  });
  const create = useMutation({
    mutationFn: (input: StudioInput) =>
      studioWrite<{ data: StudioProject }>(csrf, "POST", "/projects", {
        requestId,
        orientation,
        input,
        ...(title.trim() ? { title: title.trim() } : {}),
      }),
    onSuccess: async ({ data }) => {
      setRequestId(crypto.randomUUID());
      await cache.invalidateQueries({ queryKey: [...studioKey, "projects"] });
      void navigate({ to: "/v2/studio/$id", params: { id: data.id } });
    },
  });
  const input: StudioInput | undefined =
    kind === "internal_article"
      ? article
        ? { kind, articleId: article.articleId }
        : undefined
      : kind === "external_article"
        ? url.trim()
          ? { kind, url: url.trim() }
          : undefined
        : text.trim()
          ? { kind, text: text.trim() }
          : undefined;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (input) create.mutate(input);
  }
  return (
    <form
      onSubmit={submit}
      className="grid gap-4 rounded-lg border p-4"
      aria-labelledby="studio-new"
    >
      <h2 id="studio-new" className="text-lg font-semibold">
        New video
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">
          What is it made from?
          <select
            className="rounded-md border bg-background px-3 py-2"
            value={kind}
            onChange={(e) => setKind(e.currentTarget.value as Kind)}
          >
            {(Object.keys(kindLabel) as Kind[]).map((k) => (
              <option key={k} value={k}>
                {kindLabel[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          Format
          <select
            className="rounded-md border bg-background px-3 py-2"
            value={orientation}
            onChange={(e) => setOrientation(e.currentTarget.value as Orientation)}
          >
            <option value="landscape">16:9 landscape, 1920×1080 (default)</option>
            <option value="vertical">9:16 vertical, 1080×1920</option>
          </select>
        </label>
      </div>
      <label className="grid gap-1 text-sm">
        Title (optional)
        <Input value={title} maxLength={200} onChange={(e) => setTitle(e.currentTarget.value)} />
      </label>
      {(kind === "text" || kind === "script") && (
        <label className="grid gap-1 text-sm">
          {kind === "script" ? "Script" : "Text or summary"}
          <textarea
            className="min-h-32 rounded-md border bg-background p-3"
            maxLength={20000}
            value={text}
            onChange={(e) => setText(e.currentTarget.value)}
          />
        </label>
      )}
      {kind === "external_article" && (
        <label className="grid gap-1 text-sm">
          Article link
          <Input
            type="url"
            placeholder="https://"
            value={url}
            onChange={(e) => setUrl(e.currentTarget.value)}
          />
        </label>
      )}
      {kind === "internal_article" && (
        <div className="grid gap-2">
          <label className="grid gap-1 text-sm">
            Search ReelCast articles
            <Input
              value={articleQuery}
              onChange={(e) => {
                setArticleQuery(e.currentTarget.value);
                setArticle(undefined);
              }}
            />
          </label>
          {article && (
            <p className="text-sm">
              Selected: <strong>{article.title}</strong>
            </p>
          )}
          <ul className="grid max-h-48 gap-1 overflow-y-auto text-sm">
            {articles.data?.data.map((a) => (
              <li key={a.articleId}>
                <button
                  type="button"
                  className="w-full rounded-md border px-3 py-2 text-left hover:bg-muted"
                  onClick={() => setArticle(a)}
                >
                  {a.title} <span className="text-muted-foreground">· {a.publisher}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {create.error && (
        <p role="alert" className="text-sm text-destructive">
          {create.error.message}
        </p>
      )}
      <div>
        <Button type="submit" disabled={!input || create.isPending}>
          {create.isPending ? "Creating…" : "Create project"}
        </Button>
      </div>
    </form>
  );
}

export function StudioProjects() {
  const [search, setSearch] = useState("");
  const [before, setBefore] = useState<string>();
  const list = useQuery(studioProjectsQuery(search, before));
  const navigate = useNavigate();
  return (
    <StudioPage>
      <div>
        <h1 className="font-display text-3xl font-semibold sm:text-4xl">Studio</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Create narrated videos from your own media. Studio saves finished videos to Nextcloud and
          never posts anything.
        </p>
      </div>
      <NewProject />
      <section aria-labelledby="studio-list" className="grid gap-3">
        <div className="flex items-end justify-between gap-3">
          <h2 id="studio-list" className="text-lg font-semibold">
            Projects
          </h2>
          <label className="grid gap-1 text-sm">
            Search titles
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.currentTarget.value);
                setBefore(undefined);
              }}
            />
          </label>
        </div>
        {list.error && (
          <p role="alert" className="text-sm text-destructive">
            {list.error.message}
          </p>
        )}
        {list.data?.data.length === 0 && (
          <p className="text-sm text-muted-foreground">No projects yet.</p>
        )}
        <ul className="grid gap-2">
          {list.data?.data.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 rounded-lg border p-3 text-left hover:bg-muted"
                onClick={() => void navigate({ to: "/v2/studio/$id", params: { id: p.id } })}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{p.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {p.orientation === "landscape" ? "16:9" : "9:16"} · updated{" "}
                    {dateTime.format(new Date(p.updatedAt))}
                  </span>
                </span>
                <span className="text-xs text-muted-foreground">Open</span>
              </button>
            </li>
          ))}
        </ul>
        {list.data?.page.nextBefore && (
          <div>
            <Button
              variant="outline"
              onClick={() => setBefore(list.data?.page.nextBefore ?? undefined)}
            >
              Older projects
            </Button>
          </div>
        )}
      </section>
    </StudioPage>
  );
}
