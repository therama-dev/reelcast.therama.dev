import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ArticleShareMenu, buildShareLinks } from "@/components/ArticleShareMenu";
import * as moviesFunctions from "@/lib/movies.functions";

const articleId = "ba11b504-6abe-4657-b5dd-70ced46c9a64";
const articleTitle = "Pushpa 3 Official OTT Release Date Announced";
const shortUrl = "https://r.therama.dev/aB3x9K7";

describe("buildShareLinks", () => {
  it("builds properly encoded share URLs for all supported platforms", () => {
    const links = buildShareLinks(articleTitle, shortUrl);
    const byId = new Map(links.map((l) => [l.id, l.href]));

    expect(byId.get("whatsapp")).toBe(
      `https://wa.me/?text=${encodeURIComponent(`${articleTitle}\n${shortUrl}`)}`,
    );
    expect(byId.get("telegram")).toBe(
      `https://t.me/share/url?url=${encodeURIComponent(shortUrl)}&text=${encodeURIComponent(articleTitle)}`,
    );
    expect(byId.get("x")).toBe(
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(articleTitle)}&url=${encodeURIComponent(shortUrl)}`,
    );
    expect(byId.get("facebook")).toBe(
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shortUrl)}&quote=${encodeURIComponent(articleTitle)}`,
    );
    expect(byId.get("threads")).toBe(
      `https://www.threads.net/intent/post?text=${encodeURIComponent(`${articleTitle}\n${shortUrl}`)}`,
    );
    expect(byId.get("bluesky")).toBe(
      `https://bsky.app/intent/compose?text=${encodeURIComponent(`${articleTitle} ${shortUrl}`)}`,
    );
    expect(byId.get("reddit")).toBe(
      `https://www.reddit.com/submit?url=${encodeURIComponent(shortUrl)}&title=${encodeURIComponent(articleTitle)}`,
    );
  });
});

describe("ArticleShareMenu", () => {
  it("resolves the shortened URL, shows all share options in the dropdown, and copies the short link", async () => {
    let resolveShortUrl!: (value: {
      shortUrl: string;
      longUrl: string;
      shortened: boolean;
    }) => void;
    const pending = new Promise<
      Awaited<ReturnType<typeof moviesFunctions.getAnnouncementShortUrl>>
    >((resolve) => {
      resolveShortUrl = resolve;
    });
    const spy = vi.spyOn(moviesFunctions, "getAnnouncementShortUrl").mockReturnValue(pending);

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ArticleShareMenu articleId={articleId} title={articleTitle} />
      </QueryClientProvider>,
    );

    const trigger = screen.getByRole("button", { name: "Share article" });
    // Radix DropdownMenu opens on pointerDown / keyDown
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
    fireEvent.keyDown(trigger, { key: "Enter" });

    expect(screen.getByText("Preparing short link…")).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /^Copy link$/i })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.queryByRole("menuitem", { name: /Share on/i })).not.toBeInTheDocument();
    expect(writeText).not.toHaveBeenCalled();

    resolveShortUrl({
      shortUrl,
      longUrl: `https://reelcast.therama.dev/article/${articleId}`,
      shortened: true,
    });
    await waitFor(() => {
      expect(screen.getByText("r.therama.dev/aB3x9K7")).toBeInTheDocument();
    });

    const whatsappLink = screen.getByRole("menuitem", { name: /Share on WhatsApp/i });
    expect(whatsappLink).toHaveAttribute(
      "href",
      `https://wa.me/?text=${encodeURIComponent(`${articleTitle}\n${shortUrl}`)}`,
    );
    expect(screen.getByRole("menuitem", { name: /Share on Telegram/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /Share on X/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /Share on Facebook/i })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Instagram/i })).not.toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /Share on Reddit/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("menuitem", { name: /^Copy link$/i }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(shortUrl);
      expect(screen.getByRole("status")).toHaveTextContent("Link copied");
    });

    spy.mockRestore();
  });
});
