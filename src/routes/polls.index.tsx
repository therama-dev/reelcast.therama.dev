import { Link, createFileRoute } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import {
  POLL_EVENT,
  POLL_NOMINATIONS_DATE,
  POLL_SHORTLIST_DATE,
  pollImagePath,
  polls,
} from "@/lib/polls";
import { absoluteUrl, edgeCacheHeaders, pageHead } from "@/lib/seo";

export const Route = createFileRoute("/polls/")({
  head: () =>
    pageHead({
      title: `${POLL_EVENT} shortlist polls: who should win?`,
      description: `Vote in ${polls.length} reader polls built on the ${POLL_EVENT} shortlists, from Cinematography and Original Score to International Feature, and see who readers want to win.`,
      path: "/polls",
      image: absoluteUrl(pollImagePath("index")),
    }),
  headers: () => edgeCacheHeaders(3600),
  component: PollsIndexPage,
});

function PollsIndexPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.25em] text-accent">
        Awards season
      </p>
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        {POLL_EVENT} shortlist polls
      </h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        The Academy announced its shortlists in {polls.length} categories on {POLL_SHORTLIST_DATE}.
        Pick who you want to win in each one, then share the poll with your friends. Nominations are
        announced on {POLL_NOMINATIONS_DATE}.
      </p>
      <ul className="mt-6 grid gap-2 sm:grid-cols-2">
        {polls.map((poll) => (
          <li key={poll.slug}>
            <Link
              to="/polls/$slug"
              params={{ slug: poll.slug }}
              className="flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 transition-colors hover:bg-secondary"
            >
              <span className="min-w-0">
                <span className="block font-semibold">{poll.category}</span>
                <span className="block text-xs text-muted-foreground">
                  {poll.options.length} on the shortlist
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
