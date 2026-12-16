import { useState } from "react";
import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { ChevronLeft, ChevronRight, Film } from "lucide-react";
import { ActorAvatar } from "@/components/ActorChip";
import { NewsCard } from "@/components/NewsCard";
import { Poster } from "@/components/Poster";
import { Breadcrumbs, PageUnavailable } from "@/components/seo/Breadcrumbs";
import { PathLink } from "@/components/seo/PathLink";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { actorAnnouncementsQuery, NEWS_DEFAULT_PER_PAGE, personPageQuery } from "@/lib/queries";
import { idSlug, missingHead, parseIdSlug, titlePath } from "@/lib/seo";
import { personCrumbs, personFromActor, personHead } from "@/lib/seo-pages";
import { pageCacheHeaders } from "@/lib/seo-routes";
import type { PersonPage } from "@/lib/seo.types";

export const Route = createFileRoute("/actor/$tmdbId")({
  loader: async ({ context, params }) => {
    const tmdbId = parseIdSlug(params.tmdbId);
    if (!tmdbId) throw notFound();
    const [articles, profile] = await Promise.all([
      context.queryClient.ensureQueryData(actorAnnouncementsQuery(tmdbId)),
      context.queryClient.ensureQueryData(personPageQuery(tmdbId)),
    ]);
    const person =
      profile.data ?? (articles.actor ? personFromActor(articles.actor, articles.total) : null);
    if (!person) {
      if (profile.notFound && articles.error === "Actor not found.") throw notFound();
      return { tmdbId, person: null, error: articles.error ?? profile.error ?? null };
    }
    const canonical = idSlug(tmdbId, person.name);
    if (params.tmdbId !== canonical)
      throw redirect({ href: `/actor/${canonical}`, statusCode: 301 });
    return {
      tmdbId,
      person: { ...person, articleCount: Math.max(person.articleCount, articles.total) },
      error: null,
    };
  },
  head: ({ loaderData }) =>
    loaderData?.person ? personHead(loaderData.person) : missingHead("Actor"),
  headers: ({ loaderData }) => pageCacheHeaders(!!loaderData?.person),
  component: ActorPage,
});

function ActorPage() {
  const { tmdbId, person, error } = Route.useLoaderData();
  if (!person)
    return (
      <PageUnavailable title="Actor unavailable" message={error ?? "Please try again shortly."} />
    );
  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:py-10">
      <Breadcrumbs crumbs={personCrumbs(person)} />
      <PersonHeader person={person} />
      <Filmography person={person} />
      <ActorArticlesView tmdbId={tmdbId} name={person.name} />
    </main>
  );
}

function PersonHeader({ person }: { person: PersonPage }) {
  const [bioExpanded, setBioExpanded] = useState(false);
  const born = person.birthday ? format(parseISO(person.birthday), "d MMMM yyyy") : null;
  return (
    <header className="mb-8 flex flex-col gap-5 rounded-lg border bg-card p-5 sm:flex-row sm:items-start sm:p-6">
      <ActorAvatar
        name={person.name}
        profilePath={person.profilePath}
        tmdbSize="w185"
        sizeClass="size-24 sm:size-28"
        textClass="text-2xl"
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            {person.name}
          </h1>
          {person.knownForDepartment && (
            <Badge variant="secondary">{person.knownForDepartment}</Badge>
          )}
        </div>
        {(born || person.placeOfBirth) && (
          <p className="mt-1 text-sm text-muted-foreground">
            {born && (
              <>
                Born <time dateTime={person.birthday!}>{born}</time>
              </>
            )}
            {born && person.placeOfBirth ? " in " : ""}
            {!born && person.placeOfBirth ? "From " : ""}
            {person.placeOfBirth}
          </p>
        )}
        <p className="mt-1 text-sm text-muted-foreground">
          {person.articleCount} tagged article{person.articleCount === 1 ? "" : "s"}
        </p>
        {person.knownFor.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <Film className="mr-0.5 size-3.5 text-muted-foreground" aria-hidden="true" />
            <span className="sr-only">Known for:</span>
            {person.knownFor.slice(0, 6).map((k) => (
              <Badge key={k.mediaType + k.title} variant="outline" className="font-normal">
                {k.title}
                {k.year ? ` (${k.year})` : ""}
              </Badge>
            ))}
          </div>
        )}
        {person.biography && (
          <div className="mt-3 text-sm leading-relaxed text-muted-foreground">
            <p className={bioExpanded ? "" : "line-clamp-3"}>{person.biography}</p>
            {person.biography.length > 220 && (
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
  );
}

function Filmography({ person }: { person: PersonPage }) {
  if (!person.filmography.length) return null;
  return (
    <section className="mb-10" aria-labelledby="filmography">
      <h2 id="filmography" className="mb-3 font-display text-xl font-semibold">
        {person.name} films and series on Reelcast
      </h2>
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {person.filmography.map((f) => (
          <li key={f.mediaType + f.tmdbId}>
            <PathLink to={titlePath(f.mediaType, f.tmdbId, f.title)} className="group block">
              <Poster
                src={f.posterUrl}
                title={f.title}
                className="aspect-[2/3] w-full rounded-lg border transition group-hover:border-primary/50"
              />
              <span className="mt-1.5 block text-sm font-semibold leading-tight group-hover:text-primary">
                {f.title}
              </span>
              <span className="block text-xs text-muted-foreground">
                {[
                  f.releaseDate?.slice(0, 4),
                  f.mediaType === "tv" ? "Series" : null,
                  f.character ?? f.job,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </PathLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ActorArticlesView({ tmdbId, name }: { tmdbId: number; name: string }) {
  const [page, setPage] = useState(1);
  const [ottOnly, setOttOnly] = useState(false);
  const perPage = NEWS_DEFAULT_PER_PAGE;
  const { data: result } = useSuspenseQuery(
    actorAnnouncementsQuery(tmdbId, page, perPage, ottOnly),
  );
  const { total, data: articles } = result;
  const totalPages = Math.max(1, Math.ceil(total / perPage));

  return (
    <section aria-labelledby="articles">
      <h2 id="articles" className="mb-3 font-display text-xl font-semibold">
        {name} news
      </h2>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border bg-muted/40 p-1">
          {[false, true].map((ott) => (
            <button
              key={String(ott)}
              type="button"
              onClick={() => {
                setOttOnly(ott);
                setPage(1);
              }}
              className={`rounded-md px-3 py-1 text-sm font-medium transition-colors ${
                ottOnly === ott
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {ott ? "OTT Releases Only" : "All Articles"}
            </button>
          ))}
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
            ? `No OTT release articles tagged for ${name} yet.`
            : `No articles tagged for ${name} yet.`}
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
    </section>
  );
}
