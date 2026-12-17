import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, Lock, Trophy } from "lucide-react";
import { Poster } from "@/components/Poster";
import { Button } from "@/components/ui/button";
import { PollImageShare, PollResultsShare, PollShare } from "@/components/polls/PollShare";
import { stopBanner } from "@/lib/awards-banner";
import { rememberVotes, useBallot } from "@/lib/ballot";
import { cn } from "@/lib/utils";
import {
  awardPath,
  getAward,
  isClosed,
  nextUnvoted,
  percent,
  pollResults,
  shortPath,
  type Poll,
  type PollResults,
} from "@/lib/polls";

type Posters = Record<string, string | null>;
type Status = "loading" | "ready" | "voting" | "unavailable";

/** Reads a results body; 409 (already voted) and 410 (closed) carry results with their message. */
async function readResults(
  response: Response,
): Promise<{ data: PollResults | null; note?: string }> {
  const body: unknown = await response.json().catch(() => null);
  const message =
    body && typeof body === "object" && "error" in body && typeof body.error === "string"
      ? body.error
      : null;
  const parsed = pollResults.safeParse(body);
  if (response.ok && parsed.success) return { data: parsed.data };
  if ((response.status === 409 || response.status === 410) && parsed.success)
    return message ? { data: parsed.data, note: message } : { data: parsed.data };
  if (response.status === 410) return { data: null, note: message ?? "Voting has closed." };
  throw new Error(message ?? "Voting is temporarily unavailable.");
}

const getResults = (poll: Poll) =>
  fetch(`/api/polls?poll=${encodeURIComponent(poll.id)}`, { credentials: "same-origin" }).then(
    readResults,
  );

export function CategoryPoll({ poll, posters = {} }: { poll: Poll; posters?: Posters }) {
  const award = getAward(poll.award)!;
  const ballot = useBallot();
  const [results, setResults] = useState<PollResults | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [selected, setSelected] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    let active = true;
    setStatus("loading");
    setResults(null);
    setSelected(null);
    setMessage(null);
    setClosed(isClosed(award));
    getResults(poll)
      .then(({ data }) => {
        if (!active) return;
        setResults(data);
        if (data?.myVote) rememberVotes({ [poll.id]: data.myVote });
        setStatus("ready");
      })
      .catch((err: Error) => {
        if (!active) return;
        setMessage(err.message);
        setStatus("unavailable");
      });
    return () => {
      active = false;
    };
  }, [poll, award]);

  async function submit() {
    if (!selected) return;
    setStatus("voting");
    setMessage(null);
    try {
      const response = await fetch("/api/polls", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ poll: poll.id, option: selected }),
      });
      const read = await readResults(response);
      const note = read.note;
      let data = read.data;
      if (response.status === 410) {
        setClosed(true);
        if (!data) data = (await getResults(poll)).data;
      }
      setResults(data);
      if (data?.myVote) rememberVotes({ [poll.id]: data.myVote });
      stopBanner();
      if (note) setMessage(note);
      setStatus("ready");
    } catch (err) {
      setMessage((err as Error).message);
      setStatus("ready");
    }
  }

  const voted = Boolean(results?.myVote);
  const showResults = voted || closed;
  const next = nextUnvoted(award, poll.id, {
    ...ballot,
    ...(results?.myVote ? { [poll.id]: results.myVote } : {}),
  });
  const chosen = poll.options.find((o) => o.id === selected);
  const verb = award.mode === "winner" ? "win" : "be nominated";

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 pb-32">
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-muted-foreground">
        <Link to="/polls" className="hover:text-foreground">
          Awards polls
        </Link>{" "}
        /{" "}
        <Link to="/polls/$award" params={{ award: award.id }} className="hover:text-foreground">
          {award.name}
        </Link>{" "}
        / <span className="text-foreground">{poll.category}</span>
      </nav>
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.25em] text-accent">
        {award.event} · {award.sections.length > 1 ? poll.section : "Shortlist"}
      </p>
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        {poll.question}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {showResults
          ? `${award.closesLabel}`
          : `Pick the one you think should ${verb}. ${poll.options.length} ${
              award.mode === "winner" ? "nominees" : "on the shortlist"
            }. You get one vote, and it's final.`}
      </p>

      <section aria-label="Poll" className="mt-6 rounded-xl border bg-card p-3 sm:p-4">
        {showResults && results ? (
          <ResultsList poll={poll} results={results} posters={posters} closed={closed} />
        ) : showResults ? (
          <p className="text-sm text-muted-foreground">Voting has closed for this category.</p>
        ) : (
          <fieldset disabled={status !== "ready"}>
            <legend className="sr-only">{poll.question}</legend>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
              {poll.options.map((option) => {
                const checked = selected === option.id;
                return (
                  <li key={option.id}>
                    <label
                      className={cn(
                        "group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-lg border bg-background transition hover:border-primary/60",
                        checked && "border-primary ring-2 ring-primary",
                      )}
                    >
                      <input
                        type="radio"
                        name="poll-option"
                        value={option.id}
                        checked={checked}
                        onChange={() => setSelected(option.id)}
                        className="sr-only"
                      />
                      <Poster
                        src={posters[option.id] ?? option.image}
                        title={option.film}
                        className="aspect-[2/3] w-full"
                      />
                      {checked && (
                        <span className="absolute right-1.5 top-1.5 inline-flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground shadow">
                          <Check className="size-4" aria-hidden="true" />
                        </span>
                      )}
                      <span className="min-w-0 p-2">
                        <span className="line-clamp-2 block text-sm font-semibold leading-snug">
                          {option.label}
                        </span>
                        {option.detail && (
                          <span className="line-clamp-1 block text-xs text-muted-foreground">
                            {option.detail}
                          </span>
                        )}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </fieldset>
        )}

        {status === "loading" && (
          <p className="mt-3 text-sm text-muted-foreground">Loading votes…</p>
        )}
        {message && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {message}
          </p>
        )}

        {showResults && (
          <div className="mt-4 flex flex-wrap gap-2">
            {next ? (
              <Button asChild>
                <Link
                  to="/polls/$award/$category"
                  params={{ award: award.id, category: next.slug }}
                >
                  Next: {next.category} <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
            ) : (
              <Button asChild>
                <Link to="/polls/$award" params={{ award: award.id }}>
                  See my ballot <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
            )}
            <Button variant="outline" asChild>
              <Link to="/polls/$award" params={{ award: award.id }}>
                All categories
              </Link>
            </Button>
          </div>
        )}
      </section>

      {!showResults && selected && status !== "loading" && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 px-4 py-3 shadow-2xl backdrop-blur">
          <div className="mx-auto flex max-w-3xl items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">
                {chosen?.label}
                {chosen?.detail && (
                  <span className="font-normal text-muted-foreground"> · {chosen.detail}</span>
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                Votes are final. You can't change it after this.
              </p>
            </div>
            <Button onClick={() => void submit()} disabled={status !== "ready"}>
              <Lock className="size-4" aria-hidden="true" />
              {status === "voting" ? "Saving…" : "Lock in my vote"}
            </Button>
          </div>
        </div>
      )}

      {showResults && results ? (
        <PollResultsShare
          pollId={poll.id}
          path={shortPath(poll)}
          question={poll.question}
          total={results.total}
        />
      ) : (
        <>
          <PollShare
            path={shortPath(poll)}
            text={`${poll.question} Vote in the ${award.event} poll on Reelcast`}
          />
          <PollImageShare
            name={poll.id}
            path={shortPath(poll)}
            text={poll.question}
            alt={`${poll.question} poll image with the ${poll.category} posters`}
          />
        </>
      )}

      <section aria-label="Other categories" className="mt-10">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          More {award.name} categories
        </h2>
        <ul className="flex flex-wrap gap-2">
          {award.polls
            .filter((p) => p.id !== poll.id)
            .map((p) => (
              <li key={p.id}>
                <Link
                  to="/polls/$award/$category"
                  params={{ award: award.id, category: p.slug }}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm hover:bg-secondary",
                    ballot[p.id] && "border-primary/40 text-muted-foreground",
                  )}
                >
                  {ballot[p.id] && <Check className="size-3 text-primary" aria-hidden="true" />}
                  {p.category}
                </Link>
              </li>
            ))}
        </ul>
        <p className="mt-4 text-sm">
          <Link to={awardPath(award.id)} className="text-primary hover:underline">
            Back to the {award.name} ballot
          </Link>
        </p>
      </section>
    </main>
  );
}

export function ResultsList({
  poll,
  results,
  posters = {},
  closed = false,
}: {
  poll: Poll;
  results: PollResults;
  posters?: Posters;
  closed?: boolean;
}) {
  const ranked = useMemo(
    () =>
      poll.options
        .map((option) => ({ option, votes: results.counts[option.id] ?? 0 }))
        .sort((a, b) => b.votes - a.votes),
    [poll, results],
  );
  return (
    <div>
      <p className="mb-3 text-sm text-muted-foreground">
        {results.myVote ? "Your vote is in. " : closed ? "Voting has closed. " : ""}
        {results.total.toLocaleString("en-IN")} {results.total === 1 ? "vote" : "votes"} so far.
      </p>
      <ol className="grid gap-2">
        {ranked.map(({ option, votes }) => {
          const share = percent(votes, results.total);
          const mine = results.myVote === option.id;
          const winner = poll.winner === option.id;
          return (
            <li key={option.id} className="relative overflow-hidden rounded-lg border px-3 py-2.5">
              <span
                aria-hidden="true"
                className={cn(
                  "absolute inset-y-0 left-0 transition-[width] duration-700",
                  mine ? "bg-primary/25" : "bg-secondary",
                )}
                style={{ width: `${share}%` }}
              />
              <span className="relative flex items-center justify-between gap-3">
                <Poster
                  src={posters[option.id] ?? option.image}
                  title={option.film}
                  className="aspect-[2/3] w-9 shrink-0 rounded [&_span]:hidden [&_svg]:size-4"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5 text-sm font-semibold leading-snug">
                    {option.href ? (
                      <a
                        href={option.href}
                        className="underline-offset-2 hover:text-primary hover:underline"
                      >
                        {option.label}
                      </a>
                    ) : (
                      option.label
                    )}
                    {mine && (
                      <span className="inline-flex items-center gap-0.5 text-xs font-medium text-primary">
                        <Check className="size-3" aria-hidden="true" /> Your pick
                      </span>
                    )}
                    {winner && (
                      <span className="inline-flex items-center gap-0.5 text-xs font-medium text-accent">
                        <Trophy className="size-3" aria-hidden="true" /> Winner
                      </span>
                    )}
                  </span>
                  {option.detail && (
                    <span className="block text-xs text-muted-foreground">{option.detail}</span>
                  )}
                </span>
                <span className="shrink-0 text-sm font-bold tabular-nums">{share}%</span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
