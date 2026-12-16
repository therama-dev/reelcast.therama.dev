import { Link } from "@tanstack/react-router";
import { Clapperboard, Search } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";

const linkCls =
  "shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground";
const activeCls = "bg-secondary text-foreground";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Link to="/" className="flex items-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-primary text-primary-foreground">
            <Clapperboard className="size-5" />
          </span>
          <span className="font-display text-xl font-bold tracking-tight">Reelcast</span>
        </Link>
        <form
          action="/search"
          method="get"
          role="search"
          className="order-3 w-full md:order-none md:mx-auto md:max-w-sm md:flex-1"
        >
          <label htmlFor="site-search" className="sr-only">
            Search articles
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              id="site-search"
              type="search"
              name="q"
              placeholder="Search articles…"
              className="h-10 w-full rounded-full border border-input bg-card pl-9 pr-4 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        </form>
        <nav className="order-2 flex w-full items-center justify-center-safe gap-1 overflow-x-auto md:order-none md:w-auto">
          <Link
            to="/"
            className={linkCls}
            activeProps={{ className: activeCls }}
            activeOptions={{ exact: true, includeSearch: false }}
          >
            Articles
          </Link>
          <Link to="/originals" className={linkCls} activeProps={{ className: activeCls }}>
            Originals
          </Link>
          <Link to="/now-showing" className={linkCls} activeProps={{ className: activeCls }}>
            Now showing
          </Link>
          <Link to="/calendar" className={linkCls} activeProps={{ className: activeCls }}>
            Theatre calendar
          </Link>
          <Link to="/ott" className={linkCls} activeProps={{ className: activeCls }}>
            OTT releases
          </Link>
          <Link to="/box-office" className={linkCls} activeProps={{ className: activeCls }}>
            Box Office
          </Link>
          <Link to="/oscars" className={linkCls} activeProps={{ className: activeCls }}>
            Oscars
          </Link>
          <Link to="/polls" className={linkCls} activeProps={{ className: activeCls }}>
            Polls
          </Link>
          <Link to="/golden-globes" className={linkCls} activeProps={{ className: activeCls }}>
            Golden Globes
          </Link>
          <Link to="/stats" className={linkCls} activeProps={{ className: activeCls }}>
            Stats
          </Link>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
