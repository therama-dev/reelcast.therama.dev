import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, ChevronLeft, ChevronRight, Film } from "lucide-react";
import { ActorAvatar } from "@/components/ActorChip";
import { NewsCard } from "@/components/NewsCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { actorAnnouncementsQuery, NEWS_DEFAULT_PER_PAGE } from "@/lib/queries";

export const Route = createFileRoute("/actor/$tmdbId")({
  loader: ({ context, params }) => {
    const tmdbId = Number(params.tmdbId);
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) return null;
    return context.queryClient.ensureQueryData(actorAnnouncementsQuery(tmdbId));
  },
  head: ({ loaderData }) => {
    const actor = loaderData?.actor;
    return {
      meta: [
        { title: actor ? `${actor.name} — Reelcast` : "Actor — Reelcast" },
        ...(actor?.biography
          ? [{ name: "description", content: actor.biography.slice(0, 160) }]
          : []),
      ],
    };
  },
  component: ActorPage,
});

function ActorPage() {
  const { tmdbId: rawId } = Route.useParams();
  const tmdbId = Number(rawId);
  const validId = Number.isInteger(tmdbId) && tmdbId > 0;
  const [page, setPage] = useState(1);
  const [ottOnly, setOttOnly] = useState(false);

  if (!validId) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-8 sm:py-10">
        <Link
          to="/"
          className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          All articles
        </Link>
        <section className="rounded-lg border bg-card p-6 sm:p-8">
          <h1 className="font-display text-2xl font-bold">Invalid actor ID</h1>
          <p className="mt-2 text-muted-foreground">The requested actor identifier is not valid.</p>
        </section>
      </main>
    );
  }

  return <ActorArticlesView tmdbId={tmdbId} page={page} setPage={setPage} ottOnly={ottOnly} setOttOnly={setOttOnly} />;
}

function ActorArticlesView({
  tmdbId,
  page,
  setPage,
  ottOnly,
  setOttOnly,
}: {
  tmdbId: number;
  page: number;
  setPage: (p: number) => void;
  ottOnly: boolean;
  setOttOnly: (v: boolean) => void;
}) {
  const perPage = NEWS_DEFAULT_PER_PAGE;
  const { data: result } = useSuspenseQuery(actorAnnouncementsQuery(tmdbId, page, perPage, ottOnly));
  const { actor, total, data: articles, error } = result;
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const [bioExpanded, setBioExpanded] = useState(false);

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:py-10">
      <Link
        to="/"
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        All articles
      </Link>

      {!actor ? (
        <section className="rounded-lg border bg-card p-6 sm:p-8" aria-live="polite">
          <h1 className="font-display text-2xl font-bold">Actor unavailable</h1>
          <p className="mt-2 text-muted-foreground">{error ?? "This actor could not be found."}</p>
        </section>
      ) : (
        <>
          <header className="mb-8 flex flex-col gap-5 rounded-lg border bg-card p-5 sm:flex-row sm:items-start sm:p-6">
            <ActorAvatar
              name={actor.name}
              profilePath={actor.profilePath}
              tmdbSize="w185"
              sizeClass="size-24 sm:size-28"
              textClass="text-2xl"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
                  {actor.name}
                </h1>
                {actor.knownForDepartment && (
                  <Badge variant="secondary">{actor.knownForDepartment}</Badge>
                )}
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {total} tagged article{total === 1 ? "" : "s"}
                {ottOnly ? " (OTT only)" : ""}
              </p>
              {actor.knownForTitles.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <Film className="mr-0.5 size-3.5 text-muted-foreground" aria-hidden="true" />
                  {actor.knownForTitles.slice(0, 6).map((title) => (
                    <Badge key={title} variant="outline" className="font-normal">
                      {title}
                    </Badge>
                  ))}
                </div>
              )}
              {actor.biography && (
                <div className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  <p className={bioExpanded ? "" : "line-clamp-3"}>{actor.biography}</p>
                  {actor.biography.length > 220 && (
                    <button
                      type="button"
                      onClick={() => setBioExpanded((v) => !v)}
                      className="mt-1 text-xs font-medium text-primary hover:underline"
                    >
                      {bioExpanded ? "Show less" : "Read more"}
                    </button>
                  )}
                </div>
              )}
            </div>
          </header>

          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-lg border bg-muted/40 p-1">
              <button
                type="button"
                onClick={() => {
                  setOttOnly(false);
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1 text-sm font-medium transition-colors ${
                  !ottOnly ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                All Articles
              </button>
              <button
                type="button"
                onClick={() => {
                  setOttOnly(true);
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1 text-sm font-medium transition-colors ${
                  ottOnly ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                OTT Releases Only
              </button>
            </div>
            {totalPages > 1 && (
              <span className="text-xs text-muted-foreground">
                Page {page} of {totalPages}
              </span>
            )}
          </div>

          {articles.length === 0 ? (
            <div className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
              {ottOnly
                ? `No OTT release articles tagged for ${actor.name} yet.`
                : `No articles tagged for ${actor.name} yet.`}
            </div>
          ) : (
            <div className="space-y-3">
              {articles.map((item) => (
                <NewsCard key={item.id} item={item} />
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <nav className="mt-6 flex items-center justify-between" aria-label="Pagination">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage(Math.max(1, page - 1))}
              >
                <ChevronLeft className="mr-1 size-4" />
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {page} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage(Math.min(totalPages, page + 1))}
              >
                Next
                <ChevronRight className="ml-1 size-4" />
              </Button>
            </nav>
          )}
        </>
      )}
    </main>
  );
}
