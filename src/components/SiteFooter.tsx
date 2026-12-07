import { SocialLinks } from "@/components/SocialLinks";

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

        <SocialLinks />
      </div>
    </footer>
  );
}
