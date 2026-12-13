import { Link } from "@tanstack/react-router";

import { DigestSubscribeForm } from "@/components/DigestSubscribeForm";
import { SocialLinks } from "@/components/SocialLinks";

export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-16 border-t bg-card">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-8">
        <DigestSubscribeForm />

        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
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

          <div className="flex flex-wrap items-center gap-4">
            <Link to="/privacy" className="text-sm text-muted-foreground hover:underline">
              Privacy Policy
            </Link>
            <Link to="/terms" className="text-sm text-muted-foreground hover:underline">
              Terms of Service
            </Link>
          </div>

          <SocialLinks />
        </div>
      </div>
    </footer>
  );
}
