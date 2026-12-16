import { format, parseISO } from "date-fns";
import {
  absoluteUrl,
  breadcrumbJsonLd,
  clip,
  isoDuration,
  pageHead,
  personPath,
  platformPath,
  SITE_NAME,
  SITE_URL,
  titlePath,
  type Crumb,
} from "./seo";
import type { ActorProfile } from "./movies.types";
import type { PersonPage, PlatformPage, PlatformTitle, TitlePage } from "./seo.types";

const year = (date: string | null | undefined) =>
  date && /^\d{4}/.test(date) ? date.slice(0, 4) : null;
const day = (date: string) => format(parseISO(date), "d MMM yyyy");
const listJoin = (items: string[]) =>
  items.length <= 1
    ? (items[0] ?? "")
    : items.slice(0, -1).join(", ") + " and " + items[items.length - 1];

/** Unique platforms a title streams on, in date order. */
export function streamingPlatforms(page: TitlePage) {
  const seen = new Map<string, TitlePage["streaming"][number]>();
  for (const s of [...page.streaming].sort((a, b) => a.releaseDate.localeCompare(b.releaseDate))) {
    if (!seen.has(s.platformKey)) seen.set(s.platformKey, s);
  }
  return [...seen.values()];
}

export function titleCrumbs(page: TitlePage): Crumb[] {
  const self = { name: page.title, path: titlePath(page.mediaType, page.tmdbId, page.title) };
  return page.mediaType === "tv"
    ? [{ name: SITE_NAME, path: "/" }, { name: "OTT releases", path: "/ott" }, self]
    : [{ name: SITE_NAME, path: "/" }, { name: "Movies", path: "/now-showing" }, self];
}

/** A one-line, factual summary used for the meta description and the page intro. */
export function titleSummary(
  page: TitlePage,
  today = new Date().toISOString().slice(0, 10),
): string {
  const kind = page.mediaType === "tv" ? "series" : "film";
  const lang = page.languages.slice(0, 3);
  const genre = page.genres.slice(0, 2).join(" ").toLowerCase();
  const head = `${page.title}${year(page.releaseDate) ? ` (${year(page.releaseDate)})` : ""} is ${
    /^[aeiou]/i.test(lang[0] ?? genre ?? kind) ? "an" : "a"
  } ${[lang.length ? listJoin(lang) : "", genre, kind].filter(Boolean).join(" ")}`;
  const parts = [head + "."];
  const platforms = streamingPlatforms(page);
  if (platforms.length) {
    const first = platforms[0]!;
    const when =
      first.releaseDate > today
        ? `from ${day(first.releaseDate)}`
        : `since ${day(first.releaseDate)}`;
    parts.push(
      `${first.releaseDate > today ? "It streams" : "It is streaming"} on ${listJoin(platforms.map((p) => p.platformName))} ${when}.`,
    );
  }
  const cities = page.theatrical?.nowShowing ?? [];
  if (cities.length)
    parts.push(
      `Now showing in theatres in ${cities.length} ${cities.length === 1 ? "city" : "cities"}.`,
    );
  else if (page.theatrical?.comingSoon?.releaseDate)
    parts.push(`In theatres from ${day(page.theatrical.comingSoon.releaseDate)}.`);
  const director = page.crew.find((c) => c.job === "Director" || c.job === "Creator");
  const stars = page.cast.slice(0, 3).map((c) => c.name);
  if (stars.length)
    parts.push(
      `Starring ${listJoin(stars)}${director ? `, ${director.job === "Creator" ? "created" : "directed"} by ${director.name}` : ""}.`,
    );
  return parts.join(" ");
}

export function titleJsonLd(page: TitlePage) {
  const url = absoluteUrl(titlePath(page.mediaType, page.tmdbId, page.title));
  const person = (p: { tmdbId: number; name: string }) => ({
    "@type": "Person",
    name: p.name,
    url: absoluteUrl(personPath(p.tmdbId, p.name)),
  });
  const movie = page.mediaType === "movie";
  const directors = page.crew.filter((c) => c.job === "Director");
  const creators = page.crew.filter((c) => c.job === "Creator");
  return {
    "@context": "https://schema.org",
    "@type": movie ? "Movie" : "TVSeries",
    "@id": url + "#title",
    name: page.title,
    alternateName: page.originalTitle,
    url,
    image: page.posterUrl,
    description: clip(page.overview, 500) || undefined,
    ...(movie
      ? { datePublished: page.releaseDate, duration: isoDuration(page.runtimeMin) }
      : {
          startDate: page.releaseDate,
          endDate: page.endDate,
          numberOfSeasons: page.numberOfSeasons,
          numberOfEpisodes: page.numberOfEpisodes,
        }),
    genre: page.genres,
    inLanguage: page.languages,
    contentRating: page.certificate,
    director: directors.map(person),
    creator: creators.map(person),
    actor: page.cast.slice(0, 10).map(person),
    sameAs: page.imdbId ? [`https://www.imdb.com/title/${page.imdbId}/`] : [],
  };
}

export function titleHead(page: TitlePage) {
  const y = year(page.releaseDate);
  const name = page.title + (y ? ` (${y})` : "");
  const what =
    page.mediaType === "tv"
      ? "Cast, Episodes & Where to Watch"
      : "Cast, Release Date & Where to Watch";
  const overview = page.overview ? " " + page.overview : "";
  return pageHead({
    title: `${name}: ${what}`,
    description: titleSummary(page) + overview,
    path: titlePath(page.mediaType, page.tmdbId, page.title),
    image: page.backdropUrl ?? page.posterUrl,
    type: page.mediaType === "tv" ? "video.tv_show" : "video.movie",
    jsonLd: [titleJsonLd(page), breadcrumbJsonLd(titleCrumbs(page))],
  });
}

export function personCrumbs(page: PersonPage): Crumb[] {
  return [
    { name: SITE_NAME, path: "/" },
    { name: page.name, path: personPath(page.tmdbId, page.name) },
  ];
}

export function personSummary(page: PersonPage): string {
  const role =
    page.knownForDepartment === "Directing"
      ? "Director"
      : page.knownForDepartment === "Writing"
        ? "Writer"
        : "Actor";
  const recent = page.filmography.slice(0, 3).map((f) => f.title);
  return [
    `${page.name}: ${role.toLowerCase()}${page.placeOfBirth ? ` from ${page.placeOfBirth}` : ""}.`,
    recent.length ? `Films and series on Reelcast include ${listJoin(recent)}.` : "",
    page.articleCount
      ? `Latest news in ${page.articleCount} article${page.articleCount === 1 ? "" : "s"}.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function personJsonLd(page: PersonPage) {
  const url = absoluteUrl(personPath(page.tmdbId, page.name));
  const job =
    page.knownForDepartment === "Directing"
      ? "Director"
      : page.knownForDepartment === "Writing"
        ? "Writer"
        : page.knownForDepartment === "Acting"
          ? "Actor"
          : null;
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    "@id": url + "#person",
    name: page.name,
    url,
    image: page.profileUrl,
    description: clip(page.biography, 500) || undefined,
    birthDate: page.birthday,
    deathDate: page.deathday,
    birthPlace: page.placeOfBirth ? { "@type": "Place", name: page.placeOfBirth } : undefined,
    jobTitle: job,
    alternateName: page.alsoKnownAs
      .filter((n) => /^[\p{Script=Latin}\s.'-]+$/u.test(n))
      .slice(0, 4),
    sameAs: page.imdbId ? [`https://www.imdb.com/name/${page.imdbId}/`] : [],
  };
}

export function personHead(page: PersonPage) {
  return pageHead({
    title: `${page.name}: Movies, Series & Latest News`,
    description: personSummary(page) + (page.biography ? " " + page.biography : ""),
    path: personPath(page.tmdbId, page.name),
    image: page.profileUrl,
    type: "profile",
    jsonLd: [personJsonLd(page), breadcrumbJsonLd(personCrumbs(page))],
  });
}

export const platformTitleHref = (t: PlatformTitle) =>
  t.tmdbId ? titlePath(t.mediaType, t.tmdbId, t.title) : null;

export function platformCrumbs(page: PlatformPage): Crumb[] {
  return [
    { name: SITE_NAME, path: "/" },
    { name: "OTT releases", path: "/ott" },
    { name: page.platform.name, path: platformPath(page.platform.slug) },
  ];
}

export function platformSummary(page: PlatformPage): string {
  const next = page.upcoming.slice(0, 3).map((t) => t.title);
  const recent = page.recent.slice(0, 3).map((t) => t.title);
  return [
    `New and upcoming movies and series on ${page.platform.name}, with streaming dates.`,
    next.length ? `Coming up: ${listJoin(next)}.` : "",
    recent.length ? `Recently added: ${listJoin(recent)}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function platformJsonLd(page: PlatformPage) {
  const url = absoluteUrl(platformPath(page.platform.slug));
  const items = [...page.upcoming, ...page.recent].filter((t) => t.tmdbId).slice(0, 50);
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": url + "#page",
    name: `${page.platform.name} releases`,
    url,
    description: platformSummary(page),
    isPartOf: { "@type": "WebSite", name: SITE_NAME, url: SITE_URL },
    about: { "@type": "Organization", name: page.platform.name, url: page.platform.website },
    mainEntity: {
      "@type": "ItemList",
      itemListElement: items.map((t, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: absoluteUrl(platformTitleHref(t)!),
        name: t.title,
      })),
    },
  };
}

export function platformHead(page: PlatformPage) {
  const empty = !page.upcoming.length && !page.recent.length;
  return pageHead({
    title: `${page.platform.name}: New OTT Releases & Coming Soon`,
    description: platformSummary(page),
    path: platformPath(page.platform.slug),
    jsonLd: [platformJsonLd(page), breadcrumbJsonLd(platformCrumbs(page))],
    noindex: empty,
  });
}

/** A person page built from the article tagging profile alone, for when the full profile is unavailable. */
export function personFromActor(actor: ActorProfile, articleCount: number): PersonPage {
  return {
    tmdbId: actor.tmdbId,
    name: actor.name,
    biography: actor.biography,
    birthday: null,
    deathday: null,
    placeOfBirth: null,
    knownForDepartment: actor.knownForDepartment,
    profilePath: actor.profilePath,
    profileUrl: actor.profilePath ? `https://image.tmdb.org/t/p/h632${actor.profilePath}` : null,
    alsoKnownAs: [],
    imdbId: null,
    articleCount,
    filmography: [],
    knownFor: actor.knownForTitles.map((title) => ({
      mediaType: "movie" as const,
      title,
      year: null,
    })),
  };
}
