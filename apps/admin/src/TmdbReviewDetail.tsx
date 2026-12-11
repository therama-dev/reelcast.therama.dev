import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AdminLink } from "./AdminLink";
import { useAdminSession } from "./AdminSession";
import { historyTime } from "./operations-types";
import { api, ApiError } from "./queries";
import { tmdbReviewRoute, type createAdminRouter } from "./router";
import { reviewStatusLabels, tmdbEndpoint, tmdbQueue, tmdbQueueKey, tmdbReviewKey, type ReviewDetail } from "./tmdb-review-types";

type AdminRouter = ReturnType<typeof createAdminRouter>;
type Decision = "approve" | "reject";
const percent = new Intl.NumberFormat("en-IN", { style: "percent", maximumFractionDigits: 1 });

function CandidateEvidence({ review }: { review: ReviewDetail }) {
  const candidates = Array.isArray(review.candidates) ? review.candidates : [];
  return (
    <section className="space-y-2">
      <h2 className="font-display text-xl font-semibold">Candidate evidence</h2>
      <p className="text-sm text-muted-foreground">The heuristic score combines title similarity, release year, and original language.</p>
      {candidates.length ? <div className="overflow-x-auto rounded-xl border bg-card">
        <table aria-label="Candidate matches" className="w-full min-w-[39rem] text-left text-sm [&_td]:px-3 [&_td]:py-3 [&_th]:px-3 [&_th]:py-3">
          <thead className="border-b bg-muted/40 text-muted-foreground"><tr>
            {["TMDB title", "Original title", "Release date", "Language", "Heuristic score"].map((title) => <th key={title} scope="col">{title}</th>)}
          </tr></thead>
          <tbody className="divide-y">
            {candidates.map((candidate) => <tr key={candidate.id}>
              <td>
                <a href={"https://www.themoviedb.org/movie/" + encodeURIComponent(candidate.id)} target="_blank" rel="noreferrer"
                  className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline">
                  {candidate.title} <ExternalLink aria-hidden="true" className="size-3.5" />
                </a>
                <span className="block text-xs text-muted-foreground">
                  #{candidate.id}{candidate.id === review.suggestedTmdbId && " · Suggested"}{candidate.id === review.currentTmdbId && " · Current"}
                </span>
              </td>
              <td>{candidate.originalTitle || "—"}</td><td className="whitespace-nowrap">{candidate.releaseDate || "—"}</td>
              <td>{candidate.originalLanguage || "—"}</td><td>{typeof candidate.score === "number" ? percent.format(candidate.score) : "—"}</td>
            </tr>)}
          </tbody>
        </table>
      </div> : <p className="text-sm text-muted-foreground">No candidate evidence was saved.</p>}
    </section>
  );
}

function ReviewDecision({ review }: { review: ReviewDetail }) {
  const { csrf } = useAdminSession();
  const cache = useQueryClient();
  const [confirmation, setConfirmation] = useState<{ decision: Decision; version: string } | null>(null);
  const detailKey = tmdbReviewKey(review.reviewId);
  const mutation = useMutation({
    mutationFn: (choice: { decision: Decision; version: string }) =>
      api<{ data: ReviewDetail }>(tmdbEndpoint + "/" + encodeURIComponent(review.reviewId), {
        method: "POST", headers: { "content-type": "application/json", "x-csrf-token": csrf }, body: JSON.stringify(choice),
      }),
    onMutate: () => cache.cancelQueries({ queryKey: detailKey }),
    onSuccess: (result) => {
      cache.setQueryData(detailKey, result);
      void cache.invalidateQueries({ queryKey: tmdbQueueKey });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        void cache.invalidateQueries({ queryKey: detailKey });
        void cache.invalidateQueries({ queryKey: tmdbQueueKey });
      }
    },
    onSettled: () => setConfirmation(null),
  });
  const approveAllowed = review.suggestedTmdbId !== null && review.mappingStatus !== "manual";
  const pending = review.status === "pending";
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="font-display text-xl font-semibold">Review decision</h2>
      {!pending && <p role="status" className="text-sm">{reviewStatusLabels[review.status]}{review.reviewedAt && " · " + historyTime(review.reviewedAt) + " IST"}</p>}
      {mutation.isError && <p role="alert" className="text-sm text-destructive">{mutation.error.message}</p>}
      {pending && (!confirmation ? <>
        {!approveAllowed && <p className="text-sm text-muted-foreground">
          {review.mappingStatus === "manual" ? "This title already has a manual mapping." : "There is no suggested match to approve."}
        </p>}
        <div className="flex flex-wrap gap-2">
          <Button disabled={!approveAllowed} onClick={() => setConfirmation({ decision: "approve", version: review.version })}>Approve suggestion</Button>
          <Button variant="outline" onClick={() => setConfirmation({ decision: "reject", version: review.version })}>Reject suggestion</Button>
        </div>
      </> : <>
        <p className="text-sm">{confirmation.decision === "approve"
          ? "Set the suggested match as the manual mapping for this catalog title?"
          : "Mark this suggestion as rejected and keep the current mapping?"}</p>
        <div className="flex flex-wrap gap-2">
          <Button disabled={mutation.isPending} onClick={() => mutation.mutate(confirmation)}>
            {confirmation.decision === "approve" ? "Confirm approval" : "Confirm rejection"}
          </Button>
          <Button variant="ghost" disabled={mutation.isPending} onClick={() => setConfirmation(null)}>Cancel</Button>
        </div>
      </>)}
    </section>
  );
}

export function TmdbReviewDetail() {
  const { id } = tmdbReviewRoute.useParams<AdminRouter>();
  const search = tmdbReviewRoute.useSearch<AdminRouter>();
  const query = useQuery({
    queryKey: tmdbReviewKey(id),
    queryFn: ({ signal }) => api<{ data: ReviewDetail }>(tmdbEndpoint + "/" + encodeURIComponent(id), { signal }),
  });
  const review = query.data?.data;
  return (
    <main className="mx-auto max-w-5xl space-y-5 px-4 py-7 sm:px-6">
      <AdminLink to={tmdbQueue} search={search} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft aria-hidden="true" className="size-4" /> TMDB Matching
      </AdminLink>
      <h1 className="font-display text-3xl font-semibold">{review?.queryTitle ?? "Match suggestion"}</h1>
      {query.isPending && <p role="status">Loading match evidence…</p>}
      {query.isError && <p role="alert">{query.error.message}</p>}
      {review && <>
        <dl className="grid gap-4 rounded-xl border bg-card p-4 text-sm sm:grid-cols-3 [&_dt]:text-muted-foreground">
          <div><dt>Current match</dt><dd>{review.currentTmdbTitle ?? "No match"}{review.currentTmdbId && " #" + review.currentTmdbId}</dd>
            {review.currentConfidence !== null && <dd>{percent.format(review.currentConfidence)} confidence</dd>}
          </div>
          <div><dt>Suggested match</dt><dd>{review.suggestedTmdbTitle ?? "No candidate selected"}{review.suggestedTmdbId && " #" + review.suggestedTmdbId}</dd></div>
          <div><dt>Catalog input</dt><dd>{review.inputEvidence?.releaseDate || "Release date unavailable"}</dd>
            <dd>{review.inputEvidence?.language || "Language unavailable"}</dd></div>
        </dl>
        <section className="space-y-2 rounded-xl border bg-card p-4">
          <h2 className="font-display text-xl font-semibold">Suggestion rationale</h2>
          <p className="break-words text-sm">{review.rationale}</p>
          <p className="text-xs text-muted-foreground">{review.provider} · {review.model} · {historyTime(review.generatedAt)} IST</p>
        </section>
        <CandidateEvidence review={review} />
        <ReviewDecision key={review.reviewId} review={review} />
      </>}
    </main>
  );
}
