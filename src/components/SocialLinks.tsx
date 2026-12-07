import BrandIcon from "@/components/BrandIcon";
import { TELEGRAM_DIGEST_URL } from "@/components/DigestLink";

export const INSTAGRAM_URL = "https://www.instagram.com/reelcast2026/";
export const FACEBOOK_URL = "https://www.facebook.com/reelcast2026";
export const THREADS_URL = "https://www.threads.net/@reelcast2026";
export const BLUESKY_URL = "https://bsky.app/profile/reelcast2026.bsky.social";

const ICON_BTN_CLS =
  "flex h-9 w-9 items-center justify-center rounded-full border bg-background text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function SocialLinks() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <a
        href={TELEGRAM_DIGEST_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Subscribe to digest on Telegram (opens in new tab)"
        title="Reelcast on Telegram"
        className={ICON_BTN_CLS}
      >
        <BrandIcon brand="telegram" size={16} />
      </a>

      <a
        href={INSTAGRAM_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Reelcast on Instagram (opens in new tab)"
        title="Reelcast on Instagram"
        className={ICON_BTN_CLS}
      >
        <BrandIcon brand="instagram" size={16} />
      </a>

      <a
        href={FACEBOOK_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Reelcast on Facebook (opens in new tab)"
        title="Reelcast on Facebook"
        className={ICON_BTN_CLS}
      >
        <BrandIcon brand="facebook" size={16} />
      </a>

      <a
        href={THREADS_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Reelcast on Threads (opens in new tab)"
        title="Reelcast on Threads"
        className={ICON_BTN_CLS}
      >
        <BrandIcon brand="threads" size={16} />
      </a>

      <a
        href={BLUESKY_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Reelcast on Bluesky (opens in new tab)"
        title="Reelcast on Bluesky"
        className={ICON_BTN_CLS}
      >
        <BrandIcon brand="bluesky" size={16} />
      </a>
    </div>
  );
}
