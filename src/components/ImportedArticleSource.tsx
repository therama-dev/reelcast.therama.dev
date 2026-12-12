import { format, isValid, parseISO } from "date-fns";
import { ExternalLink } from "lucide-react";
import type { Announcement } from "@/lib/movies.types";

export function ImportedArticleSource({ source }: { source: NonNullable<NonNullable<Announcement["editorial"]>["source"]> }) {
  let link: URL;
  try {
    link = new URL(source.url);
  } catch {
    return null;
  }
  if (!["http:", "https:"].includes(link.protocol) || link.username || link.password) return null;
  const published = source.publishedAt ? parseISO(source.publishedAt) : null;
  return (
    <div className="mt-8 space-y-1">
      <a href={link.href} target="_blank" rel="noopener noreferrer"
        className="inline-flex items-center gap-2 rounded-md border px-4 py-2.5 text-sm font-semibold hover:bg-muted">
        Read the source at {source.name}
        <ExternalLink className="size-4" aria-hidden="true" />
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      {published && isValid(published) && <p className="text-xs text-muted-foreground">
        Originally published <time dateTime={source.publishedAt ?? undefined}>{format(published, "d MMM yyyy")}</time>
      </p>}
    </div>
  );
}
