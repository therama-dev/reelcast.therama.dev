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
      <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">Privacy Policy</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated: December 8, 2026</p>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-muted-foreground">
        <section>
          <h2 className="text-base font-semibold text-foreground">1. Overview</h2>
          <p className="mt-2">
            Reelcast (<code>reelcast.therama.dev</code>), operated by therama.dev, provides Indian theatrical movie
            listings, OTT release calendars, and entertainment news summaries. We do not require user accounts or
            collect personal information such as names, phone numbers, or email addresses from visitors.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-foreground">2. Analytics &amp; Browser Fingerprinting</h2>
          <p className="mt-2">
            To understand global readership and improve performance, Reelcast records anonymous visit metrics
            including a pseudonymous browser fingerprint hash, approximate edge geolocation (country, city, region,
            timezone), device type, browser, operating system, visited page path, and referral/UTM parameters. We do
            not store raw IP addresses or sell any visitor data to third parties.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-foreground">3. Third-Party Services</h2>
          <p className="mt-2">
            Movie metadata, artwork, and ratings may be sourced from TMDB, MDBList, and public RSS publishers. Official
            Reelcast social media pages on Facebook, Instagram, Threads, and Telegram are used solely to publish
            release updates and link back to Reelcast.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-foreground">4. Contact &amp; Data Requests</h2>
          <p className="mt-2">
            If you have any questions about this Privacy Policy or wish to request deletion of any data, contact{" "}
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
