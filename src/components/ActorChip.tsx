import { useState } from "react";
import { Link } from "@tanstack/react-router";
import type { AnnouncementActor } from "@/lib/movies.types";
import { idSlug } from "@/lib/seo";
import { cn } from "@/lib/utils";

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  if (!first) return "?";
  const last = parts[parts.length - 1];
  if (parts.length === 1 || !last) return first.slice(0, 2).toUpperCase();
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}

export function ActorAvatar({
  name,
  profilePath,
  sizeClass = "size-4",
  tmdbSize = "w45",
  textClass = "text-[9px]",
}: {
  name: string;
  profilePath: string | null;
  sizeClass?: string;
  tmdbSize?: "w45" | "w185";
  textClass?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed || !profilePath) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-full bg-primary/15 font-semibold text-primary",
          sizeClass,
          textClass,
        )}
      >
        {initialsOf(name)}
      </span>
    );
  }

  return (
    <img
      src={`https://image.tmdb.org/t/p/${tmdbSize}${profilePath}`}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={cn("shrink-0 rounded-full object-cover", sizeClass)}
    />
  );
}

export function ActorChip({ actor }: { actor: AnnouncementActor }) {
  return (
    <Link
      to="/actor/$tmdbId"
      params={{ tmdbId: idSlug(actor.tmdbId, actor.name) }}
      onClick={(e) => e.stopPropagation()}
      className="relative z-10 inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/40 py-0.5 pl-1 pr-2 text-xs font-medium text-foreground/85 transition-colors hover:border-primary/50 hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ActorAvatar name={actor.name} profilePath={actor.profilePath} />
      <span>{actor.name}</span>
    </Link>
  );
}
