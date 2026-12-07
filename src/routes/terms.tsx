import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service — Reelcast" },
      { name: "description", content: "Terms of Service for Reelcast (reelcast.therama.dev)." },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10">
      <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">Terms of Service</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated: December 8, 2026</p>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-muted-foreground">
        <section>
          <h2 className="text-base font-semibold text-foreground">1. Acceptance of Terms</h2>
          <p className="mt-2">
            By accessing or using Reelcast (<code>reelcast.therama.dev</code>), you agree to these Terms of Service.
            If you do not agree, please discontinue use of the site.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-foreground">2. Informational Purpose</h2>
          <p className="mt-2">
            Theatrical listings, OTT streaming dates, ratings, and AI-summarized entertainment news are provided on an
            &ldquo;as-is&rdquo; basis for informational purposes only. Release dates and platform availability are
            subject to change by distributors and streaming providers without notice.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-foreground">3. Third-Party Content &amp; Links</h2>
          <p className="mt-2">
            Reelcast links to external publishers, trailers, and streaming platforms. All trademarks, movie titles,
            posters, and original articles belong to their respective owners.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-foreground">4. Limitation of Liability</h2>
          <p className="mt-2">
            therama.dev is not liable for any inaccuracies, missed releases, or damages arising from the use of
            Reelcast or third-party links.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-foreground">5. Contact</h2>
          <p className="mt-2">
            Questions regarding these terms may be sent to{" "}
            <a href="mailto:reelcast@therama.dev" className="text-primary hover:underline">
              reelcast@therama.dev
            </a>
            .
          </p>
        </section>
      </div>
    </main>
  );
}
