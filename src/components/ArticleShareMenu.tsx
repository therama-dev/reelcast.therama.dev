import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronDown, Copy, ExternalLink, Share2 } from "lucide-react";
import BrandIcon, { type BrandName } from "@/components/BrandIcon";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { announcementShortUrlQuery } from "@/lib/queries";

export interface SharePlatformLink {
  id: "whatsapp" | "telegram" | "x" | "facebook" | "threads" | "bluesky" | "reddit";
  label: string;
  brand: BrandName;
  href: string;
}

export function buildShareLinks(
  title: string,
  articleUrl: string,
  platformUrls: Partial<Record<SharePlatformLink["id"], string>> = {},
): SharePlatformLink[] {
  const urlFor = (platform: SharePlatformLink["id"]) => {
    if (platformUrls[platform]) return platformUrls[platform];
    const url = new URL(articleUrl);
    url.searchParams.set("utm_source", platform);
    url.searchParams.set("utm_medium", "social");
    url.searchParams.set("utm_campaign", "article_share");
    return url.href;
  };
  return [
    {
      id: "whatsapp",
      label: "WhatsApp",
      brand: "whatsapp",
      href: `https://wa.me/?text=${encodeURIComponent(`${title}\n${urlFor("whatsapp")}`)}`,
    },
    {
      id: "telegram",
      label: "Telegram",
      brand: "telegram",
      href: `https://t.me/share/url?url=${encodeURIComponent(urlFor("telegram"))}&text=${encodeURIComponent(title)}`,
    },
    {
      id: "x",
      label: "X",
      brand: "twitter",
      href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(urlFor("x"))}`,
    },
    {
      id: "facebook",
      label: "Facebook",
      brand: "facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(urlFor("facebook"))}&quote=${encodeURIComponent(title)}`,
    },
    {
      id: "threads",
      label: "Threads",
      brand: "threads",
      href: `https://www.threads.net/intent/post?text=${encodeURIComponent(`${title}\n${urlFor("threads")}`)}`,
    },
    {
      id: "bluesky",
      label: "Bluesky",
      brand: "bluesky",
      href: `https://bsky.app/intent/compose?text=${encodeURIComponent(`${title} ${urlFor("bluesky")}`)}`,
    },
    {
      id: "reddit",
      label: "Reddit",
      brand: "reddit",
      href: `https://www.reddit.com/submit?url=${encodeURIComponent(urlFor("reddit"))}&title=${encodeURIComponent(title)}`,
    },
  ];
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below.
  }

  if (typeof document === "undefined") return false;
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function formatDisplayUrl(url: string): string {
  return url.replace(/^https?:\/\//i, "");
}

interface ArticleShareMenuProps {
  articleId: string;
  title: string;
  summary?: string | null;
}

export function ArticleShareMenu({ articleId, title, summary }: ArticleShareMenuProps) {
  const [open, setOpen] = useState(false);
  const fallbackUrl = `https://reelcast.therama.dev/article/${articleId}`;
  const { data: shortResult, isPending } = useQuery({ ...announcementShortUrlQuery(articleId), enabled: open });
  const shareUrl = shortResult?.shortUrl || (isPending ? null : fallbackUrl);
  const shareLinks = shareUrl ? buildShareLinks(title, fallbackUrl, shortResult?.platformUrls) : [];

  const [feedback, setFeedback] = useState<string | null>(null);
  const [canNativeShare, setCanNativeShare] = useState(false);

  useEffect(() => {
    setCanNativeShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 4000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const handleCopy = async () => {
    if (!shareUrl) return;
    const ok = await copyTextToClipboard(shareUrl);
    setFeedback(ok ? "Link copied" : "Copy failed");
  };

  const handleNativeShare = async () => {
    if (!shareUrl || typeof navigator === "undefined" || typeof navigator.share !== "function")
      return;
    try {
      await navigator.share({
        title,
        text: summary || title,
        url: shareUrl,
      });
    } catch {
      // User cancelled or share sheet dismissed; no error feedback needed.
    }
  };

  return (
    <div className="inline-flex items-center gap-2">
      {feedback && (
        <span
          role="status"
          aria-live="polite"
          className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground"
        >
          <Check className="size-3 text-primary" />
          {feedback}
        </span>
      )}

      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" size="sm" aria-label="Share article">
            <Share2 className="size-3.5" />
            Share
            <ChevronDown className="size-3 opacity-60" />
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel className="flex flex-col gap-0.5 font-normal">
            <span className="text-xs font-semibold text-foreground">Share article</span>
            <span className="truncate font-mono text-[11px] text-muted-foreground">
              {shareUrl ? formatDisplayUrl(shareUrl) : "Preparing short link…"}
            </span>
          </DropdownMenuLabel>

          <DropdownMenuSeparator />

          <DropdownMenuItem disabled={!shareUrl} onSelect={() => void handleCopy()}>
            {feedback === "Link copied" ? <Check className="text-primary" /> : <Copy />}
            <span>Copy link</span>
          </DropdownMenuItem>

          {canNativeShare && (
            <DropdownMenuItem disabled={!shareUrl} onSelect={() => void handleNativeShare()}>
              <Share2 />
              <span>More share options…</span>
            </DropdownMenuItem>
          )}

          {shareLinks.length > 0 && <DropdownMenuSeparator />}

          {shareLinks.map((item) => (
            <DropdownMenuItem key={item.id} asChild>
              <a href={item.href} target="_blank" rel="noopener noreferrer">
                <BrandIcon brand={item.brand} size={16} />
                <span className="flex-1">Share on {item.label}</span>
                <ExternalLink className="size-3 opacity-45" />
              </a>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
