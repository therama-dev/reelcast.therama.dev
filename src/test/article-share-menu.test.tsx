import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ArticleShareMenu, buildShareLinks } from "@/components/ArticleShareMenu";
import * as moviesFunctions from "@/lib/movies.functions";

const articleId = "ba11b504-6abe-4657-b5dd-70ced46c9a64";
const articleTitle = "Pushpa 3 Official OTT Release Date Announced";
const shortUrl = "https://r.therama.dev/aB3x9K7";
const articleUrl = `https://reelcast.therama.dev/article/${articleId}`;
const platforms = ["whatsapp", "telegram", "x", "facebook", "threads", "bluesky", "reddit"] as const;
const platformUrls = {
  whatsapp: "https://r.therama.dev/wa-short",
  telegram: "https://r.therama.dev/tg-short",
  x: "https://r.therama.dev/x-short",
  facebook: "https://r.therama.dev/fb-short",
  threads: "https://r.therama.dev/th-short",
  bluesky: "https://r.therama.dev/bs-short",
  reddit: "https://r.therama.dev/rd-short",
};

describe("buildShareLinks", () => {
  it("builds properly encoded share URLs for all supported platforms", () => {
    const links = buildShareLinks(articleTitle, articleUrl, platformUrls);
    expect(links.map(({ id }) => id)).toEqual(platforms);
    for (const { id, href } of links) expect(decodeURIComponent(href)).toContain(platformUrls[id]);
    for (const { id, href } of buildShareLinks(articleTitle, articleUrl)) {
      expect(decodeURIComponent(href)).toContain(`${articleUrl}?utm_source=${id}&utm_medium=social&utm_campaign=article_share`);
    }

  });
});

describe("ArticleShareMenu", () => {
  it("resolves the shortened URL, shows all share options in the dropdown, and copies the short link", async () => {
    let resolveShortUrl!: (value: {
      shortUrl: string;
      longUrl: string;
      shortened: boolean;
      platformUrls: typeof platformUrls;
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
      platformUrls,
    });
    await waitFor(() => {
      expect(screen.getByText("r.therama.dev/aB3x9K7")).toBeInTheDocument();
    });

    const whatsappLink = screen.getByRole("menuitem", { name: /Share on WhatsApp/i });
    expect(whatsappLink).toHaveAttribute(
      "href",
      `https://wa.me/?text=${encodeURIComponent(`${articleTitle}\n${platformUrls.whatsapp}`)}`,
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
