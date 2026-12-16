import { createFileRoute, Link } from "@tanstack/react-router";
import { parseISO } from "date-fns";
import { LanguageFilter } from "@/components/LanguageFilter";
import { ReleaseCalendar, type CalEvent } from "@/components/ReleaseCalendar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { parseDate, parseView, toKey, type CalView } from "@/lib/calendar-search";
import { collectLanguages, normalizeLanguage, normalizeLanguages } from "@/lib/languages";
import { getOttReleases } from "@/lib/movies.functions";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { PlatformLinks } from "@/components/seo/PlatformPageView";
import { platformLinksQuery } from "@/lib/queries";
import { SITE_URL, titlePath } from "@/lib/seo";

export const Route = createFileRoute("/ott")({
  validateSearch: (
    s: Record<string, unknown>,
  ): {
    view?: CalView;
    date?: string;
    platform?: string | undefined;
    lang?: string | undefined;
    type?: "all" | "movies" | "series";
  } => ({
    ...(s["view"] ? { view: parseView(s["view"]) } : {}),
    ...(parseDate(s["date"]) ? { date: parseDate(s["date"]) } : {}),
    ...(typeof s["platform"] === "string" && s["platform"] ? { platform: s["platform"] } : {}),
    ...(typeof s["lang"] === "string" && s["lang"] ? { lang: s["lang"] } : {}),
    ...(s["type"] === "movies" || s["type"] === "series" ? { type: s["type"] } : {}),
  }),
  loader: async ({ context }) => {
    const [releases] = await Promise.all([
      getOttReleases(),
      context.queryClient.ensureQueryData(platformLinksQuery()),
    ]);
    return releases;
  },
  head: () => ({
    meta: [
      { title: "OTT Release Calendar — Reelcast" },
      {
        name: "description",
        content: "Upcoming and new Indian OTT streaming releases across Netflix, Prime Video, JioHotstar, ZEE5, SonyLIV & more.",
      },
      { property: "og:title", content: "OTT Release Calendar — Reelcast" },
      {
        property: "og:description",
        content: "Upcoming and new Indian OTT streaming releases across Netflix, Prime Video, JioHotstar, ZEE5, SonyLIV & more.",
      },
      { property: "og:image", content: "https://reelcast.therama.dev/fb_poster_v1.png" },
      { name: "twitter:image", content: "https://reelcast.therama.dev/fb_poster_v1.png" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    // Every view, date and filter of the calendar is the same page to search engines.
    links: [{ rel: "canonical", href: SITE_URL + "/ott" }],
  }),
  component: OttPage,
});

function OttPage() {
  const search = Route.useSearch();
  const result = Route.useLoaderData();
  const { data: platformLinks = [] } = useQuery(platformLinksQuery());
  const view = search.view ?? "month";
  const date = search.date ?? "";
  const platform = search.platform ?? "";
  const lang = normalizeLanguage(search.lang) ?? "";
  const type = search.type ?? "all";
  const navigate = Route.useNavigate();

  const typedReleases = result.data.filter((release) => {
    if (type === "movies") return release.mediaType === "movie";
    if (type === "series") return release.mediaType === "tv";
    return true;
  });

  const platforms = [
    ...new Map([
      ["apple-tv-plus", "Apple TV+"],
      ...typedReleases.map((release) => [release.platformKey, release.platformName] as const),
    ]).entries(),
  ].sort(([keyA], [keyB]) => keyA.localeCompare(keyB));

  const platformFiltered = typedReleases.filter(
    (release) => !platform || release.platformKey === platform,
  );
  const languages = collectLanguages(platformFiltered.map((release) => release.languages));

  const events: CalEvent[] = platformFiltered
    .filter((release) => !lang || normalizeLanguages(release.languages).includes(lang))
    .map((release) => {
      const source = release.sources[0];
      const normalizedLangs = normalizeLanguages(release.languages);
      const details = [
        release.platformName,
        release.mediaType === "movie" ? "Movie" : "Series",
        release.season,
        normalizedLangs.length ? normalizedLangs.join(", ") : null,
      ].filter(Boolean);
      const tags = [
        release.mediaType === "movie" ? "Movie" : "Series",
        release.season,
        release.needsReview ? "Date needs review" : null,
      ].filter((tag): tag is string => Boolean(tag));

      return {
        id: release.id,
        title: release.title,
        date: release.releaseDate,
        image: release.posterUrl ?? release.backdropUrl,
        meta: details.join(" · "),
        tags,
        label: release.needsReview
          ? release.platformName + " · Review date"
          : release.platformName + " · Reported date",
        tone: release.needsReview ? "muted" : "accent",
        link: source?.url ?? null,
        linkLabel: source ? "Source: " + source.source : "Source article unavailable",
        sourceName: source?.source ?? null,
        evidence: source?.evidence ?? null,
        ratings: release.ratings,
        pagePath:
          release.tmdbId && release.tmdbMatchStatus === "matched"
            ? titlePath(release.mediaType, release.tmdbId, release.tmdbTitle ?? release.title)
            : null,
      };
    });

  return (
    <main className="mx-auto max-w-7xl px-4 py-10">
      <p className="mb-2 text-sm font-semibold uppercase tracking-[0.25em] text-accent">
        Streaming
      </p>
      <h1 className="font-display text-4xl font-bold sm:text-5xl">OTT release calendar</h1>
      <p className="mt-2 text-muted-foreground">
        Reported streaming dates across Hindi and regional languages, with article evidence and ratings.{" "}
        <Link to="/now-showing" className="font-medium text-primary hover:underline">
          Browse city-wise theatre listings →
        </Link>
      </p>

      {result.error && (
        <p
          role="alert"
          className="mt-6 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm"
        >
          {result.error}
        </p>
      )}

      <div className="mt-6 mb-6 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="OTT release type">
          {(
            [
              ["all", "All"],
              ["movies", "Movies"],
              ["series", "Web Series"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={type === key}
              onClick={() =>
                navigate({
                  search: (s) => ({
                    ...s,
                    type: key === "all" ? undefined : key,
                    platform: undefined,
                  }),
                })
              }
              className={cn(
                "rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors",
                type === key
                  ? "border-accent bg-accent text-accent-foreground"
                  : "bg-card/60 text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <Select
          value={platform || "__all__"}
          onValueChange={(next) =>
            navigate({ search: (s) => ({ ...s, platform: next === "__all__" ? undefined : next }) })
          }
        >
          <SelectTrigger aria-label="Filter by platform" className="w-56 bg-card/60">
            <SelectValue placeholder="All platforms" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All platforms</SelectItem>
            {platforms.map(([key, name]) => (
              <SelectItem key={key} value={key}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <LanguageFilter
          languages={languages}
          value={lang}
          onChange={(nextLang) => navigate({ search: (s) => ({ ...s, lang: nextLang }) })}
        />
      </div>

      {!result.error && events.length === 0 && (
        <p className="mb-6 rounded-lg border bg-card/60 p-5 text-sm text-muted-foreground">
          No reported OTT releases match this filter yet.
        </p>
      )}

      <ReleaseCalendar
        events={events}
        view={view}
        date={date ? parseISO(date) : new Date()}
        onChange={(next) =>
          navigate({
            search: (previous) => ({
              ...previous,
              ...(next.view ? { view: next.view } : {}),
              ...(next.date ? { date: toKey(next.date) } : {}),
            }),
          })
        }
      />
      {platformLinks.length > 0 && (
        <PlatformLinks platforms={platformLinks} heading="New releases by platform" />
      )}
    </main>
  );
}
