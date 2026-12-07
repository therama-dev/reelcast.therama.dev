import BrandIcon from "@/components/BrandIcon";
import { cn } from "@/lib/utils";

export const TELEGRAM_DIGEST_URL = "https://t.me/boost/ottandmovies";

interface DigestLinkProps {
  label?: string;
  className?: string;
  iconSize?: number;
}

/** External CTA link to subscribe to the Reelcast Telegram digest. */
export function DigestLink({
  label = "Subscribe to digest",
  className,
  iconSize = 15,
}: DigestLinkProps) {
  return (
    <a
      href={TELEGRAM_DIGEST_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${label} on Telegram (opens in new tab)`}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary/15 px-3 py-1.5 text-sm font-medium text-primary transition-colors hover:bg-primary/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <BrandIcon brand="telegram" size={iconSize} />
      <span>{label}</span>
    </a>
  );
}
