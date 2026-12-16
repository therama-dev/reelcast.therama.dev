import { format, parseISO } from "date-fns";
import { CalendarDays, Clock, MapPin, Play, Tv } from "lucide-react";
import { ActorAvatar } from "@/components/ActorChip";
import { FilmRatings } from "@/components/FilmRatings";
import { Poster } from "@/components/Poster";
import { VideoPlayerDialog } from "@/components/VideoPlayerDialog";
import { Badge } from "@/components/ui/badge";
import { personPath, platformPath } from "@/lib/seo";
import { streamingPlatforms, titleCrumbs, titleSummary } from "@/lib/seo-pages";
import type { TitlePage } from "@/lib/seo.types";
import { Breadcrumbs } from "./Breadcrumbs";
import { PathLink } from "./PathLink";

const longDate = (d: string) => format(parseISO(d), "d MMMM yyyy");
const runtime = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);

export function TitlePageView({ page }: { page: TitlePage }) {
  const series = page.mediaType === "tv";
  const platforms = streamingPlatforms(page);
  const nowShowing = page.theatrical?.nowShowing ?? [];
  const comingSoon = page.theatrical?.comingSoon ?? null;
  const crewByJob = new Map<string, TitlePage["crew"]>();
  for (const c of page.crew) crewByJob.set(c.job, [...(crewByJob.get(c.job) ?? []), c]);
  const year = page.releaseDate?.slice(0, 4);

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:py-10">
      <Breadcrumbs crumbs={titleCrumbs(page)} />

      <article>
        <header className="relative overflow-hidden rounded-xl border bg-card">
          {page.backdropUrl && (
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-cover bg-center opacity-20"
              style={{ backgroundImage: `url(${page.backdropUrl})` }}
            />
          )}
          <div className="relative flex flex-col gap-6 p-5 sm:flex-row sm:p-8">
            <Poster
              src={page.posterUrl}
              title={page.title}
              priority
              className="aspect-[2/3] w-40 shrink-0 self-start rounded-lg shadow-elegant sm:w-52"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent">
                {series ? "Series" : "Movie"}
              </p>
              <h1 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">
                {page.title}
                {year && <span className="font-normal text-muted-foreground"> ({year})</span>}
              </h1>
              {page.originalTitle && (
                <p className="mt-1 text-sm text-muted-foreground">{page.originalTitle}</p>
              )}
              {page.tagline && <p className="mt-2 italic text-muted-foreground">{page.tagline}</p>}

              <ul className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                {page.releaseDate && (
                  <li className="inline-flex items-center gap-1">
                    <CalendarDays className="size-4" aria-hidden="true" />
                    {series ? "First aired " : "Released "}
                    <time dateTime={page.releaseDate}>{longDate(page.releaseDate)}</time>
                  </li>
                )}
                {page.runtimeMin && (
                  <li className="inline-flex items-center gap-1">
                    <Clock className="size-4" aria-hidden="true" />
                    {runtime(page.runtimeMin)}
                    {series ? " per episode" : ""}
                  </li>
                )}
                {page.numberOfSeasons && (
                  <li>
                    {page.numberOfSeasons} season{page.numberOfSeasons === 1 ? "" : "s"}
                    {page.numberOfEpisodes ? `, ${page.numberOfEpisodes} episodes` : ""}
                  </li>
                )}
                {page.certificate && (
                  <li>
                    <span className="rounded border px-1.5 py-0.5 text-xs font-semibold text-foreground">
                      {page.certificate}
                    </span>
                  </li>
                )}
              </ul>

              {(page.genres.length > 0 || page.languages.length > 0) && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {page.genres.map((g) => (
                    <Badge key={g} variant="secondary">
                      {g}
                    </Badge>
                  ))}
                  {page.languages.map((l) => (
                    <Badge key={l} variant="outline" className="font-normal">
                      {l}
                    </Badge>
                  ))}
                </div>
              )}

              <FilmRatings ratings={page.ratings} className="mt-4" />

              {page.trailerUrl && (
                <VideoPlayerDialog
                  title={page.title}
                  source={page.trailerUrl}
                  trigger={
                    <button
                      type="button"
                      className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
                    >
                      <Play className="size-4" aria-hidden="true" /> Watch trailer
                    </button>
                  }
                />
              )}
            </div>
          </div>
        </header>

        <p className="mt-6 text-base leading-relaxed text-foreground/90">{titleSummary(page)}</p>
        {page.overview && (
          <section className="mt-6" aria-labelledby="story">
            <h2 id="story" className="font-display text-xl font-semibold">
              Story
            </h2>
            <p className="mt-2 leading-relaxed text-muted-foreground">{page.overview}</p>
          </section>
        )}

        <section className="mt-8" aria-labelledby="where-to-watch">
          <h2 id="where-to-watch" className="font-display text-xl font-semibold">
            Where to watch {page.title}
          </h2>
          {platforms.length === 0 && nowShowing.length === 0 && !comingSoon && (
            <p className="mt-2 text-muted-foreground">
              No confirmed theatre or streaming date yet.
            </p>
          )}
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {platforms.map((s) => (
              <li
                key={s.platformKey}
                className="flex items-start gap-3 rounded-lg border bg-card p-4"
              >
                <Tv className="mt-0.5 size-5 text-accent" aria-hidden="true" />
                <div>
                  <p className="font-semibold">
                    {s.platformSlug ? (
                      <PathLink
                        to={platformPath(s.platformSlug)}
                        className="hover:text-primary hover:underline"
                      >
                        {s.platformName}
                      </PathLink>
                    ) : (
                      s.platformName
                    )}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Streaming from <time dateTime={s.releaseDate}>{longDate(s.releaseDate)}</time>
                    {s.season ? ` · ${s.season}` : ""}
                    {s.languages.length ? ` · ${s.languages.join(", ")}` : ""}
                  </p>
                </div>
              </li>
            ))}
            {nowShowing.length > 0 && (
              <li className="flex items-start gap-3 rounded-lg border bg-card p-4">
                <MapPin className="mt-0.5 size-5 text-primary" aria-hidden="true" />
                <div>
                  <p className="font-semibold">In theatres now</p>
                  <p className="text-sm text-muted-foreground">
                    {nowShowing.map((c, i) => (
                      <span key={c.slug}>
                        {i > 0 && ", "}
                        <a
                          href={`/now-showing?city=${c.slug}`}
                          className="hover:text-foreground hover:underline"
                        >
                          {c.name}
                        </a>
                      </span>
                    ))}
                  </p>
                </div>
              </li>
            )}
            {comingSoon && (
              <li className="flex items-start gap-3 rounded-lg border bg-card p-4">
                <CalendarDays className="mt-0.5 size-5 text-primary" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Coming to theatres</p>
                  <p className="text-sm text-muted-foreground">
                    {comingSoon.releaseDate ? (
                      <time dateTime={comingSoon.releaseDate}>
                        {longDate(comingSoon.releaseDate)}
                      </time>
                    ) : (
                      "Date to be announced"
                    )}
                    {comingSoon.cities.length > 0 &&
                      ` · ${comingSoon.cities.map((c) => c.name).join(", ")}`}
                  </p>
                </div>
              </li>
            )}
          </ul>
        </section>

        {page.cast.length > 0 && (
          <section className="mt-8" aria-labelledby="cast">
            <h2 id="cast" className="font-display text-xl font-semibold">
              Cast
            </h2>
            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {page.cast.map((c) => (
                <li key={c.tmdbId}>
                  <PathLink
                    to={personPath(c.tmdbId, c.name)}
                    className="flex items-center gap-3 rounded-lg border bg-card p-2 transition-colors hover:border-primary/50"
                  >
                    <ActorAvatar
                      name={c.name}
                      profilePath={c.profilePath}
                      tmdbSize="w185"
                      sizeClass="size-12"
                      textClass="text-sm"
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{c.name}</span>
                      {c.character && (
                        <span className="block truncate text-xs text-muted-foreground">
                          {c.character}
                        </span>
                      )}
                    </span>
                  </PathLink>
                </li>
              ))}
            </ul>
          </section>
        )}

        {crewByJob.size > 0 && (
          <section className="mt-8" aria-labelledby="crew">
            <h2 id="crew" className="font-display text-xl font-semibold">
              Crew
            </h2>
            <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {[...crewByJob.entries()].map(([job, people]) => (
                <div key={job} className="flex gap-2 text-sm">
                  <dt className="w-40 shrink-0 text-muted-foreground">
                    {job.replace("Original Music Composer", "Music")}
                  </dt>
                  <dd>
                    {people.map((p, i) => (
                      <span key={p.tmdbId}>
                        {i > 0 && ", "}
                        <PathLink
                          to={personPath(p.tmdbId, p.name)}
                          className="font-medium hover:text-primary hover:underline"
                        >
                          {p.name}
                        </PathLink>
                      </span>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {page.articles.length > 0 && (
          <section className="mt-8" aria-labelledby="news">
            <h2 id="news" className="font-display text-xl font-semibold">
              {page.title} news
            </h2>
            <ul className="mt-3 divide-y rounded-lg border bg-card">
              {page.articles.map((a) => (
                <li key={a.id} className="p-4">
                  <PathLink
                    to={`/article/${a.id}`}
                    className="font-medium hover:text-primary hover:underline"
                  >
                    {a.title}
                  </PathLink>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {a.sourceName}
                    {a.publishedAt && (
                      <>
                        {" · "}
                        <time dateTime={a.publishedAt}>
                          {format(parseISO(a.publishedAt), "d MMM yyyy")}
                        </time>
                      </>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </article>
    </main>
  );
}
