import { createFileRoute, Link } from "@tanstack/react-router";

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
      <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">
        Terms of Service
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated: December 9, 2026</p>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-muted-foreground">
        <section>
          <h2 className="text-base font-semibold text-foreground">1. Acceptance of Terms</h2>
          <p className="mt-2">
            By accessing or using Reelcast (<code>reelcast.therama.dev</code>), you agree to these
            Terms of Service. If you do not agree, please discontinue use of the site.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-foreground">2. Informational Purpose</h2>
          <p className="mt-2">
            Reelcast provides theatrical listings, streaming dates, ratings, and entertainment news
            for informational purposes. AI-generated summaries can contain errors or omit context.
            Check the linked publisher for the full story and confirm showtimes, release dates,
            regional availability, and purchase details with the cinema, ticket seller, or streaming
            provider.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-foreground">
            3. Third-Party Content &amp; Links
          </h2>
          <p className="mt-2">
            Reelcast links to external publishers, trailers, ticket sellers, and streaming
            platforms. Third-party sites and purchases are subject to the provider's own terms.
            Rights in third-party articles, artwork, trailers, and trademarks remain with their
            respective owners.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-foreground">4. Limitation of Liability</h2>
          <p className="mt-2">
            Reelcast is provided as available for reference. Release schedules and availability can
            change without notice. To the extent permitted by applicable law, therama.dev is not
            responsible for losses arising from reliance on Reelcast's listings or use of
            third-party services.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-foreground">5. Privacy and Advertising</h2>
          <p className="mt-2">
            See the{" "}
            <Link to="/privacy" className="text-primary hover:underline">
              Privacy Policy
            </Link>{" "}
            for information about visitor analytics, browser storage, and how advertising may use
            visitor data.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-foreground">6. Contact</h2>
          <p className="mt-2">
            For questions about these terms or to report a listing error or rights concern, email{" "}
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
