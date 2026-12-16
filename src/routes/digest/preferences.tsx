import { createFileRoute } from "@tanstack/react-router";
import { DigestPreferencesPage } from "@/components/digest/DigestLinkPages";

export const Route = createFileRoute("/digest/preferences")({
  validateSearch: (search: Record<string, unknown>): { token?: string } =>
    typeof search["token"] === "string" ? { token: search["token"] } : {},
  head: () => ({
    meta: [
      { title: "Digest preferences — Reelcast" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: Page,
});

function Page() {
  const { token } = Route.useSearch();
  return <DigestPreferencesPage token={token} />;
}
