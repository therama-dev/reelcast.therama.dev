import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { AdminLink } from "./AdminLink";
import {
  catalogContext, coverageEndpoint, coverageRoutePath, metadataLabels, ratingLabels, ratingStatusLabels,
  theaterStateLabels, type CoverageDetail,
} from "./catalog-coverage-types";
import { historyTime } from "./operations-types";
import { api } from "./queries";
import { catalogTitleRoute, type createAdminRouter } from "./router";

type AdminRouter = ReturnType<typeof createAdminRouter>;
const ratingKeys = Object.keys(ratingLabels) as (keyof typeof ratingLabels)[];
const matchLabels: Record<string, string> = { matched: "Confirmed", manual: "Manual match", low_confidence: "Low confidence", not_found: "No confirmed match" };

function Ratings({ title }: { title: CoverageDetail }) {
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="font-display text-xl font-semibold">Ratings</h2>
      <p className="text-sm">{ratingStatusLabels[title.ratingStatus]}{title.ratingsFetchedAt && " · Stored check " + historyTime(title.ratingsFetchedAt) + " IST"}</p>
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4 [&_dt]:text-muted-foreground">
        {ratingKeys.map((key) => <div key={key}><dt>{ratingLabels[key]}</dt>
          <dd>{title[key] === null ? (title.ratingStatus === "awaiting_match" ? "Awaiting match" : "Missing") :
            title[key] + (key === "imdb" ? " / 10" : key === "metacritic" ? " / 100" : "%")}</dd>
        </div>)}
      </dl>
      {title.imdbId && /^tt\d+$/.test(title.imdbId) && <a href={"https://www.imdb.com/title/" + title.imdbId + "/"}
        target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
        View IMDb record <ExternalLink aria-hidden="true" className="size-3.5" />
      </a>}
    </section>
  );
}

function Metadata({ title }: { title: CoverageDetail }) {
  const facts = [
    [metadataLabels.releaseDate, title.releaseDate], [metadataLabels.languages, title.languages.join(", ")],
    [metadataLabels.poster, title.hasPoster ? "Available" : null],
    ...(title.catalog === "theatrical" ? [
      [metadataLabels.genres, title.genres?.join(", ")], [metadataLabels.runtime, title.runtimeMin === null ? null : title.runtimeMin + " minutes"],
      [metadataLabels.certificate, title.certificate],
    ] : []),
  ];
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="font-display text-xl font-semibold">Metadata</h2>
      <dl className="grid gap-3 text-sm sm:grid-cols-3 [&_dt]:text-muted-foreground">
        <div><dt>TMDB match</dt><dd>{matchLabels[title.matchStatus] ?? title.matchStatus}{title.tmdbTitle && " · " + title.tmdbTitle}</dd>
          {title.tmdbConfidence !== null && <dd className="text-muted-foreground">{Math.round(title.tmdbConfidence * 100)}% confidence</dd>}
        </div>
        {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "Missing"}</dd></div>)}
      </dl>
      {title.dateNeedsReview && <p className="text-sm">The release date is flagged for review.</p>}
      <div className="flex flex-wrap gap-4 text-sm">
        {title.tmdbId && <a href={"https://www.themoviedb.org/" + title.mediaType + "/" + title.tmdbId}
          target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-primary hover:underline">
          View TMDB record <ExternalLink aria-hidden="true" className="size-3.5" />
        </a>}
        {title.matchReviewId && <AdminLink to="/v2/operations/tmdb-matching/$id" params={{ id: title.matchReviewId }} search={{}}
          className="text-primary hover:underline">Open matching suggestion</AdminLink>}
      </div>
    </section>
  );
}

export function CatalogCoverageDetail() {
  const { kind, id } = catalogTitleRoute.useParams<AdminRouter>();
  const search = catalogTitleRoute.useSearch<AdminRouter>();
  const query = useQuery({
    queryKey: ["admin", "catalog-title-coverage", kind, id],
    queryFn: ({ signal }) => api<{ data: CoverageDetail }>(coverageEndpoint + "/detail?" + new URLSearchParams({ catalog: kind, id }), { signal }),
  });
  const title = query.data?.data;
  return (
    <main className="mx-auto max-w-5xl space-y-5 px-4 py-7 sm:px-6">
      <AdminLink to={coverageRoutePath} search={{ ...search, ...(kind === "theatrical" && { catalog: "theatrical" as const }) }} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft aria-hidden="true" className="size-4" /> Ratings &amp; Catalog Coverage
      </AdminLink>
      <header className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">{title?.title ?? "Title coverage"}</h1>
        {title && <p className="text-sm text-muted-foreground">{catalogContext(title)} · Last seen {historyTime(title.lastSeenAt)} IST</p>}
      </header>
      {query.isPending && <p role="status">Loading title coverage…</p>}
      {query.isError && <p role="alert">{query.error.message}</p>}
      {title && <>
        <Ratings title={title} />
        <Metadata title={title} />
        <section className="space-y-2 rounded-xl border bg-card p-4">
          <h2 className="font-display text-xl font-semibold">{kind === "ott" ? "Release observations" : "City listings"}</h2>
          {kind === "ott" ? (title.observations.length ? <ul className="divide-y">
            {title.observations.map((item, index) => <li key={index} className="space-y-1 py-2 text-sm">
              <p>{item.articleTitle}</p><p className="text-muted-foreground">{item.source} · Observed date {item.observedDate}</p>
            </li>)}
          </ul> : <p className="text-sm text-muted-foreground">No observations recorded.</p>) :
            (title.cities.length ? <ul className="divide-y">
              {title.cities.map((row) => <li key={row.city + ":" + row.phase} className="flex flex-wrap gap-x-2 py-2 text-sm">
                <span className="font-medium">{row.city}</span>
                <span className="text-muted-foreground">{theaterStateLabels[row.phase]}{row.releaseDate && " · " + row.releaseDate}</span>
              </li>)}
            </ul> : <p className="text-sm text-muted-foreground">No city listings recorded.</p>)}
        </section>
      </>}
    </main>
  );
}
