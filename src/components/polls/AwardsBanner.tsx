import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Trophy, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { bannerDue, countBannerShown, stopBanner } from "@/lib/awards-banner";
import { buildCatalog, countdown, type Award } from "@/lib/polls";
import { getPollCatalog } from "@/lib/polls.functions";

/**
 * Home page invitation to the awards polls. It appears a moment after the page loads, at most once
 * a session and twice in all (see awards-banner.ts), and never again once the reader votes, opens
 * the polls or chooses Not now. Rendered only in the browser, so cached pages never carry it. The
 * awards come from ott-ingest; if they can't be loaded, the banner stays away.
 */
export function AwardsBanner() {
  const [awards, setAwards] = useState<Award[] | null>(null);
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (!bannerDue()) return;
    let active = true;
    const started = Date.now();
    let show: ReturnType<typeof setTimeout> | undefined;
    getPollCatalog()
      .then((data) => {
        const open = buildCatalog(data).awards.filter((a) => Date.parse(a.closesAt) > Date.now());
        if (!active || !open.length) return;
        setAwards(open);
        show = setTimeout(() => setOpen(true), Math.max(0, 800 - (Date.now() - started)));
      })
      .catch(() => {});
    return () => {
      active = false;
      clearTimeout(show);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    // Slide in, then count it as seen only once it has been on screen for a second.
    const frame = requestAnimationFrame(() => setShown(true));
    const counted = setTimeout(countBannerShown, 1000);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(counted);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function dismiss(forGood: boolean) {
    if (forGood) stopBanner();
    setShown(false);
    setTimeout(() => setOpen(false), 250);
  }

  if (!open || !awards) return null;
  return (
    <>
      <div
        aria-hidden="true"
        onClick={() => dismiss(false)}
        className={`fixed inset-0 z-50 bg-black/60 transition-opacity duration-300 sm:hidden ${
          shown ? "opacity-100" : "opacity-0"
        }`}
      />
      <section
        role="dialog"
        aria-labelledby="awards-banner-title"
        aria-describedby="awards-banner-text"
        className={`fixed inset-x-0 bottom-0 z-50 transition-transform duration-300 ease-out sm:inset-x-4 sm:bottom-4 ${
          shown ? "translate-y-0" : "translate-y-full sm:translate-y-[120%]"
        }`}
      >
        <div className="relative mx-auto max-w-4xl overflow-hidden rounded-t-3xl border border-primary/30 bg-card p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl sm:p-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-primary/20 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 left-10 size-56 rounded-full bg-accent/15 blur-3xl"
          />
          <button
            type="button"
            onClick={() => dismiss(false)}
            aria-label="Close"
            className="absolute right-3 top-3 rounded-full p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
          <div
            className="mx-auto mb-3 h-1 w-10 rounded-full bg-muted sm:hidden"
            aria-hidden="true"
          />

          <div className="relative sm:flex sm:items-center sm:gap-6">
            <div className="sm:flex-1">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.25em] text-primary">
                <Trophy className="size-3.5" aria-hidden="true" /> Awards season polls
              </p>
              <h2
                id="awards-banner-title"
                className="mt-1.5 font-display text-2xl font-bold leading-tight sm:text-3xl"
              >
                Think you can call the winners?
              </h2>
              <p id="awards-banner-text" className="mt-1.5 text-sm text-muted-foreground">
                The Golden Globes and Oscars polls are open. Want to take part? One vote per
                category, and it's final.
              </p>
            </div>

            <ul className="mt-4 grid grid-cols-2 gap-2 sm:mt-0 sm:w-80">
              {awards.map((award) => (
                <li key={award.id}>
                  <Link
                    to="/polls/$award"
                    params={{ award: award.id }}
                    onClick={() => stopBanner()}
                    className="flex h-full flex-col rounded-xl border bg-background/60 p-3 transition hover:border-primary/60"
                  >
                    <span className="font-display text-sm font-bold">{award.name}</span>
                    <span className="text-xs text-muted-foreground">{award.tagline}</span>
                    <span className="mt-2 text-[11px] font-medium text-primary">
                      {award.polls.length} categories · {countdown(award)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="relative mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => dismiss(true)}>
              Not now
            </Button>
            <Button asChild size="lg">
              <Link to="/polls" onClick={() => stopBanner()}>
                Yes, I'm in <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
