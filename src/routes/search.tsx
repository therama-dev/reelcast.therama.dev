import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { NewsCard } from "@/components/NewsCard";
import { announcementSearchQuery } from "@/lib/queries";

type SearchParams = { q?: string | undefined };

export const Route = createFileRoute("/search")({
  validateSearch: (search: Record<string, unknown>): SearchParams => {
    const query = typeof search["q"] === "string" ? search["q"].trim().slice(0, 120) : "";
    return { q: query || undefined };
  },
  loaderDeps: ({ search }) => ({ query: search.q ?? "" }),
  loader: ({ context, deps }) =>
    deps.query
      ? context.queryClient.ensureQueryData(announcementSearchQuery(deps.query))
      : { data: [] },
  head: () => ({
    meta: [{ title: "Search articles — Reelcast" }, { name: "robots", content: "noindex, follow" }],
  }),
  component: SearchPage,
});

function SearchPage() {
  const { q } = Route.useSearch();
  const result = Route.useLoaderData();
  const error = "error" in result ? result.error : undefined;

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
      <Link
        to="/"
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        All articles
      </Link>
      <p className="mb-2 text-sm font-semibold uppercase tracking-[0.25em] text-accent">Search</p>
      <h1 className="font-display text-3xl font-bold sm:text-4xl">
        {q ? `Results for “${q}”` : "Search articles"}
      </h1>

      {!q ? (
        <p className="mt-3 text-muted-foreground">Enter a title, publisher, or topic above.</p>
      ) : (
        <>
          {error && (
            <p className="mt-5 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm">
              {error}
            </p>
          )}
          <p className="mt-4 text-sm text-muted-foreground">
            {result.data.length > 0
              ? `${result.data.length}${result.data.length === 100 ? "+" : ""} matching article${result.data.length === 1 ? "" : "s"}`
              : error
                ? ""
                : "No matching articles found."}
          </p>
          <div className="mt-4 space-y-3">
            {result.data.map((article) => (
              <NewsCard key={article.id} item={article} />
            ))}
          </div>
        </>
      )}
    </main>
  );
}
