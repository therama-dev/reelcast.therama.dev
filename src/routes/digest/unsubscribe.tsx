import { createFileRoute } from "@tanstack/react-router";
import { DigestUnsubscribePage } from "@/components/digest/DigestLinkPages";

export const Route = createFileRoute("/digest/unsubscribe")({
  validateSearch: (search: Record<string, unknown>): { token?: string } =>
    typeof search["token"] === "string" ? { token: search["token"] } : {},
  head: () => ({
    meta: [
      { title: "Unsubscribe — Reelcast" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: Page,
});

function Page() {
  const { token } = Route.useSearch();
  return <DigestUnsubscribePage token={token} />;
}
