import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, useState, type KeyboardEvent, type TouchEvent } from "react";
import { OriginalBadge } from "@/components/OriginalBadge";
import type { EditorialMedia } from "@/lib/movies.types";
import { cn } from "@/lib/utils";

/** Image carousel for an editorial article: arrows, dots, left and right keys, and swipe on touch screens. */
export function ArticleGallery({
  media,
  title,
  original,
}: {
  media: EditorialMedia[];
  title: string;
  original?: boolean;
}) {
  const [index, setIndex] = useState(0);
  const touchX = useRef<number | null>(null);
  if (media.length === 0) return null;
  const count = media.length;
  const current = media[Math.min(index, count - 1)]!;
  const go = (next: number) => setIndex(((next % count) + count) % count);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      go(index - 1);
    }
    if (e.key === "ArrowRight") {
      e.preventDefault();
      go(index + 1);
    }
  };
  const onTouchStart = (e: TouchEvent) => {
    touchX.current = e.touches[0]?.clientX ?? null;
  };
  const onTouchEnd = (e: TouchEvent) => {
    const start = touchX.current;
    const end = e.changedTouches[0]?.clientX;
    touchX.current = null;
    if (start === null || end === undefined || Math.abs(end - start) < 40) return;
    go(end < start ? index + 1 : index - 1);
  };

  return (
    <figure
      className="mt-6"
      aria-roledescription={count > 1 ? "carousel" : undefined}
      aria-label={count > 1 ? `Images for ${title}` : undefined}
    >
      <div
        className="relative overflow-hidden rounded-lg bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        tabIndex={count > 1 ? 0 : undefined}
        onKeyDown={count > 1 ? onKeyDown : undefined}
        onTouchStart={count > 1 ? onTouchStart : undefined}
        onTouchEnd={count > 1 ? onTouchEnd : undefined}
      >
        <img
          key={current.url}
          src={current.url}
          alt={current.alt}
          width={current.width ?? undefined}
          height={current.height ?? undefined}
          className="aspect-video w-full object-cover"
          loading={index === 0 ? "eager" : "lazy"}
        />
        {original && <OriginalBadge />}
        {count > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous image"
              onClick={() => go(index - 1)}
              className="absolute left-2 top-1/2 flex h-10 w-8 -translate-y-1/2 items-center justify-center rounded-md bg-black/55 text-white hover:bg-black/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              aria-label="Next image"
              onClick={() => go(index + 1)}
              className="absolute right-2 top-1/2 flex h-10 w-8 -translate-y-1/2 items-center justify-center rounded-md bg-black/55 text-white hover:bg-black/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ChevronRight className="size-5" />
            </button>
            <span
              className="pointer-events-none absolute bottom-2 right-3 rounded bg-black/55 px-1.5 text-[11px] tabular-nums text-white"
              aria-live="polite"
            >
              {index + 1} / {count}
            </span>
          </>
        )}
      </div>
      {(current.credit || count > 1) && (
        <figcaption className="mt-2 flex items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>{current.credit ? `Image: ${current.credit}` : ""}</span>
          {count > 1 && (
            <span className="flex gap-1.5">
              {media.map((m, i) => (
                <button
                  key={m.url}
                  type="button"
                  aria-label={`Show image ${i + 1}`}
                  aria-pressed={i === index}
                  onClick={() => go(i)}
                  className="flex h-4 items-center rounded-full px-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span
                    className={cn(
                      "h-1.5 rounded-full bg-foreground/70 transition-all",
                      i === index ? "w-4" : "w-1.5 opacity-50",
                    )}
                  />
                </button>
              ))}
            </span>
          )}
        </figcaption>
      )}
    </figure>
  );
}
