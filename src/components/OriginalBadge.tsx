import { cn } from "@/lib/utils";

/**
 * Marks an article ReelCast wrote itself. Sits in the top-left corner of the article's image.
 * Public label only: never show internal names for these articles.
 */
export function OriginalBadge({
  className,
  overlay = true,
}: {
  className?: string;
  overlay?: boolean;
}) {
  return (
    <span
      data-testid="original-badge"
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide",
        overlay
          ? "pointer-events-none absolute left-2 top-2 z-[1] bg-amber-400 text-amber-950 shadow-sm"
          : "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100",
        className,
      )}
    >
      ReelCast Original
    </span>
  );
}
