import { createFileRoute } from "@tanstack/react-router";
import { DigestConfirmPage } from "@/components/digest/DigestLinkPages";

export const Route = createFileRoute("/digest/confirm")({
  validateSearch: (search: Record<string, unknown>): { token?: string } =>
    typeof search["token"] === "string" ? { token: search["token"] } : {},
  head: () => ({
    meta: [
      { title: "Confirm your digest — Reelcast" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: Page,
});

function Page() {
  const { token } = Route.useSearch();
  return <DigestConfirmPage token={token} />;
}
