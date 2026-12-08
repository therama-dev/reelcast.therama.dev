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

export function buildShareLinks(title: string, url: string): SharePlatformLink[] {
  const headlineAndUrl = `${title}\n${url}`;
  return [
    {
      id: "whatsapp",
      label: "WhatsApp",
      brand: "whatsapp",
      href: `https://wa.me/?text=${encodeURIComponent(headlineAndUrl)}`,
    },
    {
      id: "telegram",
      label: "Telegram",
      brand: "telegram",
      href: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`,
    },
    {
      id: "x",
      label: "X",
      brand: "twitter",
      href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`,
    },
    {
      id: "facebook",
      label: "Facebook",
      brand: "facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}&quote=${encodeURIComponent(title)}`,
    },
    {
      id: "threads",
      label: "Threads",
      brand: "threads",
      href: `https://www.threads.net/intent/post?text=${encodeURIComponent(headlineAndUrl)}`,
    },
    {
      id: "bluesky",
      label: "Bluesky",
      brand: "bluesky",
      href: `https://bsky.app/intent/compose?text=${encodeURIComponent(`${title} ${url}`)}`,
    },
    {
      id: "reddit",
      label: "Reddit",
      brand: "reddit",
      href: `https://www.reddit.com/submit?url=${encodeURIComponent(url)}&title=${encodeURIComponent(title)}`,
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
  const fallbackUrl = `https://reelcast.therama.dev/article/${articleId}`;
  const { data: shortResult, isPending } = useQuery(announcementShortUrlQuery(articleId));
  const shareUrl = shortResult?.shortUrl || fallbackUrl;
  const shareLinks = buildShareLinks(title, shareUrl);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [canNativeShare, setCanNativeShare] = useState(false);

  useEffect(() => {
    setCanNativeShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 2500);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(shareUrl);
    setFeedback(ok ? "Link copied" : "Copy failed");
  };

  const handleInstagramShare = async () => {
    await copyTextToClipboard(shareUrl);
    setFeedback("Link copied for Instagram");
    window.open("https://www.instagram.com/", "_blank", "noopener,noreferrer");
  };

  const handleNativeShare = async () => {
    if (typeof navigator === "undefined" || typeof navigator.share !== "function") return;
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

      <DropdownMenu>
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
              {isPending && !shortResult ? "Preparing short link…" : formatDisplayUrl(shareUrl)}
            </span>
          </DropdownMenuLabel>

          <DropdownMenuSeparator />

          <DropdownMenuItem onSelect={() => void handleCopy()}>
            {feedback === "Link copied" ? <Check className="text-primary" /> : <Copy />}
            <span>Copy link</span>
          </DropdownMenuItem>

          {canNativeShare && (
            <DropdownMenuItem onSelect={() => void handleNativeShare()}>
              <Share2 />
              <span>More share options…</span>
            </DropdownMenuItem>
          )}

          <DropdownMenuSeparator />

          {shareLinks.map((item) => (
            <DropdownMenuItem key={item.id} asChild>
              <a href={item.href} target="_blank" rel="noopener noreferrer">
                <BrandIcon brand={item.brand} size={16} />
                <span className="flex-1">Share on {item.label}</span>
                <ExternalLink className="size-3 opacity-45" />
              </a>
            </DropdownMenuItem>
          ))}

          <DropdownMenuItem onSelect={() => void handleInstagramShare()}>
            <BrandIcon brand="instagram" size={16} />
            <span className="flex-1">Share on Instagram</span>
            <ExternalLink className="size-3 opacity-45" />
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
