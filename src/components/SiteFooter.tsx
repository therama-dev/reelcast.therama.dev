import BrandIcon from "@/components/BrandIcon";
import { TELEGRAM_DIGEST_URL } from "@/components/DigestLink";

const INSTAGRAM_URL = "https://www.instagram.com/reelcast2026/";
const FACEBOOK_URL = "https://www.facebook.com/profile.php?id=1438138666054869";

export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-16 border-t bg-card">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          © {year} <span className="font-semibold text-foreground">Reelcast</span> from{" "}
          <a
            href="https://therama.dev"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary hover:underline"
          >
            therama
          </a>
        </p>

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

          <span
            aria-label="WhatsApp channel coming soon"
            aria-disabled="true"
            title="WhatsApp channel coming soon"
            className="flex h-9 w-9 cursor-not-allowed items-center justify-center rounded-full border border-dashed text-muted-foreground/60"
          >
            <BrandIcon brand="whatsapp" size={16} />
          </span>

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
      </div>
    </footer>
  );
}
