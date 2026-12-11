import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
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

  it("is included in SiteFooter", async () => {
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
    const link = await screen.findByRole("link", { name: /subscribe to digest/i });
    expect(link).toHaveAttribute("href", "https://t.me/boost/ottandmovies");
  });
});
