import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAdminSession } from "./AdminSession";
import { api } from "./queries";
import { XComposerLink } from "./XComposerLink";

type Placement = "automatic" | "featured" | "pinned" | "removed";
type Article = {
  id: string;
  title: string;
  source: string;
  ready: boolean;
  featured: boolean;
  featurePlus?: boolean;
  featurePlusEligible?: boolean;
  placement: Placement;
  articleUrl: string;
};
type SearchResults = { data: Article[]; nextOffset: number | null };
const featuredKey = ["admin", "featured-articles"] as const;

const actionResult: Record<Placement, string> = {
  featured: "Featured",
  pinned: "Pinned",
  removed: "Removed from Featured",
  automatic: "Restored automatic placement for",
};

function placementLabel(article: Article) {
  if (article.placement === "pinned") return "Pinned";
  if (article.placement === "featured") return "Featured manually";
  if (article.placement === "removed") return "Removed manually";
  return article.featured ? "Featured automatically" : "Automatic";
}

export function FeaturedPlacement() {
  const { csrf } = useAdminSession();
  const cache = useQueryClient();
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"all" | "featured" | "originals">("featured");
  const [offset, setOffset] = useState(0);
  const query = useQuery({
    queryKey: [...featuredKey, view, search, offset],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ view, offset: String(offset) });
      if (search) params.set("q", search);
      return api<SearchResults>("v2/editorial/featured?" + params, { signal });
    },
  });
  const placement = useMutation({
    mutationFn: ({ id, action }: { id: string; action: Placement }) =>
      api<{ data: Article; previousPlacement: Placement }>("v2/editorial/featured/" + encodeURIComponent(id), {
        method: "PUT",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ placement: action }),
      }),
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: featuredKey });
    },
  });

  const featurePlus = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      api<{ data: Article }>("v2/editorial/featured/" + encodeURIComponent(id) + "/feature-plus", {
        method: "PUT", headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ enabled }),
      }),
    onSuccess: () => cache.invalidateQueries({ queryKey: featuredKey }),
  });
  const writePending = placement.isPending || featurePlus.isPending;

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch(input.trim());
    setView(input.trim() ? "all" : "featured");
    setOffset(0);
  }

  return (
    <main className="mx-auto max-w-5xl space-y-5 px-4 py-7 sm:px-6">
      <header>
        <h1 className="font-display text-3xl font-semibold sm:text-4xl">Featured</h1>
        <p className="mt-1 text-sm text-muted-foreground">Manage Featured placement and FeaturePlus for ReelCast originals.</p>
      </header>
      <form className="flex flex-wrap items-end gap-2" onSubmit={submitSearch}>
        <label className="grid min-w-0 flex-1 gap-1.5 text-sm font-medium">
          Find an article
          <Input type="search" value={input} onChange={(event) => setInput(event.target.value)}
            placeholder="Title, article ID, or URL" maxLength={2048} />
        </label>
        <Button type="submit">Search</Button>
      </form>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Article view">
        {(["featured", "all", "originals"] as const).map((tab) => (
          <Button key={tab} size="sm" variant={view === tab ? "secondary" : "ghost"} aria-pressed={view === tab}
            onClick={() => { setView(tab); setOffset(0); }}>
            {tab === "featured" ? "Featured only" : tab === "originals" ? "ReelCast originals" : "All articles"}
          </Button>
        ))}
      </div>
      {placement.isSuccess && (
        <p className="text-sm" role="status">
          {actionResult[placement.data.data.placement]} · {placement.data.data.title}
        </p>
      )}
      {featurePlus.isSuccess && <p className="text-sm" role="status">
        {featurePlus.data.data.featurePlus ? "FeaturePlus enabled" : "FeaturePlus cleared"} · {featurePlus.data.data.title}
      </p>}
      {featurePlus.isError && <p className="text-sm text-destructive" role="alert">{featurePlus.error.message}</p>}
      {placement.isError && <p className="text-sm text-destructive" role="alert">{placement.error.message}</p>}
      {query.isError && <p className="text-sm text-destructive" role="alert">{query.error.message}</p>}
      {query.isPending && <p className="text-sm text-muted-foreground" role="status">Loading articles…</p>}
      {query.data?.data.length === 0 && (
        <p className="rounded-lg border p-4 text-sm text-muted-foreground">
          {search ? "No matching articles." : "No articles in this view."}
        </p>
      )}
      <ul className="divide-y rounded-xl border bg-card empty:hidden">
        {query.data?.data.map((article) => (
          <li key={article.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0 flex-1 basis-60 space-y-1">
              <a href={article.articleUrl} target="_blank" rel="noreferrer"
                className="break-words font-medium hover:underline">{article.title}</a>
              <p className="text-sm text-muted-foreground">
                {article.source} · {placementLabel(article)}{article.featurePlus ? " · FeaturePlus" : ""}{article.ready ? "" : " · Awaiting publication"}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5" aria-label={"Actions for " + article.title} role="group">
              {article.ready && <XComposerLink title={article.title} articleId={article.id} downloadImage />}
              {(article.featurePlusEligible || article.featurePlus) && (
                <Button size="sm" variant="outline" disabled={writePending} onClick={() => {
                  placement.reset();
                  featurePlus.mutate({ id: article.id, enabled: !article.featurePlus });
                }}>
                  {article.featurePlus ? "Clear FeaturePlus" : "Enable FeaturePlus"}
                </Button>
              )}
              {article.placement !== "featured" && (
                <Button size="sm" variant="outline" disabled={!article.ready || writePending}
                  onClick={() => placement.mutate({ id: article.id, action: "featured" })}>
                  {article.placement === "pinned" ? "Unpin" : "Feature"}
                </Button>
              )}
              {article.placement !== "pinned" && (
                <Button size="sm" variant="outline" disabled={!article.ready || writePending}
                  onClick={() => placement.mutate({ id: article.id, action: "pinned" })}>
                  Pin
                </Button>
              )}
              {article.featured && (
                <Button size="sm" variant="outline" disabled={writePending}
                  onClick={() => placement.mutate({ id: article.id, action: "removed" })}>
                  Remove from Featured
                </Button>
              )}
              {article.placement !== "automatic" && (
                <Button size="sm" variant="ghost" disabled={writePending}
                  onClick={() => placement.mutate({ id: article.id, action: "automatic" })}>
                  Restore automatic
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {(offset > 0 || query.data?.nextOffset != null) && (
        <div className="flex gap-2">
          {offset > 0 && <Button size="sm" variant="outline" onClick={() => setOffset(Math.max(0, offset - 20))}>Previous</Button>}
          {query.data?.nextOffset != null && (
            <Button size="sm" variant="outline" onClick={() => setOffset(query.data?.nextOffset ?? offset)}>Next</Button>
          )}
        </div>
      )}
    </main>
  );
}
