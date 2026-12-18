import { Outlet } from "@tanstack/react-router";
import {
  Activity,
  Sparkles,
  Search,
  Gauge,
  Mail,
  ScrollText,
  ListChecks,
  ArrowRight,
  BarChart3,
  ChartNoAxesCombined,
  CircuitBoard,
  Clapperboard,
  Library,
  Film,
  SlidersHorizontal,
  Database,
  MemoryStick,
  History,
  House,
  LayoutDashboard,
  LogOut,
  Menu,
  GitCompare,
  MessagesSquare,
  Network,
  Newspaper,
  PenLine,
  Rss,
  Send,
  Star,
  Users,
  Video,
} from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { AdminLink } from "./AdminLink";
import { useAdminSession } from "./AdminSession";
import { FailedDeliveries } from "./FailedDeliveries";

const navLink =
  "flex min-h-10 items-center gap-3 rounded-md px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-secondary aria-[current=page]:text-secondary-foreground";

function AdminNavigation({ mobile = false }: { mobile?: boolean }) {
  const overview = (
    <AdminLink to="/v2" activeOptions={{ exact: true }} className={navLink}>
      <LayoutDashboard aria-hidden="true" className="size-4" /> Overview
    </AdminLink>
  );
  const publishing = (
    <AdminLink to="/v2/editorial/publishing" activeOptions={{ exact: true }} className={navLink}>
      <PenLine aria-hidden="true" className="size-4" /> Publishing
    </AdminLink>
  );
  const originals = (
    <AdminLink to="/v2/editorial/originals" activeOptions={{ exact: true, includeSearch: false }} className={navLink}>
      <Sparkles aria-hidden="true" className="size-4" /> Originals
    </AdminLink>
  );
  const imports = (
    <AdminLink
      to="/v2/editorial/imports"
      activeOptions={{ exact: true, includeSearch: false }}
      className={navLink}
    >
      <Search aria-hidden="true" className="size-4" /> Import Articles
    </AdminLink>
  );
  const videos = (
    <AdminLink to="/v2/editorial/videos" activeOptions={{ exact: true }} className={navLink}>
      <Video aria-hidden="true" className="size-4" /> Videos
    </AdminLink>
  );
  const studio = (
    <AdminLink to="/v2/editorial/studio" activeOptions={{ exact: true }} className={navLink}>
      <Clapperboard aria-hidden="true" className="size-4" /> Video Studio
    </AdminLink>
  );
  const studioProjectsLink = (
    <AdminLink to="/v2/studio" activeOptions={{ exact: true }} className={navLink}>
      <Film aria-hidden="true" className="size-4" /> Projects
    </AdminLink>
  );
  const studioDefaultsLink = (
    <AdminLink to="/v2/studio/defaults" activeOptions={{ exact: true }} className={navLink}>
      <SlidersHorizontal aria-hidden="true" className="size-4" /> Defaults
    </AdminLink>
  );
  const studioVideosLink = (
    <AdminLink to="/v2/studio/videos" activeOptions={{ exact: true }} className={navLink}>
      <Library aria-hidden="true" className="size-4" /> Saved videos
    </AdminLink>
  );
  const homepage = (
    <AdminLink to="/v2/editorial/homepage" activeOptions={{ exact: true }} className={navLink}>
      <House aria-hidden="true" className="size-4" /> Homepage
    </AdminLink>
  );
  const featured = (
    <AdminLink to="/v2/editorial/featured" activeOptions={{ exact: true }} className={navLink}>
      <Star aria-hidden="true" className="size-4" /> Featured
    </AdminLink>
  );
  const autoPost = (
    <AdminLink to="/v2/editorial/auto-post" activeOptions={{ exact: true }} className={navLink}>
      <Send aria-hidden="true" className="size-4" /> Auto-Post
    </AdminLink>
  );
  const audience = (
    <AdminLink
      to="/v2/analytics/audience"
      activeOptions={{ exact: true, includeSearch: false }}
      className={navLink}
    >
      <ChartNoAxesCombined aria-hidden="true" className="size-4" /> Audience
    </AdminLink>
  );
  const content = (
    <AdminLink
      to="/v2/analytics/content"
      activeOptions={{ exact: true, includeSearch: false }}
      className={navLink}
    >
      <Newspaper aria-hidden="true" className="size-4" /> Content &amp; Reach
    </AdminLink>
  );
  const social = (
    <AdminLink
      to="/v2/analytics/social"
      activeOptions={{ exact: true, includeSearch: false }}
      className={navLink}
    >
      <MessagesSquare aria-hidden="true" className="size-4" /> Social
    </AdminLink>
  );
  const socialPerformance = (
    <AdminLink
      to="/v2/analytics/social/performance"
      activeOptions={{ exact: true, includeSearch: false }}
      className={navLink}
    >
      <ChartNoAxesCombined aria-hidden="true" className="size-4" /> Post performance
    </AdminLink>
  );
  const digest = (
    <AdminLink to="/v2/analytics/digest" activeOptions={{ exact: true }} className={navLink}>
      <Mail aria-hidden="true" className="size-4" /> Digest subscribers
    </AdminLink>
  );
  const operations = (
    <AdminLink
      to="/v2/operations"
      activeOptions={{ exact: true, includeSearch: false }}
      className={navLink}
    >
      <Activity aria-hidden="true" className="size-4" /> Run &amp; delivery history
    </AdminLink>
  );
  const incidents = (
    <AdminLink to="/v2/operations/incidents" activeOptions={{ exact: true }} className={navLink}>
      <Search aria-hidden="true" className="size-4" /> Incidents
    </AdminLink>
  );
  const sources = (
    <AdminLink
      to="/v2/operations/sources"
      activeOptions={{ includeSearch: false }}
      className={navLink}
    >
      <Rss aria-hidden="true" className="size-4" /> Sources &amp; RSS
    </AdminLink>
  );
  const aiReliability = (
    <AdminLink
      to="/v2/operations/ai-reliability"
      activeOptions={{ includeSearch: false }}
      className={navLink}
    >
      <CircuitBoard aria-hidden="true" className="size-4" /> AI Reliability
    </AdminLink>
  );
  const tmdbMatching = (
    <AdminLink
      to="/v2/operations/tmdb-matching"
      activeOptions={{ includeSearch: false }}
      className={navLink}
    >
      <GitCompare aria-hidden="true" className="size-4" /> TMDB Matching
    </AdminLink>
  );
  const actorReview = (
    <AdminLink
      to="/v2/operations/actor-review"
      activeOptions={{ includeSearch: false }}
      className={navLink}
    >
      <Users aria-hidden="true" className="size-4" /> Actor Review
    </AdminLink>
  );
  const catalogCoverage = (
    <AdminLink
      to="/v2/catalog/coverage"
      activeOptions={{ includeSearch: false }}
      className={navLink}
    >
      <ListChecks aria-hidden="true" className="size-4 shrink-0" /> Ratings &amp; Catalog Coverage
    </AdminLink>
  );
  const connectivity = (
    <AdminLink to="/v2/system/connectivity" activeOptions={{ exact: true }} className={navLink}>
      <Network aria-hidden="true" className="size-4" /> Connectivity
    </AdminLink>
  );
  const diagnostics = (
    <AdminLink to="/v2/system/diagnostics" activeOptions={{ exact: true }} className={navLink}>
      <Gauge aria-hidden="true" className="size-4 shrink-0" /> Performance &amp; Cache
    </AdminLink>
  );
  const adminAudit = (
    <AdminLink to="/v2/system/audit" activeOptions={{ exact: true }} className={navLink}>
      <ScrollText aria-hidden="true" className="size-4 shrink-0" /> Admin Audit Log
    </AdminLink>
  );
  const apiInsights = (
    <AdminLink to="/v2/system/api-insights" activeOptions={{ exact: true }} className={navLink}>
      <BarChart3 aria-hidden="true" className="size-4 shrink-0" /> API Insights
    </AdminLink>
  );
  const dbInsights = (
    <AdminLink to="/v2/system/db-insights" activeOptions={{ exact: true }} className={navLink}>
      <Database aria-hidden="true" className="size-4 shrink-0" /> DB Insights
    </AdminLink>
  );
  const redisInsights = (
    <AdminLink to="/v2/system/redis-insights" activeOptions={{ exact: true }} className={navLink}>
      <MemoryStick aria-hidden="true" className="size-4 shrink-0" /> Redis Insights
    </AdminLink>
  );
  const qualityHub = (
    <AdminLink to="/v2/system/quality" activeOptions={{ exact: false }} className={navLink}>
      <ListChecks aria-hidden="true" className="size-4 shrink-0" /> Quality Hub
    </AdminLink>
  );
  const subscriptions = (
    <AdminLink to="/v2/system/subscriptions" activeOptions={{ exact: true }} className={navLink}>
      <Mail aria-hidden="true" className="size-4 shrink-0" /> Subscriptions
    </AdminLink>
  );
  const legacy = (
    <AdminLink to="/legacy" className={navLink}>
      <History aria-hidden="true" className="size-4" /> Legacy admin
    </AdminLink>
  );

  return (
    <nav aria-label="Admin navigation" className="flex h-full flex-col gap-2">
      {mobile ? <SheetClose asChild>{overview}</SheetClose> : overview}
      <div className="mt-3">
        <p className="px-3 pb-1.5 text-xs font-medium text-muted-foreground">Studio</p>
        {mobile ? <SheetClose asChild>{studioProjectsLink}</SheetClose> : studioProjectsLink}
        {mobile ? <SheetClose asChild>{studioVideosLink}</SheetClose> : studioVideosLink}
        {mobile ? <SheetClose asChild>{studioDefaultsLink}</SheetClose> : studioDefaultsLink}
      </div>
      <div className="mt-3">
        <p className="px-3 pb-1.5 text-xs font-medium text-muted-foreground">Editorial</p>
        {mobile ? <SheetClose asChild>{publishing}</SheetClose> : publishing}
        {mobile ? <SheetClose asChild>{originals}</SheetClose> : originals}
        {mobile ? <SheetClose asChild>{imports}</SheetClose> : imports}
        {mobile ? <SheetClose asChild>{videos}</SheetClose> : videos}
        {mobile ? <SheetClose asChild>{studio}</SheetClose> : studio}
        {mobile ? <SheetClose asChild>{homepage}</SheetClose> : homepage}
        {mobile ? <SheetClose asChild>{featured}</SheetClose> : featured}
        {mobile ? <SheetClose asChild>{autoPost}</SheetClose> : autoPost}
      </div>
      <div className="mt-3">
        <p className="px-3 pb-1.5 text-xs font-medium text-muted-foreground">Analytics</p>
        {mobile ? <SheetClose asChild>{audience}</SheetClose> : audience}
        {mobile ? <SheetClose asChild>{content}</SheetClose> : content}
        {mobile ? <SheetClose asChild>{social}</SheetClose> : social}
        {mobile ? <SheetClose asChild>{socialPerformance}</SheetClose> : socialPerformance}
        {mobile ? <SheetClose asChild>{digest}</SheetClose> : digest}
      </div>
      <div className="mt-3">
        <p className="px-3 pb-1.5 text-xs font-medium text-muted-foreground">Operations</p>
        {mobile ? <SheetClose asChild>{operations}</SheetClose> : operations}
        {mobile ? <SheetClose asChild>{incidents}</SheetClose> : incidents}
        {mobile ? <SheetClose asChild>{sources}</SheetClose> : sources}
        {mobile ? <SheetClose asChild>{aiReliability}</SheetClose> : aiReliability}
        {mobile ? <SheetClose asChild>{tmdbMatching}</SheetClose> : tmdbMatching}
        {mobile ? <SheetClose asChild>{actorReview}</SheetClose> : actorReview}
      </div>
      <div className="mt-3">
        <p className="px-3 pb-1.5 text-xs font-medium text-muted-foreground">Catalog</p>
        {mobile ? <SheetClose asChild>{catalogCoverage}</SheetClose> : catalogCoverage}
      </div>
      <div className="mt-3">
        <p className="px-3 pb-1.5 text-xs font-medium text-muted-foreground">System</p>
        {mobile ? <SheetClose asChild>{connectivity}</SheetClose> : connectivity}
        {mobile ? <SheetClose asChild>{diagnostics}</SheetClose> : diagnostics}
        {mobile ? <SheetClose asChild>{apiInsights}</SheetClose> : apiInsights}
        {mobile ? <SheetClose asChild>{dbInsights}</SheetClose> : dbInsights}
        {mobile ? <SheetClose asChild>{redisInsights}</SheetClose> : redisInsights}
        {mobile ? <SheetClose asChild>{qualityHub}</SheetClose> : qualityHub}
        {mobile ? <SheetClose asChild>{subscriptions}</SheetClose> : subscriptions}
        {mobile ? <SheetClose asChild>{adminAudit}</SheetClose> : adminAudit}
      </div>
      <div className="mt-auto border-t pt-3">
        {mobile ? <SheetClose asChild>{legacy}</SheetClose> : legacy}
      </div>
    </nav>
  );
}

export function AdminShell() {
  const { signOut } = useAdminSession();

  return (
    <div className="min-h-dvh">
      <a
        href="#admin-content"
        className="sr-only z-50 rounded-md bg-background p-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-40 flex h-16 items-center gap-2 border-b bg-background/80 px-3 backdrop-blur sm:gap-4 sm:px-5">
        <Sheet>
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="shrink-0 md:hidden"
              aria-label="Open navigation"
            >
              <Menu aria-hidden="true" className="size-5" />
            </Button>
          </SheetTrigger>
          <SheetContent
            side="left"
            aria-describedby={undefined}
            className="flex w-64 flex-col gap-5 overflow-y-auto p-4"
          >
            <SheetTitle className="font-display">Reelcast Admin</SheetTitle>
            <AdminNavigation mobile />
          </SheetContent>
        </Sheet>
        <AdminLink
          to="/v2"
          className="flex min-w-0 items-center gap-2"
          aria-label="Reelcast Admin overview"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-primary text-primary-foreground">
            <Clapperboard aria-hidden="true" className="size-5" />
          </span>
          <span className="truncate font-display text-lg font-bold tracking-tight sm:text-xl">
            Reelcast Admin
          </span>
        </AdminLink>
        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
          <ThemeToggle />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void signOut()}
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut aria-hidden="true" className="size-4" />
            <span className="hidden sm:inline">Sign out</span>
          </Button>
        </div>
      </header>
      <div className="md:grid md:grid-cols-[14rem_minmax(0,1fr)]">
        <aside className="sticky top-16 hidden h-[calc(100dvh-4rem)] overflow-y-auto border-r bg-card/40 p-3 md:block">
          <AdminNavigation />
        </aside>
        <div id="admin-content" tabIndex={-1} className="min-w-0 scroll-mt-16">
          <Outlet />
        </div>
      </div>
    </div>
  );
}

export function Overview() {
  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-6">
      <h1 className="font-display text-3xl font-semibold sm:text-4xl">Overview</h1>
      <FailedDeliveries />
      <div className="grid gap-3 lg:grid-cols-2">
        <AdminLink
          to="/v2/system/connectivity"
          className="flex items-center gap-4 rounded-xl border bg-card p-5 hover:border-primary/60"
        >
          <Network aria-hidden="true" className="size-5 shrink-0 text-primary" />
          <span className="flex-1">
            <span className="block font-semibold">Connectivity</span>
            <span className="text-sm text-muted-foreground">
              Check service health, feed polls, and gateway evidence.
            </span>
          </span>
          <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </AdminLink>
        <AdminLink
          to="/legacy"
          className="flex items-center gap-4 rounded-xl border bg-card p-5 hover:border-primary/60"
        >
          <History aria-hidden="true" className="size-5 shrink-0 text-primary" />
          <span className="flex-1">
            <span className="block font-semibold">Legacy admin</span>
            <span className="text-sm text-muted-foreground">
              Open operations, editorial, and analytics.
            </span>
          </span>
          <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </AdminLink>
      </div>
    </main>
  );
}
