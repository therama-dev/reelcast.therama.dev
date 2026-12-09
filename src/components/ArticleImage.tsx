import { useEffect, useRef, useState } from "react";
import { ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";

function resolveImageUrl(src: string | null | undefined, sourceUrl: string): string | null {
  const value = src?.trim();
  if (!value) return null;
  try {
    const url = new URL(value, sourceUrl);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

export function ArticleImage({
  src,
  fallbackSrc,
  imageSource,
  sourceUrl,
  title,
  className,
  priority = false,
  fit = "cover",
}: {
  src: string | null | undefined;
  fallbackSrc?: string | null | undefined;
  imageSource?: string | null | undefined;
  sourceUrl: string;
  title: string;
  className?: string;
  priority?: boolean;
  fit?: "cover" | "contain";
}) {
  const primaryUrl = resolveImageUrl(src, sourceUrl);
  const secondaryUrl = resolveImageUrl(fallbackSrc, sourceUrl);
  const [primaryFailed, setPrimaryFailed] = useState(false);
  const [secondaryFailed, setSecondaryFailed] = useState(false);
  const imageRef = useRef<HTMLImageElement>(null);

  const activeUrl = !primaryFailed && primaryUrl ? primaryUrl : !secondaryFailed && secondaryUrl ? secondaryUrl : null;

  useEffect(() => {
    setPrimaryFailed(false);
    setSecondaryFailed(false);
  }, [primaryUrl, secondaryUrl]);

  useEffect(() => {
    const image = imageRef.current;
    if (image && image.complete && image.naturalWidth === 0) {
      if (!primaryFailed && primaryUrl) setPrimaryFailed(true);
      else setSecondaryFailed(true);
    }
  }, [activeUrl, primaryFailed, primaryUrl]);

  const frameClass = cn(
    "flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-linear-to-br from-secondary to-muted",
    className,
  );

  if (!activeUrl) {
    return (
      <div className={frameClass} role="img" aria-label={`No image available for ${title}`}>
        <ImageOff className="size-6 text-muted-foreground/60" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className={frameClass}>
      <img
        ref={imageRef}
        src={activeUrl}
        alt={title}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        referrerPolicy="strict-origin-when-cross-origin"
        onError={() => {
          if (!primaryFailed && primaryUrl && activeUrl === primaryUrl) setPrimaryFailed(true);
          else setSecondaryFailed(true);
        }}
        className={cn("size-full", fit === "contain" ? "object-contain" : "object-cover", imageSource === "tmdb_person" && "object-top")}
      />
    </div>
  );
}
