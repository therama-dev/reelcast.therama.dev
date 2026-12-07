import { createFileRoute, Link } from "@tanstack/react-router";
import { SocialLinks } from "@/components/SocialLinks";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About — Reelcast" },
      {
        name: "description",
        content:
          "About Reelcast: Indian theatrical movie listings, OTT release calendars, and AI-summarized entertainment news.",
      },
    ],
  }),
  component: AboutPage,
});

function AboutPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10">
      <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">About Reelcast</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        Reelcast tracks city-wise Indian theatrical movie listings, OTT streaming release calendars, and entertainment
        news from major publications — with concise AI summaries and direct links to every original story.
      </p>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-muted-foreground">
        <section>
          <h2 className="text-base font-semibold text-foreground">What You Can Track</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              <strong className="text-foreground">Articles:</strong> Entertainment headlines with AI-extracted titles,
              platforms, streaming dates, and actor tags.
            </li>
            <li>
              <strong className="text-foreground">Now Showing &amp; Theatre Calendar:</strong> City-wise cinema
              listings with IMDb and Rotten Tomatoes ratings.
            </li>
            <li>
              <strong className="text-foreground">OTT Releases:</strong> Upcoming and new streaming drops across
              Netflix, Prime Video, JioHotstar, ZEE5, SonyLIV, and regional Indian platforms.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="text-base font-semibold text-foreground">Follow Reelcast</h2>
          <div className="mt-3">
            <SocialLinks />
          </div>
        </section>

        <section className="flex flex-wrap gap-4 border-t pt-6 text-xs">
          <Link to="/privacy" className="text-primary hover:underline">
            Privacy Policy
          </Link>
          <Link to="/terms" className="text-primary hover:underline">
            Terms of Service
          </Link>
          <a href="mailto:reelcast@therama.dev" className="text-primary hover:underline">
            reelcast@therama.dev
          </a>
        </section>
      </div>
    </main>
  );
}
