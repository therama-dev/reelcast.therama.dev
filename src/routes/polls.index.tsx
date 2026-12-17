import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";
import { PollShare } from "@/components/polls/PollShare";
import { useMemo } from "react";
import { useBallot } from "@/lib/ballot";
import { buildCatalog, countdown, isClosed, pollImagePath } from "@/lib/polls";
import { loadPollCatalog } from "@/lib/polls.functions";
import { absoluteUrl, edgeCacheHeaders, pageHead } from "@/lib/seo";

export const Route = createFileRoute("/polls/")({
  loader: async () => ({ catalog: await loadPollCatalog() }),
  head: ({ loaderData }) =>
    pageHead({
      title: "Awards season polls: Golden Globes winners and Oscar nominees",
      description: `Predict the 84th Golden Globes winners and pick the 99th Oscars nominees from the shortlists in ${
        loaderData ? buildCatalog(loaderData.catalog).polls.length : "our"
      } reader polls, then see how other readers voted.`,
      path: "/polls",
      image: absoluteUrl(pollImagePath("index")),
    }),
  headers: () => edgeCacheHeaders(3600),
  component: PollsHubPage,
});

function PollsHubPage() {
  const { catalog } = Route.useLoaderData();
  const { awards } = useMemo(() => buildCatalog(catalog), [catalog]);
  const ballot = useBallot();
  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.25em] text-accent">
        Awards season
      </p>
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        Make your awards picks
      </h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        Choose a poll to start. You get one vote in each category and it's final, so pick with care.
        After you vote you'll see how other readers voted.
      </p>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2">
        {awards.map((award, i) => {
          const done = award.polls.filter((p) => ballot[p.id]).length;
          const total = award.polls.length;
          const closed = isClosed(award);
          return (
            <li key={award.id}>
              <Link
                to="/polls/$award"
                params={{ award: award.id }}
                className="group relative flex h-full flex-col overflow-hidden rounded-2xl border bg-card p-5 transition hover:border-primary/60"
              >
                <span
                  aria-hidden="true"
                  className={
                    i === 0
                      ? "absolute inset-x-0 top-0 h-1 bg-primary"
                      : "absolute inset-x-0 top-0 h-1 bg-accent"
                  }
                />
                <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                  {i + 1}. {award.event}
                </span>
                <span className="mt-1 font-display text-2xl font-bold">
                  {award.mode === "winner" ? "Golden Globe winners" : "Oscar nominations"}
                </span>
                <span className="mt-1 text-sm text-muted-foreground">{award.description}</span>
                <span className="mt-4 flex items-center justify-between text-xs">
                  <span>
                    {total} categories · {award.shortDate}
                  </span>
                  <span className="text-muted-foreground">{countdown(award)}</span>
                </span>
                <span className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary">
                  <span
                    className="block h-full rounded-full bg-primary"
                    style={{ width: `${(done / total) * 100}%` }}
                  />
                </span>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
                  {done === total ? (
                    <>
                      <Check className="size-4" aria-hidden="true" /> Ballot complete
                    </>
                  ) : closed ? (
                    "See the results"
                  ) : done > 0 ? (
                    <>
                      Keep going: {done} of {total} voted
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </>
                  ) : (
                    <>
                      Start voting <ArrowRight className="size-4" aria-hidden="true" />
                    </>
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <PollShare
        heading="Share these polls"
        path="/polls"
        text="Predict the Golden Globes and pick the Oscar nominees on Reelcast"
      />
    </main>
  );
}
