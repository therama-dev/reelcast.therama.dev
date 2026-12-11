import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { AdminLink } from "./AdminLink";
import {
  actorReasons, actorReviewEndpoint, actorReviewPath, actorScoreLabels, actorStatusLabels, percent, type ActorDetail, type ActorEvidence, type ActorScores,
} from "./actor-review-types";
import { historyTime } from "./operations-types";
import { api } from "./queries";
import { actorDetailRoute, type createAdminRouter } from "./router";

type AdminRouter = ReturnType<typeof createAdminRouter>;
const scoreKeys = Object.keys(actorScoreLabels) as (keyof typeof actorScoreLabels)[];

function ScoreBreakdown({ scores, weights }: { scores: ActorScores; weights?: ActorEvidence["weights"] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
      {scoreKeys.map((key) => {
        const value = scores[key];
        return <div key={key}>
          <dt className="text-muted-foreground">{actorScoreLabels[key]}</dt>
          <dd>{typeof value === "number" ? percent.format(value) : "Unavailable"}
            {weights && typeof value === "number" && <span className="pl-1 text-xs text-muted-foreground">· {percent.format(weights[key])} base weight</span>}
          </dd>
        </div>;
      })}
    </dl>
  );
}

function CandidateLink({ id, name }: { id: number; name: string }) {
  return <a href={"https://www.themoviedb.org/person/" + encodeURIComponent(id)} target="_blank" rel="noreferrer"
    className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline">
    {name} <ExternalLink aria-hidden="true" className="size-3.5" />
  </a>;
}

function RankedEvidence({ review, evidence }: { review: ActorDetail; evidence: ActorEvidence }) {
  return <>
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="font-display text-xl font-semibold">Decision evidence</h2>
      <p className="text-sm">{actorReasons[evidence.reason]}</p>
      <dl className="grid gap-3 text-sm sm:grid-cols-2 [&_dt]:text-muted-foreground">
        <div><dt>Lookup</dt><dd>{evidence.query} · {evidence.origin === "cache" ? "Cached candidates" : "TMDB search"}</dd></div>
        <div><dt>Recorded (IST)</dt><dd>{historyTime(evidence.recordedAt)}</dd></div>
        <div><dt>Expected languages</dt><dd>{evidence.expectedLanguages.join(", ") || "Unavailable"}</dd></div>
        <div><dt>Extracted titles</dt><dd>{evidence.extractedTitles.map(({ title, languages }) =>
          title + (languages.length ? " (" + languages.join(", ") + ")" : "")).join(", ") || "None recorded"}</dd></div>
        <div><dt>Verification / review threshold</dt><dd>{percent.format(evidence.thresholds.autoTag)} / {percent.format(evidence.thresholds.review)}</dd></div>
        <div><dt>Lead over runner-up</dt><dd>{evidence.margin === null ? "No runner-up" :
          percent.format(evidence.margin) + " · " + percent.format(evidence.thresholds.minMargin) + " minimum lead for automatic verification without credit overlap"}</dd></div>
      </dl>
    </section>
    <section className="space-y-3">
      <h2 className="font-display text-xl font-semibold">Ranked candidates</h2>
      {evidence.candidates.length ? <ol className="space-y-2">{evidence.candidates.map((candidate, index) => (
        <li key={candidate.id + ":" + index} className="space-y-3 rounded-xl border bg-card p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-medium">
              <span className="mr-2 text-sm text-muted-foreground">#{index + 1}</span>
              <CandidateLink id={candidate.id} name={candidate.name} />
            </h3>
            <span className="text-sm">{candidate.id === review.candidateId ? "Selected · " : ""}{percent.format(candidate.breakdown.total ?? 0)}</span>
          </div>
          <p className="text-sm text-muted-foreground">TMDB #{candidate.id}{candidate.department && " · " + candidate.department}
            {candidate.languages.length > 0 && " · " + candidate.languages.join(", ")}
          </p>
          <dl className="grid gap-2 text-sm [&_dt]:text-muted-foreground">
            {candidate.aliases.length > 0 && <div><dt>Aliases</dt><dd>{candidate.aliases.join(", ")}</dd></div>}
            {candidate.matchedCredit && <div><dt>Matched credit</dt><dd>{candidate.matchedCredit}</dd></div>}
            {candidate.credits.length > 0 && <div><dt>Recorded credits</dt><dd>{candidate.credits.join(", ")}</dd></div>}
          </dl>
          <ScoreBreakdown scores={candidate.breakdown} weights={evidence.weights} />
        </li>
      ))}</ol> : <p className="text-sm text-muted-foreground">No candidates were recorded for this lookup.</p>}
    </section>
  </>;
}

function HistoricalEvidence({ review }: { review: ActorDetail }) {
  const profile = review.cachedProfile;
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="font-display text-xl font-semibold">Recorded score breakdown</h2>
      <p className="text-sm text-muted-foreground">This older entry contains the top score and any linked profile.</p>
      {review.candidateId && <CandidateLink id={review.candidateId} name={review.candidateName ?? "TMDB person #" + review.candidateId} />}
      <ScoreBreakdown scores={review.scoreBreakdown} />
      {profile && <div className="space-y-1 text-sm">
        <h3 className="font-medium">Current cached profile</h3>
        {profile.department && <p>{profile.department}</p>}
        {profile.aliases.length > 0 && <p>Aliases · {profile.aliases.join(", ")}</p>}
        {profile.credits.length > 0 && <p>Credits · {profile.credits.join(", ")}</p>}
        {profile.languages.length > 0 && <p>Languages · {profile.languages.join(", ")}</p>}
      </div>}
    </section>
  );
}

export function ActorReviewDetail() {
  const { id } = actorDetailRoute.useParams<AdminRouter>();
  const search = actorDetailRoute.useSearch<AdminRouter>();
  const query = useQuery({
    queryKey: ["admin", "actor-review-detail", id],
    queryFn: ({ signal }) => api<{ data: ActorDetail }>(actorReviewEndpoint + "/" + encodeURIComponent(id), { signal }),
  });
  const review = query.data?.data;
  return (
    <main className="mx-auto max-w-5xl space-y-5 px-4 py-7 sm:px-6">
      <AdminLink to={actorReviewPath} search={search} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft aria-hidden="true" className="size-4" /> Actor Review
      </AdminLink>
      <h1 className="font-display text-3xl font-semibold">{review?.mentionName ?? "Actor review entry"}</h1>
      {query.isPending && <p role="status">Loading actor evidence…</p>}
      {query.isError && <p role="alert">{query.error.message}</p>}
      {review && <>
        <dl className="grid gap-3 rounded-xl border bg-card p-4 text-sm sm:grid-cols-3 [&_dt]:text-muted-foreground">
          <div><dt>Status</dt><dd>{actorStatusLabels[review.status]}</dd></div>
          <div><dt>Top score</dt><dd>{percent.format(review.confidence)}</dd></div>
          <div><dt>Normalized mention</dt><dd>{review.normalizedName}</dd></div>
          <div className="sm:col-span-2"><dt>Article</dt><dd>{review.articleUrl ?
            <a href={review.articleUrl} className="font-medium text-primary hover:underline" target="_blank" rel="noreferrer">{review.announcementTitle}</a>
            : review.announcementTitle}</dd><dd className="text-muted-foreground">{review.sourceSlug}</dd></div>
          <div><dt>Extractor</dt><dd>{review.extractor}</dd></div>
        </dl>
        <p className="text-sm text-muted-foreground">Scores summarize the strength of the matcher’s evidence.</p>
        {review.evidence ? <RankedEvidence review={review} evidence={review.evidence} /> : <HistoricalEvidence review={review} />}
      </>}
    </main>
  );
}
