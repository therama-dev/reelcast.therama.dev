import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — Reelcast" },
      { name: "description", content: "Privacy Policy for Reelcast (reelcast.therama.dev)." },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10">
      <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">
        Privacy Policy
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated: December 14, 2026</p>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-muted-foreground">
        <section>
          <h2 className="text-base font-semibold text-foreground">1. Overview</h2>
          <p className="mt-2">
            Reelcast (<code>reelcast.therama.dev</code>), operated by therama.dev, provides Indian
            theatrical movie listings, OTT release calendars, and entertainment news summaries.
            Browsing does not require an account. If you contact us, we receive your email address
            and any information you include in your message so we can reply or handle your request.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-foreground">
            2. Analytics &amp; Browser Fingerprinting
          </h2>
          <p className="mt-2">
            Reelcast measures readership and site usage with its own analytics and Vercel Web
            Analytics. Our analytics records a pseudonymous identifier derived from browser and
            device characteristics, a session identifier, pages visited, referrers, campaign
            parameters, browser language, and screen dimensions. Our hosting and network providers
            may supply IP-derived location information such as country, region, city, time zone, and
            approximate coordinates, along with browser and device information. Reelcast does not
            store raw IP addresses in its own visitor analytics records.
          </p>
          <p className="mt-2">
            Reelcast uses browser local storage to remember the visitor identifier and display
            theme, and session storage to distinguish browsing sessions. You can clear these values
            through your browser settings.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-foreground">3. Post reactions</h2>
          <p className="mt-2">
            When you react, Reelcast sets a first-party cookie to remember your choice in this
            browser for up to one year. We use a pseudonymous identifier for reactions that is
            separate from our visitor analytics. Other readers see public totals for Like,
            Excited, Useful, and Wow. Only you can see your individual Dislike in that browser.
            Reelcast may review Dislike feedback in aggregate.
          </p>
          <p className="mt-2">
            You can change or remove your reaction on the post. We keep reaction-change history
            for 90 days and the current reaction while the post exists or until you remove
            it. Clearing the cookie removes this browser’s access to its past selections.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-foreground">4. Third-Party Services</h2>
          <p className="mt-2">
            Reelcast uses external sources for movie metadata, artwork, ratings, and news. If you
            open an external link or play an embedded trailer, the publisher or video provider may
            receive information about your visit and use cookies or similar technologies under its
            own privacy policy.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-foreground">5. Advertising</h2>
          <p className="mt-2">
            If Reelcast enables Google AdSense, Google and other advertising partners may place or
            read cookies, use web beacons, and process IP addresses or other identifiers to serve
            and measure ads. Google and its partners may use advertising cookies to personalize ads
            based on your visits to Reelcast and other websites, depending on your choices.
          </p>
          <p className="mt-2">
            You can manage personalized Google ads in{" "}
            <a href="https://myadcenter.google.com/" className="text-primary hover:underline">
              My Ad Center
            </a>
            . Read more about{" "}
            <a
              href="https://policies.google.com/technologies/partner-sites"
              className="text-primary hover:underline"
            >
              how Google uses data from partner sites
            </a>
            .
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-foreground">
            6. Contact &amp; Data Requests
          </h2>
          <p className="mt-2">
            If you have any questions about this Privacy Policy or wish to request deletion of any
            data, contact{" "}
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
