import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Copy, Share2, Vote } from "lucide-react";
import BrandIcon from "@/components/BrandIcon";
import { buildShareLinks } from "@/components/ArticleShareMenu";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  POLL_EVENT,
  POLL_NOMINATIONS_DATE,
  percent,
  pollPath,
  pollResults,
  polls,
  type Poll,
  type PollResults,
} from "@/lib/polls";
import { absoluteUrl } from "@/lib/seo";

type Status = "loading" | "ready" | "voting" | "unavailable";

async function readJson(response: Response): Promise<PollResults> {
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      body && typeof body === "object" && "error" in body && typeof body.error === "string"
        ? body.error
        : "Voting is temporarily unavailable.";
    throw new Error(message);
  }
  return pollResults.parse(body);
}

export function PollView({ poll }: { poll: Poll }) {
  const [results, setResults] = useState<PollResults | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [selected, setSelected] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setStatus("loading");
    setResults(null);
    setSelected(null);
    setChanging(false);
    setMessage(null);
    fetch(`/api/polls?poll=${encodeURIComponent(poll.slug)}`, { credentials: "same-origin" })
      .then(readJson)
      .then((data) => {
        if (!active) return;
        setResults(data);
        setSelected(data.myVote);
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
  }, [poll.slug]);

  async function submit() {
    if (!selected) return;
    setStatus("voting");
    setMessage(null);
    try {
      const data = await readJson(
        await fetch("/api/polls", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ poll: poll.slug, option: selected }),
        }),
      );
      setResults(data);
      setChanging(false);
      setStatus("ready");
    } catch (err) {
      setMessage((err as Error).message);
      setStatus("ready");
    }
  }

  const showResults = Boolean(results?.myVote) && !changing;
  const others = polls.filter((p) => p.slug !== poll.slug);

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-muted-foreground">
        <Link to="/polls" className="hover:text-foreground">
          Oscar polls
        </Link>{" "}
        / <span className="text-foreground">{poll.category}</span>
      </nav>
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.25em] text-accent">
        {POLL_EVENT} shortlist · {poll.category}
      </p>
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        {poll.question}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        All {poll.options.length} entries on the Academy's shortlist are here. Nominations are
        announced on {POLL_NOMINATIONS_DATE}. Pick one to see how other readers voted.
      </p>

      <section aria-label="Poll" className="mt-6 rounded-xl border bg-card p-3 sm:p-4">
        {showResults && results ? (
          <PollResultsList poll={poll} results={results} />
        ) : (
          <fieldset disabled={status === "voting" || status === "unavailable"}>
            <legend className="sr-only">{poll.question}</legend>
            <ul className="grid gap-1.5">
              {poll.options.map((option) => (
                <li key={option.id}>
                  <label
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors hover:bg-secondary",
                      selected === option.id && "border-primary bg-secondary",
                    )}
                  >
                    <input
                      type="radio"
                      name="poll-option"
                      value={option.id}
                      checked={selected === option.id}
                      onChange={() => setSelected(option.id)}
                      className="accent-[var(--primary)]"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold leading-snug">
                        {option.label}
                      </span>
                      {option.detail && (
                        <span className="block text-xs text-muted-foreground">{option.detail}</span>
                      )}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        )}

        {message && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {message}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {showResults ? (
            <Button variant="outline" onClick={() => setChanging(true)}>
              Change my vote
            </Button>
          ) : (
            <>
              <Button onClick={submit} disabled={!selected || status !== "ready"}>
                <Vote className="size-4" aria-hidden="true" />
                {status === "voting" ? "Saving…" : "Vote and see results"}
              </Button>
              {changing && (
                <Button variant="ghost" onClick={() => setChanging(false)}>
                  Cancel
                </Button>
              )}
            </>
          )}
          {status === "loading" && (
            <span className="text-sm text-muted-foreground">Loading votes…</span>
          )}
        </div>
      </section>

      <PollShare poll={poll} />

      <section aria-label="More polls" className="mt-10">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          More Oscar shortlist polls
        </h2>
        <ul className="flex flex-wrap gap-2">
          {others.map((p) => (
            <li key={p.slug}>
              <Link
                to="/polls/$slug"
                params={{ slug: p.slug }}
                className="inline-flex rounded-full border px-3 py-1.5 text-sm hover:bg-secondary"
              >
                {p.category}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

export function PollResultsList({ poll, results }: { poll: Poll; results: PollResults }) {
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
        {results.total.toLocaleString("en-IN")} {results.total === 1 ? "vote" : "votes"} so far.
      </p>
      <ol className="grid gap-2">
        {ranked.map(({ option, votes }) => {
          const share = percent(votes, results.total);
          const mine = results.myVote === option.id;
          return (
            <li key={option.id} className="relative overflow-hidden rounded-lg border px-3 py-2.5">
              <span
                aria-hidden="true"
                className={cn("absolute inset-y-0 left-0", mine ? "bg-primary/25" : "bg-secondary")}
                style={{ width: `${share}%` }}
              />
              <span className="relative flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-sm font-semibold leading-snug">
                    {option.label}
                    {mine && (
                      <span className="inline-flex items-center gap-0.5 text-xs font-medium text-primary">
                        <Check className="size-3" aria-hidden="true" /> Your vote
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

function PollShare({ poll }: { poll: Poll }) {
  const url = absoluteUrl(pollPath(poll.slug));
  const text = `${poll.question} Vote in the ${POLL_EVENT} shortlist poll on Reelcast`;
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(typeof navigator !== "undefined" && !!navigator.share), []);
  const links = buildShareLinks(text, url).filter((link) =>
    ["whatsapp", "x", "facebook", "threads", "reddit"].includes(link.id),
  );

  return (
    <section aria-label="Share this poll" className="mt-6">
      <h2 className="mb-2 text-sm font-semibold">Share this poll</h2>
      <div className="flex flex-wrap gap-2">
        {canShare && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => void navigator.share({ title: text, url }).catch(() => undefined)}
          >
            <Share2 className="size-4" aria-hidden="true" /> Share
          </Button>
        )}
        {links.map((link) => (
          <Button key={link.id} variant="outline" size="sm" asChild>
            <a href={link.href} target="_blank" rel="noopener noreferrer">
              <BrandIcon brand={link.brand} className="size-4" size={16} /> {link.label}
            </a>
          </Button>
        ))}
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            void navigator.clipboard
              ?.writeText(url)
              .then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              })
              .catch(() => undefined)
          }
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied ? "Copied" : "Copy link"}
        </Button>
      </div>
    </section>
  );
}
