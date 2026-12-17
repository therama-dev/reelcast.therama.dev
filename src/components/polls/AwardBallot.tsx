import { useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, PartyPopper } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PollImageShare, PollShare } from "@/components/polls/PollShare";
import { rememberVotes, useBallot } from "@/lib/ballot";
import { cn } from "@/lib/utils";
import { awardPath, awardSummary, countdown, isClosed, type Award } from "@/lib/polls";

/** Fills the local ballot from the server's record of this browser's votes in an award. */
function useServerBallot(award: Award) {
  useEffect(() => {
    let active = true;
    fetch(`/api/polls?award=${award.id}`, { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: unknown) => {
        const parsed = awardSummary.safeParse(body);
        if (!active || !parsed.success) return;
        const votes: Record<string, string> = {};
        for (const [poll, entry] of Object.entries(parsed.data.polls))
          if (entry.myVote) votes[poll] = entry.myVote;
        rememberVotes(votes);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [award.id]);
}

export function AwardTabs({ awards, current }: { awards: Award[]; current?: Award["id"] }) {
  const ballot = useBallot();
  return (
    <div
      role="tablist"
      aria-label="Awards"
      className="grid grid-cols-2 gap-2 rounded-xl border bg-card p-1"
    >
      {awards.map((a) => {
        const done = a.polls.filter((p) => ballot[p.id]).length;
        const active = a.id === current;
        return (
          <Link
            key={a.id}
            to="/polls/$award"
            params={{ award: a.id }}
            role="tab"
            aria-selected={active}
            className={cn(
              "rounded-lg px-3 py-2 text-center transition",
              active ? "bg-primary text-primary-foreground" : "hover:bg-secondary",
            )}
          >
            <span className="block font-display text-sm font-bold">{a.name}</span>
            <span
              className={cn(
                "block text-xs",
                active ? "text-primary-foreground/80" : "text-muted-foreground",
              )}
            >
              {a.tagline} · {done}/{a.polls.length}
            </span>
          </Link>
        );
      })}
    </div>
  );
}

export function AwardBallot({ award, awards }: { award: Award; awards: Award[] }) {
  useServerBallot(award);
  const ballot = useBallot();
  const done = award.polls.filter((p) => ballot[p.id]).length;
  const total = award.polls.length;
  const complete = done === total;
  const closed = isClosed(award);
  const other = awards.find((a) => a.id !== award.id);
  const otherDone = other ? other.polls.filter((p) => ballot[p.id]).length : 0;
  const firstOpen = award.polls.find((p) => !ballot[p.id]);

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-muted-foreground">
        <Link to="/polls" className="hover:text-foreground">
          Awards polls
        </Link>{" "}
        / <span className="text-foreground">{award.name}</span>
      </nav>
      <AwardTabs awards={awards} current={award.id} />

      <header className="mt-6">
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.25em] text-accent">
          {award.event} · {award.shortDate}
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          {award.mode === "winner" ? "Who will win?" : "Who should make the cut?"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {award.description} One vote per category, and votes are final. {award.closesLabel}
        </p>
        <div className="mt-4">
          <div className="mb-1.5 flex justify-between text-xs font-medium">
            <span>
              {done} of {total} categories voted
            </span>
            <span className="text-muted-foreground">{countdown(award)}</span>
          </div>
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done}
            aria-label={`${done} of ${total} categories voted`}
            className="h-2 overflow-hidden rounded-full bg-secondary"
          >
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-500"
              style={{ width: `${(done / total) * 100}%` }}
            />
          </div>
        </div>
        {!complete && !closed && firstOpen && (
          <Button asChild className="mt-4">
            <Link
              to="/polls/$award/$category"
              params={{ award: award.id, category: firstOpen.slug }}
            >
              {done === 0 ? "Start voting" : "Keep going"}: {firstOpen.category}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        )}
      </header>

      {complete && (
        <section className="mt-6 rounded-xl border border-primary/40 bg-primary/10 p-4">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold">
            <PartyPopper className="size-5 text-primary" aria-hidden="true" /> Your {award.name}{" "}
            ballot is in
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            You voted in all {total} categories. Open any category to see how other readers voted.
          </p>
          {other && otherDone < other.polls.length && !isClosed(other) && (
            <Button asChild className="mt-3" variant="outline">
              <Link to="/polls/$award" params={{ award: other.id }}>
                Vote on the {other.name} too <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          )}
        </section>
      )}

      {award.sections.map((section) => (
        <section key={section.name} aria-label={section.name} className="mt-8">
          {award.sections.length > 1 && (
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              {section.name}
            </h2>
          )}
          <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            {section.polls.map((poll) => {
              const pick = poll.options.find((o) => o.id === ballot[poll.id]);
              return (
                <li key={poll.id}>
                  <Link
                    to="/polls/$award/$category"
                    params={{ award: award.id, category: poll.slug }}
                    className="flex items-center gap-3 px-4 py-3 transition hover:bg-secondary"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{poll.category}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {pick
                          ? `Your pick: ${pick.label}${pick.detail ? ` (${pick.detail})` : ""}`
                          : `${poll.options.length} ${award.mode === "winner" ? "nominees" : "on the shortlist"}`}
                      </span>
                    </span>
                    {pick ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-1 text-xs font-semibold text-primary">
                        <Check className="size-3" aria-hidden="true" /> Voted
                      </span>
                    ) : closed ? (
                      <span className="text-xs text-muted-foreground">Results</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold">
                        Vote <ArrowRight className="size-3" aria-hidden="true" />
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <PollShare
        heading={complete ? "Share my ballot" : "Share these polls"}
        path={awardPath(award.id)}
        text={
          award.mode === "winner"
            ? `Who will win at the ${award.event}? Make your picks on Reelcast`
            : `Who should the ${award.name} nominate? Pick from the shortlists on Reelcast`
        }
      />
      <PollImageShare
        name={award.id}
        path={awardPath(award.id)}
        text={`${award.event} polls.`}
        alt={`${award.event} polls image with nominee posters`}
      />
    </main>
  );
}
