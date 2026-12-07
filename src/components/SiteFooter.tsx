import { useQuery } from "@tanstack/react-query";
import BrandIcon, { type BrandName } from "@/components/BrandIcon";
import { DigestLink } from "@/components/DigestLink";
import { FALLBACK_SOCIAL_LINKS, getSocialLinks } from "@/lib/social.functions";

// Same footer as apps.therama.dev (src/pages/Portfolio.tsx), in this site's theme colours.
const PROFILE = { name: "Rama Subba Reddy, therama.dev", website: "https://therama.dev" };

const SOCIAL_BRANDS: Record<string, BrandName> = {
  github: "github",
  twitter: "twitter",
  x: "twitter",
  linkedin: "linkedin",
  facebook: "facebook",
  instagram: "instagram",
  youtube: "youtube",
  npm: "npm",
};

export function SiteFooter() {
  const { data: links = FALLBACK_SOCIAL_LINKS } = useQuery({
    queryKey: ["social-links"],
    queryFn: () => getSocialLinks(),
    staleTime: 1000 * 60 * 60,
  });

  return (
    <footer className="mt-16 border-t bg-card">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-foreground">{PROFILE.name}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Built and maintained by{" "}
            <a href={PROFILE.website} className="text-primary hover:underline">
              therama.dev
            </a>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <DigestLink label="Subscribe to digest" />
          <ul className="flex items-center gap-2" aria-label="therama.dev on social media">
            {links.map((link) => {
              const brand = SOCIAL_BRANDS[link.platform.toLowerCase()];
              if (!brand) return null;
              return (
                <li key={link.url}>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer me"
                    aria-label={`${link.label} (opens in new tab)`}
                    title={link.label}
                    className="flex h-10 w-10 items-center justify-center rounded-lg border bg-background text-muted-foreground transition-colors duration-200 hover:border-foreground/30 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <BrandIcon brand={brand} size={17} />
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </footer>
  );
}
