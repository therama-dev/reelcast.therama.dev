import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { PathLink } from "./PathLink";
import type { Crumb } from "@/lib/seo";

/** Visible breadcrumb trail that mirrors the page's BreadcrumbList JSON-LD. */
export function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-5 text-sm text-muted-foreground">
      <ol className="flex flex-wrap items-center gap-1">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={c.path} className="inline-flex items-center gap-1">
              {last ? (
                <span aria-current="page" className="font-medium text-foreground">
                  {c.name}
                </span>
              ) : (
                <>
                  <PathLink to={c.path} className="hover:text-foreground hover:underline">
                    {c.name}
                  </PathLink>
                  <ChevronRight className="size-3.5" aria-hidden="true" />
                </>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Shown when the backend is unreachable: the page stays up but is not indexed. */
export function PageUnavailable({ title, message }: { title: string; message: string }) {
  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <section className="rounded-lg border bg-card p-6 sm:p-8" aria-live="polite">
        <h1 className="font-display text-2xl font-bold">{title}</h1>
        <p className="mt-2 text-muted-foreground">{message}</p>
        <Link to="/" className="mt-4 inline-block text-sm font-medium text-primary hover:underline">
          Back to Reelcast
        </Link>
      </section>
    </main>
  );
}
