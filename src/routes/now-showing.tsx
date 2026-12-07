import { createFileRoute, type ErrorComponentProps } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { format, isAfter, parseISO, startOfToday } from "date-fns";
import { Clock, Play } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Poster } from "@/components/Poster";
import { FilmRatings } from "@/components/FilmRatings";
import { CityPicker } from "@/components/CityPicker";
import { citiesQuery, nowShowingQuery } from "@/lib/queries";
import type { Film } from "@/lib/movies.types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/now-showing")({
  validateSearch: (s: Record<string, unknown>): { city?: string; lang?: string | undefined } => ({
    ...(typeof s["city"] === "string" && s["city"] ? { city: s["city"] } : {}),
    ...(typeof s["lang"] === "string" && s["lang"] ? { lang: s["lang"] } : {}),
  }),
  loaderDeps: ({ search }) => ({ city: search.city ?? "bengaluru" }),
  loader: async ({ context, deps }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(citiesQuery()),
      context.queryClient.ensureQueryData(nowShowingQuery(deps.city)),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Now Showing in Theatres — Reelcast" },
      {
        name: "description",
        content:
          "City-wise Indian theatrical movie listings with ratings, trailers, and release dates.",
      },
      { property: "og:title", content: "Now Showing in Theatres — Reelcast" },
      {
        property: "og:description",
        content: "City-wise Indian theatrical movie listings with ratings, trailers, and release dates.",
      },
      { property: "og:image", content: "https://reelcast.therama.dev/fb_poster_v1.png" },
      { name: "twitter:image", content: "https://reelcast.therama.dev/fb_poster_v1.png" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
  errorComponent: ({ error }: ErrorComponentProps) => (
    <p className="p-12 text-center text-muted-foreground">
      {error instanceof Error ? error.message : "Something went wrong."}
    </p>
  ),
  notFoundComponent: () => <p className="p-12 text-center">Not found</p>,
});

function Index() {
  const search = Route.useSearch();
  const city = search.city ?? "bengaluru";
  const lang = search.lang ?? "";
  const navigate = Route.useNavigate();
  const { data: cities } = useSuspenseQuery(citiesQuery());
  const { data: films } = useSuspenseQuery(nowShowingQuery(city));
  const cityName = cities.data.find((c) => c.slug === city)?.name ?? city;
  const languages = [...new Set(films.data.flatMap((f) => f.languages))].sort();
  const shown = lang ? films.data.filter((f) => f.languages.includes(lang)) : films.data;
  const featured = films.data.find((f) => f.posterHorizontal);

  return (
    <main>
      <section className="relative overflow-hidden border-b">
        {featured?.posterHorizontal && (
          <img
            src={featured.posterHorizontal}
            alt=""
            fetchPriority="high"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
            className="absolute inset-0 h-full w-full object-cover opacity-25 blur-sm"
          />
        )}
        <div className="absolute inset-0 bg-gradient-hero" />
        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:py-20">
          <p className="mb-3 text-sm font-semibold uppercase tracking-[0.25em] text-primary">
            In theatres today
          </p>
          <h1 className="font-display text-4xl font-bold leading-tight sm:text-6xl">
            Now showing in <span className="text-gradient">{cityName}</span>
          </h1>
          <p className="mt-3 max-w-xl text-muted-foreground">
            {films.data.length} films on screen, refreshed daily from cinema listings.
          </p>
          <div className="mt-8">
            <CityPicker
              cities={cities.data}
              value={city}
              onChange={(slug) => navigate({ search: { city: slug } })}
            />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8">
        {films.error && (
          <p className="mb-6 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm">
            {films.error}
          </p>
        )}
        {languages.length > 1 && (
          <div className="mb-6 flex flex-wrap gap-2">
            {["", ...languages].map((l) => (
              <button
                key={l || "all"}
                onClick={() =>
                  navigate({
                    search: (p) => ({ ...p, ...(l ? { lang: l } : { lang: undefined }) }),
                  })
                }
                className={cn(
                  "rounded-md px-3 py-1 text-sm transition-colors",
                  lang === l
                    ? "bg-secondary font-semibold text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {l || "All languages"}
              </button>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
          {shown.map((f) => (
            <FilmCard key={f.filmId} film={f} />
          ))}
        </div>
        {shown.length === 0 && !films.error && (
          <p className="py-16 text-center text-muted-foreground">No films match.</p>
        )}
      </section>
    </main>
  );
}

function FilmCard({ film }: { film: Film }) {
  const advance = film.releaseDate && isAfter(parseISO(film.releaseDate), startOfToday());
  return (
    <article className="group">
      <div className="relative overflow-hidden rounded-xl border bg-muted shadow-elegant">
        <Poster
          src={film.posterVertical}
          title={film.title}
          className="aspect-[2/3] w-full transition duration-500 group-hover:scale-105"
        />
        {advance && film.releaseDate && (
          <Badge className="absolute left-2 top-2">
            Opens {format(parseISO(film.releaseDate), "d MMM")}
          </Badge>
        )}
        {film.certificate && (
          <span className="absolute right-2 top-2 rounded bg-background/80 px-1.5 py-0.5 text-xs font-semibold backdrop-blur">
            {film.certificate}
          </span>
        )}
        {film.trailerUrl && (
          <a
            href={film.trailerUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="absolute inset-x-2 bottom-2 flex items-center justify-center gap-1.5 rounded-lg bg-primary py-2 text-sm font-semibold text-primary-foreground opacity-0 transition group-hover:opacity-100 focus:opacity-100"
          >
            <Play className="size-4" /> Trailer
          </a>
        )}
      </div>
      <h3 className="mt-3 line-clamp-2 font-semibold capitalize leading-snug">
        {film.title.toLowerCase()}
      </h3>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
        <span>{film.languages.join(", ")}</span>
        {film.durationMin && (
          <span className="inline-flex items-center gap-0.5">
            <Clock className="size-3" />
            {Math.floor(film.durationMin / 60)}h {film.durationMin % 60}m
          </span>
        )}
      </p>
      {film.genres.length > 0 && (
        <p className="mt-0.5 text-xs text-muted-foreground/80">{film.genres.join(" · ")}</p>
      )}
      <FilmRatings ratings={film.ratings} className="mt-2" />
    </article>
  );
}
