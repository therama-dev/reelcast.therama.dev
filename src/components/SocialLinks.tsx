import BrandIcon, { type BrandName } from "@/components/BrandIcon";

const profiles = [
  { brand: "telegram", name: "Telegram", href: "https://t.me/ottandmovies" },
  { brand: "instagram", name: "Instagram", href: "https://www.instagram.com/reelcast2026/" },
  { brand: "facebook", name: "Facebook", href: "https://www.facebook.com/reelcast2026" },
  { brand: "threads", name: "Threads", href: "https://www.threads.net/@reelcast2026" },
  { brand: "bluesky", name: "Bluesky", href: "https://bsky.app/profile/reelcast.therama.dev" },
  {
    brand: "youtube",
    name: "YouTube",
    href: "https://www.youtube.com/channel/UCh9PApZOA2dbF0853whCN4g",
  },
  { brand: "mastodon", name: "Mastodon", href: "https://mastodon.social/@reelcast" },
] satisfies { brand: BrandName; name: string; href: string }[];

const ICON_BTN_CLS =
  "flex h-9 w-9 items-center justify-center rounded-full border bg-background text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function SocialLinks() {
  return (
    <nav aria-label="Follow Reelcast" className="flex flex-wrap items-center gap-2">
      {profiles.map(({ brand, name, href }) => (
        <a
          key={brand}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Reelcast on ${name} (opens in new tab)`}
          title={`Reelcast on ${name}`}
          className={ICON_BTN_CLS}
        >
          <BrandIcon brand={brand} size={16} />
        </a>
      ))}
    </nav>
  );
}
