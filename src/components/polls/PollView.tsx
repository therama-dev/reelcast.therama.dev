import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Copy, Download, ImageIcon, Share2, Vote } from "lucide-react";
import BrandIcon from "@/components/BrandIcon";
import { buildShareLinks } from "@/components/ArticleShareMenu";
import { Poster } from "@/components/Poster";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  POLL_EVENT,
  POLL_NOMINATIONS_DATE,
  percent,
  pollImagePath,
  pollPath,
  pollResults,
  polls,
  type Poll,
  type PollImageFormat,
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

type Posters = Record<string, string | null>;

export function PollView({ poll, posters = {} }: { poll: Poll; posters?: Posters }) {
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
          <PollResultsList poll={poll} results={results} posters={posters} />
        ) : (
          <fieldset disabled={status === "voting" || status === "unavailable"}>
            <legend className="sr-only">{poll.question}</legend>
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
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
                        src={posters[option.id]}
                        title={option.film}
                        className="aspect-[2/3] w-full"
                      />
                      {checked && (
                        <span className="absolute right-1.5 top-1.5 inline-flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground shadow">
                          <Check className="size-4" aria-hidden="true" />
                        </span>
                      )}
                      <span className="min-w-0 p-2">
                        <span className="line-clamp-2 block text-xs font-semibold leading-snug sm:text-sm">
                          {option.label}
                        </span>
                        {option.detail && (
                          <span className="line-clamp-1 block text-[11px] text-muted-foreground sm:text-xs">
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
      <PollImageShare poll={poll} />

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

export function PollResultsList({
  poll,
  results,
  posters = {},
}: {
  poll: Poll;
  results: PollResults;
  posters?: Posters;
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
                <Poster
                  src={posters[option.id]}
                  title={option.film}
                  className="aspect-[2/3] w-9 shrink-0 rounded [&_span]:hidden [&_svg]:size-4"
                />
                <span className="min-w-0 flex-1">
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

const IMAGE_FORMATS: { format: PollImageFormat; label: string; hint: string }[] = [
  { format: "post", label: "Post image", hint: "4:5, for Instagram and Facebook posts" },
  { format: "story", label: "Story image", hint: "9:16, for Instagram and WhatsApp stories" },
];

// Instagram posts and stories don't turn links into preview cards, so readers share the poll as a
// picture. On phones the system share sheet offers Instagram directly; elsewhere it downloads.
function PollImageShare({ poll }: { poll: Poll }) {
  const [busy, setBusy] = useState<PollImageFormat | null>(null);
  const [error, setError] = useState<string | null>(null);
  const url = absoluteUrl(pollPath(poll.slug));

  async function shareImage(format: PollImageFormat) {
    setBusy(format);
    setError(null);
    try {
      const response = await fetch(pollImagePath(poll.slug, format));
      if (!response.ok) throw new Error("image");
      const blob = await response.blob();
      const name = `reelcast-${poll.slug}-poll-${format}.jpg`;
      const file = new File([blob], name, { type: "image/jpeg" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator
          .share({ files: [file], text: `${poll.question} Vote on Reelcast: ${url}` })
          .catch(() => undefined);
      } else {
        const href = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = href;
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(href), 5_000);
      }
    } catch {
      setError("The image couldn't be made just now. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-label="Share as an image" className="mt-6 rounded-xl border bg-card p-3 sm:p-4">
      <div className="flex gap-4">
        <img
          src={pollImagePath(poll.slug, "post")}
          alt={`${poll.question} poll image with the ${poll.category} shortlist posters`}
          width={1080}
          height={1350}
          loading="lazy"
          className="hidden w-28 shrink-0 rounded-md border sm:block"
        />
        <div className="min-w-0">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <ImageIcon className="size-4" aria-hidden="true" /> Share as an image
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            For Instagram and other apps that don't show link previews. The image shows the
            question, the posters and the poll address.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {IMAGE_FORMATS.map(({ format, label, hint }) => (
              <Button
                key={format}
                variant="outline"
                size="sm"
                title={hint}
                disabled={busy !== null}
                onClick={() => void shareImage(format)}
              >
                <Download className="size-4" aria-hidden="true" />
                {busy === format ? "Preparing…" : label}
              </Button>
            ))}
          </div>
          {error && (
            <p role="alert" className="mt-2 text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
