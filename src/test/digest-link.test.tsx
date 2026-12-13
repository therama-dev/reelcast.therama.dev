import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DigestLink, TELEGRAM_DIGEST_URL } from "@/components/DigestLink";
import { SiteFooter } from "@/components/SiteFooter";

describe("DigestLink", () => {
  it("renders a link to the Telegram digest", () => {
    render(<DigestLink />);
    const link = screen.getByRole("link", { name: /subscribe to digest/i });
    expect(link).toHaveAttribute("href", TELEGRAM_DIGEST_URL);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("lists Reelcast’s public social profiles in the footer", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const router = createRouter({
      routeTree: createRootRoute({ component: SiteFooter }),
      history: createMemoryHistory({ initialEntries: ["/"] }),
    });
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    const footer = await screen.findByRole("contentinfo");
    const profiles = within(footer).getByRole("navigation", { name: "Follow Reelcast" });
    const expected = {
      Telegram: "https://t.me/ottandmovies",
      Instagram: "https://www.instagram.com/reelcast2026/",
      Facebook: "https://www.facebook.com/reelcast2026",
      Threads: "https://www.threads.net/@reelcast2026",
      Bluesky: "https://bsky.app/profile/reelcast.therama.dev",
      YouTube: "https://www.youtube.com/channel/UCh9PApZOA2dbF0853whCN4g",
      Mastodon: "https://mastodon.social/@reelcast",
    };
    expect(within(profiles).getAllByRole("link")).toHaveLength(Object.keys(expected).length);
    for (const [name, href] of Object.entries(expected)) {
      const link = within(profiles).getByRole("link", {
        name: `Reelcast on ${name} (opens in new tab)`,
      });
      expect(link).toHaveAttribute("href", href);
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
  });
});
