import BrandIcon from "@/components/BrandIcon";
import { TELEGRAM_DIGEST_URL } from "@/components/DigestLink";

export const WHATSAPP_URL = "https://whatsapp.com/channel/0029VbE3nQgKLaHo8OptkF2H";
export const INSTAGRAM_URL = "https://www.instagram.com/reelcast2026/";
export const FACEBOOK_URL = "https://www.facebook.com/reelcast2026";

export function SocialLinks() {
  return (
    <div className="flex items-center gap-2.5">
      <a
        href={TELEGRAM_DIGEST_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Subscribe to digest on Telegram (opens in new tab)"
        title="Reelcast on Telegram"
        className="flex h-9 w-9 items-center justify-center rounded-full border bg-background text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <BrandIcon brand="telegram" size={16} />
      </a>

      <a
        href={WHATSAPP_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Reelcast on WhatsApp (opens in new tab)"
        title="Reelcast on WhatsApp"
        className="flex h-9 w-9 items-center justify-center rounded-full border bg-background text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <BrandIcon brand="whatsapp" size={16} />
      </a>

      <a
        href={INSTAGRAM_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Reelcast on Instagram (opens in new tab)"
        title="Reelcast on Instagram"
        className="flex h-9 w-9 items-center justify-center rounded-full border bg-background text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <BrandIcon brand="instagram" size={16} />
      </a>

      <a
        href={FACEBOOK_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Reelcast on Facebook (opens in new tab)"
        title="Reelcast on Facebook"
        className="flex h-9 w-9 items-center justify-center rounded-full border bg-background text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <BrandIcon brand="facebook" size={16} />
      </a>
    </div>
  );
}
