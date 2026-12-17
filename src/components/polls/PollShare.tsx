import { useEffect, useState } from "react";
import { Check, Copy, Download, ImageIcon, Share2 } from "lucide-react";
import BrandIcon from "@/components/BrandIcon";
import { buildShareLinks } from "@/components/ArticleShareMenu";
import { Button } from "@/components/ui/button";
import { pollImagePath, type PollImageFormat } from "@/lib/polls";
import { absoluteUrl } from "@/lib/seo";

/** Link sharing for a poll, an award or the hub: system share sheet, social links, copy link. */
export function PollShare({
  path,
  text,
  heading = "Share this poll",
}: {
  path: string;
  text: string;
  heading?: string;
}) {
  const url = absoluteUrl(path);
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(typeof navigator !== "undefined" && !!navigator.share), []);
  const links = buildShareLinks(text, url).filter((link) =>
    ["whatsapp", "x", "facebook", "threads", "reddit"].includes(link.id),
  );

  return (
    <section aria-label={heading} className="mt-6">
      <h2 className="mb-2 text-sm font-semibold">{heading}</h2>
      <div className="flex flex-wrap gap-2">
        {canShare && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => void navigator.share({ title: text, url }).catch(() => undefined)}
          >
            <Share2 className="size-4" aria-hidden="true" /> Share
          </Button>
        )}
        {links.map((link) => (
          <Button key={link.id} variant="outline" size="sm" asChild>
            <a href={link.href} target="_blank" rel="noopener noreferrer">
              <BrandIcon brand={link.brand} className="size-4" size={16} /> {link.label}
            </a>
          </Button>
        ))}
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            void navigator.clipboard
              ?.writeText(url)
              .then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              })
              .catch(() => undefined)
          }
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied ? "Copied" : "Copy link"}
        </Button>
      </div>
    </section>
  );
}

const IMAGE_FORMATS: { format: PollImageFormat; label: string; hint: string }[] = [
  { format: "post", label: "Post image", hint: "4:5, for Instagram and Facebook posts" },
  { format: "story", label: "Story image", hint: "9:16, for Instagram and WhatsApp stories" },
];

// Instagram posts and stories don't turn links into preview cards, so readers share the poll as a
// picture. On phones the system share sheet offers Instagram directly; elsewhere it downloads.
export function PollImageShare({
  name,
  path,
  text,
  alt,
}: {
  /** Image name: a poll id, an award id or "index". */
  name: string;
  path: string;
  text: string;
  alt: string;
}) {
  const [busy, setBusy] = useState<PollImageFormat | null>(null);
  const [error, setError] = useState<string | null>(null);
  const url = absoluteUrl(path);

  async function shareImage(format: PollImageFormat) {
    setBusy(format);
    setError(null);
    try {
      const response = await fetch(pollImagePath(name, format));
      if (!response.ok) throw new Error("image");
      const blob = await response.blob();
      const fileName = `reelcast-${name}-poll-${format}.jpg`;
      const file = new File([blob], fileName, { type: "image/jpeg" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator
          .share({ files: [file], text: `${text} Vote on Reelcast: ${url}` })
          .catch(() => undefined);
      } else {
        const href = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = href;
        a.download = fileName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(href), 5_000);
      }
    } catch {
      setError("The image couldn't be made just now. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-label="Share as an image" className="mt-6 rounded-xl border bg-card p-3 sm:p-4">
      <div className="flex gap-4">
        <img
          src={pollImagePath(name, "post")}
          alt={alt}
          width={1080}
          height={1350}
          loading="lazy"
          className="hidden w-28 shrink-0 rounded-md border sm:block"
        />
        <div className="min-w-0">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <ImageIcon className="size-4" aria-hidden="true" /> Share as an image
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            For Instagram and other apps that don't show link previews. The image shows the
            question, the posters and the poll address.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {IMAGE_FORMATS.map(({ format, label, hint }) => (
              <Button
                key={format}
                variant="outline"
                size="sm"
                title={hint}
                disabled={busy !== null}
                onClick={() => void shareImage(format)}
              >
                <Download className="size-4" aria-hidden="true" />
                {busy === format ? "Preparing…" : label}
              </Button>
            ))}
          </div>
          {error && (
            <p role="alert" className="mt-2 text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * After a vote: share a picture of the vote as it stands with the poll's short link. On phones the
 * system share sheet sends both; elsewhere the picture downloads and the text and link are copied.
 */
export function PollResultsShare({
  pollId,
  path,
  question,
  total,
}: {
  pollId: string;
  /** The short link path, "/p/{code}". */
  path: string;
  question: string;
  /** Votes so far: a new count asks for a fresh snapshot. */
  total: number;
}) {
  const url = absoluteUrl(path);
  const text = `${question} Here's how Reelcast readers are voting. Cast yours: ${url}`;
  const [busy, setBusy] = useState<PollImageFormat | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const links = buildShareLinks(text, url).filter((link) =>
    ["whatsapp", "x", "facebook", "threads", "reddit"].includes(link.id),
  );

  async function share(format: PollImageFormat) {
    setBusy(format);
    setNote(null);
    try {
      const response = await fetch(pollImagePath(pollId, format, { version: total }));
      if (!response.ok) throw new Error("image");
      const blob = await response.blob();
      const file = new File([blob], `reelcast-${pollId}-results.jpg`, { type: "image/jpeg" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text }).catch(() => undefined);
        return;
      }
      const href = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = href;
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(href), 5_000);
      await navigator.clipboard?.writeText(text).catch(() => undefined);
      setNote("The picture downloaded, and the caption with the link is copied.");
    } catch {
      setNote("The picture couldn't be made just now. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-label="Share the results" className="mt-6 rounded-xl border bg-card p-3 sm:p-4">
      <div className="flex gap-4">
        <img
          src={pollImagePath(pollId, "post", { version: total })}
          alt={`${question} How Reelcast readers are voting so far`}
          width={1080}
          height={1350}
          loading="lazy"
          className="hidden w-28 shrink-0 rounded-md border sm:block"
        />
        <div className="min-w-0">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <Share2 className="size-4" aria-hidden="true" /> Share the results
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Sends a picture of the vote as it stands, with a short link to this poll:{" "}
            <span className="font-medium text-foreground">{url.replace(/^https?:\/\//, "")}</span>
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" disabled={busy !== null} onClick={() => void share("post")}>
              <Share2 className="size-4" aria-hidden="true" />
              {busy === "post" ? "Preparing…" : "Share results"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              title="9:16, for Instagram and WhatsApp stories"
              disabled={busy !== null}
              onClick={() => void share("story")}
            >
              <Download className="size-4" aria-hidden="true" />
              {busy === "story" ? "Preparing…" : "Story image"}
            </Button>
            {links.map((link) => (
              <Button key={link.id} variant="outline" size="sm" asChild>
                <a href={link.href} target="_blank" rel="noopener noreferrer">
                  <BrandIcon brand={link.brand} className="size-4" size={16} /> {link.label}
                </a>
              </Button>
            ))}
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                void navigator.clipboard
                  ?.writeText(url)
                  .then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  })
                  .catch(() => undefined)
              }
            >
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? "Copied" : "Copy short link"}
            </Button>
          </div>
          {note && (
            <p role="status" className="mt-2 text-sm text-muted-foreground">
              {note}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
