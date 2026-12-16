import { format, parseISO } from "date-fns";
import { Poster } from "@/components/Poster";
import { platformPath } from "@/lib/seo";
import { platformCrumbs, platformSummary, platformTitleHref } from "@/lib/seo-pages";
import type { PlatformPage, PlatformTitle } from "@/lib/seo.types";
import { Breadcrumbs } from "./Breadcrumbs";
import { PathLink } from "./PathLink";

function TitleCard({ t }: { t: PlatformTitle }) {
  const href = platformTitleHref(t);
  const body = (
    <>
      <Poster
        src={t.posterUrl}
        title={t.title}
        className="aspect-[2/3] w-full rounded-lg border transition group-hover:border-primary/50"
      />
      <span className="mt-1.5 block text-sm font-semibold leading-tight group-hover:text-primary">
        {t.title}
      </span>
      <span className="block text-xs text-muted-foreground">
        <time dateTime={t.releaseDate}>{format(parseISO(t.releaseDate), "d MMM")}</time>
        {" · "}
        {[t.mediaType === "tv" ? "Series" : "Movie", t.season, t.languages.slice(0, 2).join(", ")]
          .filter(Boolean)
          .join(" · ")}
      </span>
    </>
  );
  return (
    <li>
      {href ? (
        <PathLink to={href} className="group block">
          {body}
        </PathLink>
      ) : (
        <div className="group block">{body}</div>
      )}
    </li>
  );
}

function TitleGrid({
  id,
  heading,
  titles,
  empty,
}: {
  id: string;
  heading: string;
  titles: PlatformTitle[];
  empty: string;
}) {
  return (
    <section className="mt-8" aria-labelledby={id}>
      <h2 id={id} className="mb-3 font-display text-xl font-semibold">
        {heading}
      </h2>
      {titles.length ? (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {titles.map((t) => (
            <TitleCard key={t.mediaType + t.title + t.releaseDate + (t.season ?? "")} t={t} />
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">{empty}</p>
      )}
    </section>
  );
}

export function PlatformPageView({ page }: { page: PlatformPage }) {
  const { platform } = page;
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <Breadcrumbs crumbs={platformCrumbs(page)} />
      <p className="mb-2 text-sm font-semibold uppercase tracking-[0.25em] text-accent">
        Streaming
      </p>
      <h1 className="font-display text-3xl font-bold sm:text-4xl">New on {platform.name}</h1>
      <p className="mt-2 max-w-3xl text-muted-foreground">{platformSummary(page)}</p>
      <p className="mt-2 text-sm">
        <a
          href={`/ott?platform=${platform.slug}`}
          className="font-medium text-primary hover:underline"
        >
          See {platform.name} on the release calendar →
        </a>
      </p>

      <TitleGrid
        id="upcoming"
        heading={`Coming soon to ${platform.name}`}
        titles={page.upcoming}
        empty="No upcoming dates reported yet."
      />
      <TitleGrid
        id="recent"
        heading={`Recently released on ${platform.name}`}
        titles={page.recent}
        empty="Nothing reported in the last few months."
      />

      {page.otherPlatforms.length > 0 && (
        <PlatformLinks platforms={page.otherPlatforms} heading="Other platforms" />
      )}
    </main>
  );
}

/** Crawlable links to every platform page. */
export function PlatformLinks({
  platforms,
  heading,
}: {
  platforms: { slug: string; name: string }[];
  heading: string;
}) {
  return (
    <nav className="mt-10" aria-label={heading}>
      <h2 className="mb-3 font-display text-lg font-semibold">{heading}</h2>
      <ul className="flex flex-wrap gap-2">
        {platforms.map((p) => (
          <li key={p.slug}>
            <PathLink
              to={platformPath(p.slug)}
              className="inline-block rounded-full border px-3 py-1 text-sm hover:border-primary/50 hover:text-primary"
            >
              {p.name}
            </PathLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
