import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { parseISO } from "date-fns";
import { CityPicker } from "@/components/CityPicker";
import { LanguageFilter } from "@/components/LanguageFilter";
import { ReleaseCalendar, type CalEvent } from "@/components/ReleaseCalendar";
import { citiesQuery, comingSoonQuery, nowShowingQuery } from "@/lib/queries";
import { parseDate, parseView, toKey, type CalView } from "@/lib/calendar-search";
import { collectLanguages, normalizeLanguage, normalizeLanguages } from "@/lib/languages";
import type { Film } from "@/lib/movies.types";

export const Route = createFileRoute("/calendar")({
  validateSearch: (s: Record<string, unknown>): { city?: string; lang?: string | undefined; view?: CalView; date?: string } => ({
    ...(typeof s["city"] === "string" && s["city"] ? { city: s["city"] } : {}),
    ...(typeof s["lang"] === "string" && s["lang"] ? { lang: s["lang"] } : {}),
    ...(s["view"] ? { view: parseView(s["view"]) } : {}),
    ...(parseDate(s["date"]) ? { date: parseDate(s["date"]) } : {}),
  }),
  loaderDeps: ({ search }) => ({ city: search.city ?? "bengaluru" }),
  loader: async ({ context, deps }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(citiesQuery()),
      context.queryClient.ensureQueryData(nowShowingQuery(deps.city)),
      context.queryClient.ensureQueryData(comingSoonQuery(deps.city)),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Theatre release calendar — Reelcast" },
      { name: "description", content: "See which movies release in theatres on which date, by city, in day, week or month view." },
      { property: "og:title", content: "Theatre release calendar — Reelcast" },
      { property: "og:description", content: "Movie release dates by city in a calendar view." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CalendarPage,
  errorComponent: ({ error }: ErrorComponentProps) => <p className="p-12 text-center text-muted-foreground">{error instanceof Error ? error.message : "Something went wrong."}</p>,
  notFoundComponent: () => <p className="p-12 text-center">Not found</p>,
});

function toEvent(f: Film, nowShowing: boolean): CalEvent | null {
  if (!f.releaseDate) return null;
  const upcoming = f.status === "upcoming" || (!f.status && f.releaseDate > toKey(new Date()));
  return {
    id: f.filmId,
    title: f.title,
    date: f.releaseDate,
    image: f.posterVertical,
    meta: [
      normalizeLanguages(f.languages).join(", "),
      f.certificate,
      f.durationMin ? `${f.durationMin} min` : null,
      f.ratings?.imdb != null ? `IMDb ${f.ratings.imdb.toFixed(1)}` : null,
      f.ratings?.tomatometer != null ? `Tomatometer ${f.ratings.tomatometer}%` : null,
      f.ratings?.popcornmeter != null ? `Popcornmeter ${f.ratings.popcornmeter}%` : null,
    ]
      .filter(Boolean)
      .join(" · "),
    tags: f.genres,
    label: nowShowing && !upcoming ? "In theatres" : f.status === "dropped" ? "Dropped" : upcoming ? "Releasing" : "Released",
    tone: f.status === "dropped" ? "muted" : upcoming ? "primary" : "accent",
    link: f.trailerUrl,
    linkLabel: "Watch trailer",
  };
}

function CalendarPage() {
  const search = Route.useSearch();
  const city = search.city ?? "bengaluru";
  const lang = normalizeLanguage(search.lang) ?? "";
  const view = search.view ?? "month";
  const date = search.date ?? "";
  const navigate = Route.useNavigate();
  const { data: cities } = useSuspenseQuery(citiesQuery());
  const { data: now } = useSuspenseQuery(nowShowingQuery(city));
  const { data: soon } = useSuspenseQuery(comingSoonQuery(city));

  const filmMap = new Map<string, { film: Film; nowShowing: boolean }>();
  for (const f of soon.data) filmMap.set(f.filmId, { film: f, nowShowing: false });
  for (const f of now.data) filmMap.set(f.filmId, { film: f, nowShowing: true });

  const allFilms = [...filmMap.values()];
  const languages = collectLanguages(allFilms.map(({ film }) => film.languages));
  const events = allFilms
    .filter(({ film }) => !lang || normalizeLanguages(film.languages).includes(lang))
    .map(({ film, nowShowing }) => toEvent(film, nowShowing))
    .filter((e): e is CalEvent => e !== null);
  const error = now.error ?? soon.error;

  return (
    <main className="mx-auto max-w-7xl px-4 py-10">
      <p className="mb-2 text-sm font-semibold uppercase tracking-[0.25em] text-primary">Theatrical releases</p>
      <h1 className="font-display text-4xl font-bold sm:text-5xl">Release calendar</h1>
      <p className="mt-2 text-muted-foreground">
        Upcoming and recent theatre releases across Hindi and regional languages.{" "}
        <Link to="/ott" className="font-medium text-accent hover:underline">
          Compare with OTT dates →
        </Link>
      </p>
      <div className="mt-6 mb-4 flex flex-wrap items-center justify-between gap-4">
        <CityPicker cities={cities.data} value={city} onChange={(slug) => navigate({ search: (p) => ({ ...p, city: slug }) })} />
        <div className="flex gap-3 text-xs text-muted-foreground">
          <Legend cls="bg-primary" label="Releasing" />
          <Legend cls="bg-accent" label="Released / in theatres" />
          <Legend cls="bg-muted-foreground" label="Dropped" />
        </div>
      </div>
      <LanguageFilter
        languages={languages}
        value={lang}
        onChange={(nextLang) => navigate({ search: (p) => ({ ...p, lang: nextLang }) })}
      />
      {error && <p className="mb-6 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm">{error}</p>}
      <ReleaseCalendar
        events={events}
        view={view}
        date={date ? parseISO(date) : new Date()}
        onChange={(n) =>
          navigate({ search: (p) => ({ ...p, ...(n.view ? { view: n.view } : {}), ...(n.date ? { date: toKey(n.date) } : {}) }) })
        }
      />
    </main>
  );
}

function Legend({ cls, label }: { cls: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`size-2.5 rounded-full ${cls}`} />
      {label}
    </span>
  );
}
