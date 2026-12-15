import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ExternalLink, Link2, RefreshCw, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AdminLink } from "./AdminLink";
import { useAdminSession } from "./AdminSession";
import { ReportDateFilters, ReportPeriodLabel } from "./ReportDateFilters";
import { api } from "./queries";
import { completeDays } from "./report-period";
import { socialPerformanceRoute } from "./router";

const route = "/v2/analytics/social/performance" as const;
const number = new Intl.NumberFormat("en-IN");
const timestamp = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "medium",
  timeStyle: "short",
});

const PROVIDERS = [
  "facebook", "instagram", "threads", "youtube", "bluesky",
  "mastodon", "reddit", "telegram", "discord", "slack",
] as const;

const FORMATS = ["post", "feed", "reel", "short", "video", "message"] as const;

const SORT_OPTIONS = [
  { value: "published_at", label: "Published time" },
  { value: "views", label: "Views" },
  { value: "likes", label: "Likes" },
  { value: "reactions", label: "Reactions" },
  { value: "comments", label: "Comments" },
  { value: "replies", label: "Replies" },
  { value: "shares", label: "Shares" },
  { value: "reposts", label: "Reposts" },
  { value: "saves", label: "Saves" },
  { value: "clicks", label: "Provider clicks" },
  { value: "watch_time_minutes", label: "Watch time (min)" },
  { value: "visitors", label: "ReelCast visitors" },
  { value: "reelcast_reactions", label: "ReelCast reactions" },
] as const;

interface ReactionCounts {
  like: number;
  excited: number;
  useful: number;
  wow: number;
  dislike: number;
}

interface ReelcastReactionSummary extends ReactionCounts {
  publicTotal: number;
  total: number;
}

interface PlatformInsight {
  provider: string;
  posts: number;
  postsWithViews: number;
  views: number;
  avgViewsPerPost: number;
  likes: number;
  comments: number;
  shares: number;
  quotes: number;
  saves: number;
  clicks: number;
  watchTimeMinutes: number;
  visitors: number;
  topPost: {
    id: string;
    title: string | null;
    postUrl: string | null;
    views: number | null;
    likes: number | null;
  } | null;
}

interface OverviewResponse {
  timeZone: string;
  current: { from: string; to: string };
  partial: boolean;
  lastSyncedAt: string | null;
  platformInsights: PlatformInsight[];
  summary: {
    postsPublished: number;
    views: number;
    providerClicks: number;
    watchTimeMinutes: number;
    interactions: Record<string, number>;
    reachByProvider: Array<{
      provider: string;
      accountId: string;
      postsWithReach: number;
      maxPostReach: number;
      scopeNote: string;
    }>;
    websiteTraffic: {
      publicationAttributed: { visitors: number; pageviews: number };
      sourceAttributed: { visitors: number; pageviews: number };
    };
  };
  reelcastReactions?: {
    active: {
      postsWithReactions: number;
      publicTotal: number;
      total: number;
      counts: ReactionCounts;
    };
    period: {
      eventsTotal: number;
      added: number;
      changed: number;
      removed: number;
      bySurface: { article: number; card: number };
      counts: ReactionCounts;
    };
    topPosts: Array<{
      articleId: string;
      title: string;
      articleUrl: string;
      publicTotal: number;
      total: number;
      periodEvents: number;
      socialPosts: number;
      lastReactedAt: string | null;
      counts: ReactionCounts;
    }>;
  };
}

interface PostRow {
  id: string;
  sourceKind: string;
  provider: string;
  accountId: string;
  providerPostId: string | null;
  postUrl: string | null;
  format: string;
  title: string | null;
  contentKey: string | null;
  articleId: string | null;
  articleUrl: string | null;
  publishedAt: string;
  matchStatus: string;
  syncState: string;
  syncError: string | null;
  lastSyncedAt: string | null;
  metrics: Record<string, { value: number; definition: string | null; observedAt: string }>;
  reelcastReactions?: ReelcastReactionSummary | null;
  visitors: number;
  pageviews: number;
  attributionGranularity: "publication" | "source" | "unavailable";
}

interface ContentGroupRow {
  contentKey: string;
  title: string | null;
  articleId: string | null;
  articleUrl: string | null;
  latestPublishedAt: string;
  postCount: number;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  visitors: number;
  reelcastReactions?: ReelcastReactionSummary | null;
  channels: Array<{
    id: string;
    provider: string;
    accountId: string;
    format: string;
    postUrl: string | null;
    publishedAt: string;
    syncState: string;
    lastSyncedAt: string | null;
    views: number | null;
    visitors: number;
  }>;
}

interface PostDetailResponse {
  publication: PostRow & { utmContent: string | null };
  latestLifetime: Record<string, { value: number; definition: string | null; observedAt: string }>;
  history: Array<{
    metricName: string;
    granularity: "lifetime" | "daily";
    bucketDate: string;
    value: number;
    definition: string | null;
    observedAt: string;
  }>;
  websiteImpact: {
    attributionGranularity: "publication" | "source" | "unavailable";
    observedVisits: { visitors: number; pageviews: number };
  };
  ageComparison: {
    sampleSize: number;
    avgViews: number | null;
    medianViews: number | null;
  };
  reelcastReactions?: {
    counts: ReactionCounts;
    publicTotal: number;
    total: number;
    bySurface: { article: number; card: number };
    eventsTotal: number;
  } | null;
}

function buildParams(search: Record<string, string | undefined>, extra?: Record<string, string | undefined>) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...search, ...extra })) {
    if (v) qs.set(k, v);
  }
  return qs.toString();
}

export function SocialPostPerformance() {
  const { csrf } = useAdminSession();
  const search = socialPerformanceRoute.useSearch() as Record<string, string | undefined>;
  const navigate = useNavigate({ from: route });
  const queryClient = useQueryClient();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [linkDraft, setLinkDraft] = useState({
    provider: "facebook",
    providerPostId: "",
    postUrl: "",
    title: "",
    format: "post",
  });

  const dates = search.from && search.to ? { from: search.from, to: search.to } : completeDays(30);
  const periodSearch = {
    from: dates.from,
    to: dates.to,
    platform: search.platform,
    format: search.format,
    account: search.account,
    article: search.article,
  };

  const overviewQuery = useQuery({
    queryKey: ["social-performance-overview", periodSearch],
    queryFn: () => api<OverviewResponse>(`v2/analytics/social/performance?${buildParams(periodSearch)}`),
  });

  const groupBy = search.groupBy === "content" ? "content" : "post";
  const sortBy = search.sortBy ?? "published_at";
  const postsQuery = useQuery({
    queryKey: ["social-performance-posts", periodSearch, groupBy, sortBy],
    queryFn: () =>
      api<{ groupBy: "post"; data: PostRow[] } | { groupBy: "content"; data: ContentGroupRow[] }>(
        `v2/analytics/social/performance/posts?${buildParams(periodSearch, { groupBy, sortBy, limit: "100" })}`,
      ),
  });

  const detailQuery = useQuery({
    queryKey: ["social-performance-detail", selectedId],
    enabled: Boolean(selectedId),
    queryFn: () => api<PostDetailResponse>(`v2/analytics/social/performance/posts/${selectedId}`),
  });

  const linkMutation = useMutation({
    mutationFn: () =>
      api("v2/analytics/social/performance/link", {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify(linkDraft),
      }),
    onSuccess: () => {
      setShowLinkForm(false);
      setLinkDraft({ provider: "facebook", providerPostId: "", postUrl: "", title: "", format: "post" });
      void queryClient.invalidateQueries({ queryKey: ["social-performance-overview"] });
      void queryClient.invalidateQueries({ queryKey: ["social-performance-posts"] });
    },
  });

  const syncMutation = useMutation({
    mutationFn: () =>
      api("v2/analytics/social/performance/sync", {
        method: "POST",
        headers: { "x-csrf-token": csrf },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["social-performance-overview"] });
      void queryClient.invalidateQueries({ queryKey: ["social-performance-posts"] });
    },
  });

  const setFilter = (patch: Record<string, string | undefined>) => {
    void navigate({
      search: (prev: Record<string, unknown>) => {
        const next = { ...prev, ...patch };
        for (const [k, v] of Object.entries(next)) {
          if (!v) delete next[k];
        }
        return next;
      },
    });
  };

  const overview = overviewQuery.data;
  const totalInteractions = overview
    ? Object.values(overview.summary.interactions).reduce((sum, n) => sum + (n || 0), 0)
    : 0;

  return (
    <main className="mx-auto max-w-7xl space-y-5 px-4 py-7 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <AdminLink to="/v2/analytics/social" className="hover:underline">Social delivery</AdminLink>
            <span>/</span>
            <span>Post performance</span>
          </div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Social post performance</h1>
          <p className="text-sm text-muted-foreground">
            Platform-wise reach, views, interactions, and attributed ReelCast visits (auto-refreshes every 1 hour).
            {overview?.lastSyncedAt && (
              <> · Last updated: <strong className="text-foreground">{timestamp.format(new Date(overview.lastSyncedAt))} IST</strong></>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setShowLinkForm((v) => !v)}>
            <Link2 className="mr-1.5 size-3.5" /> Link manual post
          </Button>
          <Button
            variant="default"
            size="sm"
            disabled={syncMutation.isPending}
            onClick={() => syncMutation.mutate()}
          >
            <RefreshCw className={`mr-1.5 size-3.5 ${syncMutation.isPending ? "animate-spin" : ""}`} />
            {syncMutation.isPending ? "Syncing..." : "Sync now"}
          </Button>
        </div>
      </div>

      {showLinkForm && (
        <section className="space-y-3 rounded-xl border bg-card p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold">Link manual social post</h2>
            <button type="button" onClick={() => setShowLinkForm(false)} className="text-muted-foreground hover:text-foreground">
              <X className="size-4" />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <select
              className="rounded-md border bg-background px-2.5 py-1.5 text-sm"
              value={linkDraft.provider}
              onChange={(e) => setLinkDraft((d) => ({ ...d, provider: e.target.value }))}
            >
              {PROVIDERS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            <select
              className="rounded-md border bg-background px-2.5 py-1.5 text-sm"
              value={linkDraft.format}
              onChange={(e) => setLinkDraft((d) => ({ ...d, format: e.target.value }))}
            >
              {FORMATS.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
            <input
              className="rounded-md border bg-background px-2.5 py-1.5 text-sm"
              placeholder="Provider post ID"
              value={linkDraft.providerPostId}
              onChange={(e) => setLinkDraft((d) => ({ ...d, providerPostId: e.target.value }))}
            />
            <input
              className="rounded-md border bg-background px-2.5 py-1.5 text-sm"
              placeholder="Native post URL (https://...)"
              value={linkDraft.postUrl}
              onChange={(e) => setLinkDraft((d) => ({ ...d, postUrl: e.target.value }))}
            />
            <input
              className="rounded-md border bg-background px-2.5 py-1.5 text-sm"
              placeholder="Title (optional)"
              value={linkDraft.title}
              onChange={(e) => setLinkDraft((d) => ({ ...d, title: e.target.value }))}
            />
          </div>
          <div className="flex items-center gap-3">
            <Button
              size="sm"
              disabled={linkMutation.isPending || !linkDraft.providerPostId || !linkDraft.postUrl}
              onClick={() => linkMutation.mutate()}
            >
              {linkMutation.isPending ? "Saving..." : "Save link"}
            </Button>
            {linkMutation.isError && (
              <span className="text-xs text-destructive">Failed to link post. Verify the URL and post ID.</span>
            )}
          </div>
        </section>
      )}

      <ReportDateFilters
        history
        search={dates}
        onChange={(period) => setFilter({ from: period.from, to: period.to })}
      />
      <section className="space-y-3 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <select
            aria-label="Platform filter"
            className="rounded-md border bg-background px-2.5 py-1.5"
            value={search.platform ?? ""}
            onChange={(e) => setFilter({ platform: e.target.value || undefined })}
          >
            <option value="">All platforms</option>
            {PROVIDERS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <select
            aria-label="Format filter"
            className="rounded-md border bg-background px-2.5 py-1.5"
            value={search.format ?? ""}
            onChange={(e) => setFilter({ format: e.target.value || undefined })}
          >
            <option value="">All formats</option>
            {FORMATS.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
          <input
            aria-label="Article or content key filter"
            className="rounded-md border bg-background px-2.5 py-1.5"
            placeholder="Filter by article UUID..."
            value={search.article ?? ""}
            onChange={(e) => setFilter({ article: e.target.value || undefined })}
          />
          <div className="ml-auto flex items-center gap-2">
            <select
              aria-label="Group by"
              className="rounded-md border bg-background px-2.5 py-1.5"
              value={groupBy}
              onChange={(e) => setFilter({ groupBy: e.target.value })}
            >
              <option value="post">By post</option>
              <option value="content">Grouped by article/video</option>
            </select>
            {groupBy === "post" && (
              <select
                aria-label="Sort by"
                className="rounded-md border bg-background px-2.5 py-1.5"
                value={sortBy}
                onChange={(e) => setFilter({ sortBy: e.target.value })}
              >
                {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>Sort: {o.label}</option>)}
              </select>
            )}
          </div>
        </div>
        {overview && (
          <ReportPeriodLabel
            current={overview.current}
            previous={null}
            partial={overview.partial}
          />
        )}
      </section>

      {overview && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <section className="space-y-1 rounded-xl border bg-card p-4">
              <p className="text-xs text-muted-foreground">Posts published</p>
              <p className="font-display text-2xl font-semibold tabular-nums">{number.format(overview.summary.postsPublished)}</p>
            </section>
            <section className="space-y-1 rounded-xl border bg-card p-4">
              <p className="text-xs text-muted-foreground">Reported views (lifetime)</p>
              <p className="font-display text-2xl font-semibold tabular-nums">{number.format(overview.summary.views)}</p>
            </section>
            <section className="space-y-1 rounded-xl border bg-card p-4">
              <p className="text-xs text-muted-foreground">Total interactions</p>
              <p className="font-display text-2xl font-semibold tabular-nums">{number.format(totalInteractions)}</p>
            </section>
            <section className="space-y-1 rounded-xl border bg-card p-4">
              <p className="text-xs text-muted-foreground">Watch time (min)</p>
              <p className="font-display text-2xl font-semibold tabular-nums">{number.format(Math.round(overview.summary.watchTimeMinutes))}</p>
            </section>
            <section className="space-y-1 rounded-xl border bg-card p-4">
              <p className="text-xs text-muted-foreground">Observed ReelCast visitors</p>
              <p className="font-display text-2xl font-semibold tabular-nums">
                {number.format(overview.summary.websiteTraffic.publicationAttributed.visitors)}
              </p>
              <p className="text-xs text-muted-foreground">
                Source-level: {number.format(overview.summary.websiteTraffic.sourceAttributed.visitors)} visitors
              </p>
            </section>
            {overview.reelcastReactions && (
              <section className="space-y-1 rounded-xl border bg-card p-4">
                <p className="text-xs text-muted-foreground">ReelCast reactions</p>
                <p className="font-display text-2xl font-semibold tabular-nums">
                  {number.format(overview.reelcastReactions.active.publicTotal)}
                </p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {number.format(overview.reelcastReactions.active.postsWithReactions)} posts · {number.format(overview.reelcastReactions.period.eventsTotal)} events
                </p>
              </section>
            )}
          </div>

          {overview.summary.reachByProvider.length > 0 && (
            <section className="space-y-2 rounded-xl border bg-card p-4">
              <h2 className="font-display text-base font-semibold">Provider-scoped reach</h2>
              <p className="text-xs text-muted-foreground">
                Unique viewers stay scoped to the provider and post; repeated viewers across posts or platforms are never combined.
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                {overview.summary.reachByProvider.map((r) => (
                  <div key={`${r.provider}:${r.accountId}`} className="rounded-lg border p-3 text-sm">
                    <div className="font-medium capitalize">{r.provider}</div>
                    <div className="text-xs text-muted-foreground">{r.postsWithReach} posts with reach</div>
                    <div className="mt-1 font-display text-xl font-semibold tabular-nums">{number.format(r.maxPostReach)} max post reach</div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {overview.reelcastReactions && (
            <section className="space-y-3 rounded-xl border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold">ReelCast post reactions</h2>
                  <p className="text-xs text-muted-foreground">
                    First-party reader reactions on ReelCast articles and feed cards. Dislike counts are private to editors.
                  </p>
                </div>
                <div className="flex flex-wrap gap-3 text-xs text-muted-foreground tabular-nums">
                  <span>Period events: <strong className="text-foreground">{number.format(overview.reelcastReactions.period.eventsTotal)}</strong></span>
                  <span>Added: <strong className="text-foreground">{number.format(overview.reelcastReactions.period.added)}</strong></span>
                  <span>Changed: <strong className="text-foreground">{number.format(overview.reelcastReactions.period.changed)}</strong></span>
                  <span>Removed: <strong className="text-foreground">{number.format(overview.reelcastReactions.period.removed)}</strong></span>
                  <span>Article surface: <strong className="text-foreground">{number.format(overview.reelcastReactions.period.bySurface.article)}</strong></span>
                  <span>Card surface: <strong className="text-foreground">{number.format(overview.reelcastReactions.period.bySurface.card)}</strong></span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
                <div className="rounded-md bg-muted/40 p-2.5">
                  <div className="text-muted-foreground">👍 Like</div>
                  <div className="font-display text-lg font-semibold tabular-nums">
                    {number.format(overview.reelcastReactions.active.counts.like)}
                  </div>
                </div>
                <div className="rounded-md bg-muted/40 p-2.5">
                  <div className="text-muted-foreground">🔥 Excited</div>
                  <div className="font-display text-lg font-semibold tabular-nums">
                    {number.format(overview.reelcastReactions.active.counts.excited)}
                  </div>
                </div>
                <div className="rounded-md bg-muted/40 p-2.5">
                  <div className="text-muted-foreground">💡 Useful</div>
                  <div className="font-display text-lg font-semibold tabular-nums">
                    {number.format(overview.reelcastReactions.active.counts.useful)}
                  </div>
                </div>
                <div className="rounded-md bg-muted/40 p-2.5">
                  <div className="text-muted-foreground">😮 Wow</div>
                  <div className="font-display text-lg font-semibold tabular-nums">
                    {number.format(overview.reelcastReactions.active.counts.wow)}
                  </div>
                </div>
                <div className="rounded-md bg-muted/40 p-2.5">
                  <div className="text-muted-foreground">👎 Dislike (private)</div>
                  <div className="font-display text-lg font-semibold tabular-nums">
                    {number.format(overview.reelcastReactions.active.counts.dislike)}
                  </div>
                </div>
              </div>

              {overview.reelcastReactions.topPosts.length > 0 && (
                <div className="overflow-x-auto pt-1">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b text-muted-foreground">
                        <th className="py-1.5 pr-3 text-left">Top reacted ReelCast post</th>
                        <th className="px-2 text-right">Public</th>
                        <th className="px-2 text-right">👍</th>
                        <th className="px-2 text-right">🔥</th>
                        <th className="px-2 text-right">💡</th>
                        <th className="px-2 text-right">😮</th>
                        <th className="px-2 text-right">👎</th>
                        <th className="px-2 text-right">Period events</th>
                        <th className="px-2 text-right">Social posts</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview.reelcastReactions.topPosts.map((post) => (
                        <tr key={post.articleId} className="border-b last:border-0 hover:bg-muted/40">
                          <td className="max-w-sm truncate py-1.5 pr-3 font-medium">
                            <button
                              type="button"
                              onClick={() => setFilter({ article: search.article === post.articleId ? undefined : post.articleId })}
                              className="truncate text-left hover:underline"
                              title="Filter performance by this article"
                            >
                              {post.title}
                            </button>
                            <a
                              href={post.articleUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="ml-1.5 inline-flex items-center text-muted-foreground hover:text-primary"
                              title="Open ReelCast article"
                            >
                              <ExternalLink className="size-3" />
                            </a>
                          </td>
                          <td className="px-2 text-right font-semibold tabular-nums">{number.format(post.publicTotal)}</td>
                          <td className="px-2 text-right tabular-nums">{number.format(post.counts.like)}</td>
                          <td className="px-2 text-right tabular-nums">{number.format(post.counts.excited)}</td>
                          <td className="px-2 text-right tabular-nums">{number.format(post.counts.useful)}</td>
                          <td className="px-2 text-right tabular-nums">{number.format(post.counts.wow)}</td>
                          <td className="px-2 text-right tabular-nums text-muted-foreground">{number.format(post.counts.dislike)}</td>
                          <td className="px-2 text-right tabular-nums">{number.format(post.periodEvents)}</td>
                          <td className="px-2 text-right tabular-nums">{number.format(post.socialPosts)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">Platform-wise insights</h2>
              {search.platform && (
                <Button variant="ghost" size="sm" onClick={() => setFilter({ platform: undefined })}>
                  Show all platforms
                </Button>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {overview.platformInsights.map((p) => {
                const selected = search.platform === p.provider;
                return (
                  <article
                    key={p.provider}
                    className={`space-y-3 rounded-xl border bg-card p-4 transition-colors ${selected ? "border-primary ring-1 ring-primary" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setFilter({ platform: selected ? undefined : p.provider })}
                        className="font-display text-base font-semibold capitalize hover:underline"
                      >
                        {p.provider}
                      </button>
                      <span className="text-xs text-muted-foreground tabular-nums">{number.format(p.posts)} posts</span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div className="rounded-md bg-muted/40 p-2">
                        <div className="text-muted-foreground">Views</div>
                        <div className="font-display text-base font-semibold tabular-nums">
                          {p.postsWithViews > 0 ? number.format(p.views) : "—"}
                        </div>
                      </div>
                      <div className="rounded-md bg-muted/40 p-2">
                        <div className="text-muted-foreground">Avg / post</div>
                        <div className="font-display text-base font-semibold tabular-nums">
                          {p.postsWithViews > 0 ? number.format(p.avgViewsPerPost) : "—"}
                        </div>
                      </div>
                      <div className="rounded-md bg-muted/40 p-2">
                        <div className="text-muted-foreground">Visits</div>
                        <div className="font-display text-base font-semibold tabular-nums">
                          {number.format(p.visitors)}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums">
                      <span>Likes/Reacts: <strong className="text-foreground">{number.format(p.likes)}</strong></span>
                      <span>Comments: <strong className="text-foreground">{number.format(p.comments)}</strong></span>
                      <span>Shares: <strong className="text-foreground">{number.format(p.shares)}</strong></span>
                      {p.saves > 0 && <span>Saves: <strong className="text-foreground">{number.format(p.saves)}</strong></span>}
                    </div>

                    {p.topPost && (
                      <div className="border-t pt-2 text-xs">
                        <div className="text-muted-foreground">Top post / video</div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedId(p.topPost!.id)}
                            className="truncate text-left font-medium hover:underline"
                          >
                            {p.topPost.title || `Post #${p.topPost.id}`}
                          </button>
                          <span className="shrink-0 tabular-nums text-muted-foreground">
                            {p.topPost.views !== null
                              ? `${number.format(p.topPost.views)} views`
                              : p.topPost.likes !== null
                                ? `${number.format(p.topPost.likes)} likes`
                                : ""}
                          </span>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        </>
      )}

      <section className="space-y-3 rounded-xl border bg-card p-4">
        <h2 className="font-display text-base font-semibold">
          {groupBy === "content" ? "Performance grouped by ReelCast article / video" : "Publications"}
        </h2>

        {postsQuery.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading publications...</p>
        ) : postsQuery.data?.groupBy === "content" ? (
          <div className="space-y-3">
            {postsQuery.data.data.map((group) => (
              <div key={group.contentKey} className="space-y-2 rounded-lg border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-medium">{group.title || group.contentKey}</div>
                    <div className="text-xs text-muted-foreground">
                      {group.postCount} channels · Views {number.format(group.views)} · Likes {number.format(group.likes)} · Visits {number.format(group.visitors)}
                      {group.reelcastReactions ? ` · ReelCast reactions ${number.format(group.reelcastReactions.publicTotal)}` : ""}
                      {group.reelcastReactions && group.reelcastReactions.dislike > 0 ? ` (${number.format(group.reelcastReactions.dislike)} 👎)` : ""}
                    </div>
                  </div>
                  {group.articleUrl && (
                    <a href={group.articleUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                      ReelCast <ExternalLink className="size-3" />
                    </a>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {group.channels.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setSelectedId(ch.id)}
                      className="rounded-md border px-2.5 py-1 text-left text-xs hover:bg-muted"
                    >
                      <span className="font-medium capitalize">{ch.provider}</span> ({ch.format}) ·{" "}
                      {ch.views !== null ? `${number.format(ch.views)} views` : ch.syncState}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-xs text-muted-foreground">
                  <th className="py-2 pr-3 text-left">Post</th>
                  <th className="px-2 text-left">Platform</th>
                  <th className="px-2 text-left">Format</th>
                  <th className="px-2 text-right">Views</th>
                  <th className="px-2 text-right">Likes / Reacts</th>
                  <th className="px-2 text-right">Comments</th>
                  <th className="px-2 text-right">Shares</th>
                  <th className="px-2 text-right">ReelCast</th>
                  <th className="px-2 text-right">Visits</th>
                </tr>
              </thead>
              <tbody>
                {(postsQuery.data?.data ?? []).map((row) => {
                  const likes = (row.metrics.likes?.value ?? 0) + (row.metrics.reactions?.value ?? 0);
                  const comments = (row.metrics.comments?.value ?? 0) + (row.metrics.replies?.value ?? 0);
                  const shares = (row.metrics.shares?.value ?? 0) + (row.metrics.reposts?.value ?? 0);
                  return (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedId(row.id)}
                      className="cursor-pointer border-b last:border-0 hover:bg-muted/50"
                    >
                      <td className="max-w-xs truncate py-2 pr-3 font-medium">
                        {row.title || row.contentKey || `Post #${row.id}`}
                        <div className="text-xs font-normal text-muted-foreground">
                          {timestamp.format(new Date(row.publishedAt))}
                        </div>
                      </td>
                      <td className="px-2 capitalize">{row.provider}</td>
                      <td className="px-2 text-xs text-muted-foreground">{row.format}</td>
                      <td className="px-2 text-right tabular-nums">
                        {row.metrics.views ? number.format(row.metrics.views.value) : "—"}
                      </td>
                      <td className="px-2 text-right tabular-nums">{likes ? number.format(likes) : "—"}</td>
                      <td className="px-2 text-right tabular-nums">{comments ? number.format(comments) : "—"}</td>
                      <td className="px-2 text-right tabular-nums">{shares ? number.format(shares) : "—"}</td>
                      <td className="px-2 text-right tabular-nums">
                        {row.reelcastReactions && row.reelcastReactions.total > 0
                          ? `${number.format(row.reelcastReactions.publicTotal)}${row.reelcastReactions.dislike > 0 ? ` (+${number.format(row.reelcastReactions.dislike)} 👎)` : ""}`
                          : "—"}
                      </td>
                      <td className="px-2 text-right tabular-nums">
                        {row.attributionGranularity === "unavailable" ? "N/A" : number.format(row.visitors)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedId && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="h-full w-full max-w-xl overflow-y-auto bg-background p-5 shadow-xl">
            <div className="flex items-start justify-between gap-2 border-b pb-3">
              <div>
                <h3 className="font-display text-lg font-semibold">
                  {detailQuery.data?.publication.title || `Publication #${selectedId}`}
                </h3>
                <p className="text-xs text-muted-foreground capitalize">
                  {detailQuery.data?.publication.provider} · {detailQuery.data?.publication.format}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedId(null)} className="text-muted-foreground hover:text-foreground">
                <X className="size-5" />
              </button>
            </div>

            {detailQuery.isLoading ? (
              <p className="py-6 text-sm text-muted-foreground">Loading post details...</p>
            ) : detailQuery.data ? (
              <div className="mt-4 space-y-5 text-sm">
                <div className="flex flex-wrap gap-3">
                  {detailQuery.data.publication.postUrl && (
                    <a
                      href={detailQuery.data.publication.postUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs hover:bg-muted"
                    >
                      View native post <ExternalLink className="size-3" />
                    </a>
                  )}
                  {detailQuery.data.publication.articleUrl && (
                    <a
                      href={detailQuery.data.publication.articleUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs hover:bg-muted"
                    >
                      View ReelCast content <ExternalLink className="size-3" />
                    </a>
                  )}
                </div>

                {detailQuery.data.publication.syncError && (
                  <div className="rounded-md border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900">
                    Sync note ({detailQuery.data.publication.syncState}): {detailQuery.data.publication.syncError}
                  </div>
                )}

                <div>
                  <h4 className="mb-2 font-medium">Latest lifetime metrics</h4>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {Object.entries(detailQuery.data.latestLifetime).map(([k, v]) => (
                      <div key={k} className="rounded-md border p-2">
                        <div className="text-xs text-muted-foreground">{k}</div>
                        <div className="font-display text-lg font-semibold tabular-nums">{number.format(v.value)}</div>
                        {v.definition && <div className="truncate text-[10px] text-muted-foreground">{v.definition}</div>}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-md border p-3">
                  <h4 className="font-medium">Website impact</h4>
                  <p className="text-xs text-muted-foreground">
                    Attribution granularity: {detailQuery.data.websiteImpact.attributionGranularity}
                  </p>
                  <p className="mt-1 tabular-nums">
                    Observed ReelCast visits: {number.format(detailQuery.data.websiteImpact.observedVisits.visitors)} visitors ·{" "}
                    {number.format(detailQuery.data.websiteImpact.observedVisits.pageviews)} pageviews
                  </p>
                </div>

                {detailQuery.data.reelcastReactions && (
                  <div className="rounded-md border p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="font-medium">ReelCast post reactions</h4>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {number.format(detailQuery.data.reelcastReactions.publicTotal)} public ·{" "}
                        {number.format(detailQuery.data.reelcastReactions.counts.dislike)} private dislike
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5 text-center text-xs">
                      <div className="rounded bg-muted/40 p-1.5">
                        <div>👍</div>
                        <div className="font-semibold tabular-nums">{number.format(detailQuery.data.reelcastReactions.counts.like)}</div>
                      </div>
                      <div className="rounded bg-muted/40 p-1.5">
                        <div>🔥</div>
                        <div className="font-semibold tabular-nums">{number.format(detailQuery.data.reelcastReactions.counts.excited)}</div>
                      </div>
                      <div className="rounded bg-muted/40 p-1.5">
                        <div>💡</div>
                        <div className="font-semibold tabular-nums">{number.format(detailQuery.data.reelcastReactions.counts.useful)}</div>
                      </div>
                      <div className="rounded bg-muted/40 p-1.5">
                        <div>😮</div>
                        <div className="font-semibold tabular-nums">{number.format(detailQuery.data.reelcastReactions.counts.wow)}</div>
                      </div>
                      <div className="rounded bg-muted/40 p-1.5">
                        <div>👎</div>
                        <div className="font-semibold tabular-nums text-muted-foreground">{number.format(detailQuery.data.reelcastReactions.counts.dislike)}</div>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      Events: {number.format(detailQuery.data.reelcastReactions.eventsTotal)} · Article surface:{" "}
                      {number.format(detailQuery.data.reelcastReactions.bySurface.article)} · Card surface:{" "}
                      {number.format(detailQuery.data.reelcastReactions.bySurface.card)}
                    </p>
                  </div>
                )}

                {detailQuery.data.ageComparison.sampleSize > 0 && (
                  <div className="rounded-md border p-3">
                    <h4 className="font-medium">Same-platform post-age benchmark</h4>
                    <p className="text-xs text-muted-foreground">
                      Compared against {detailQuery.data.ageComparison.sampleSize} {detailQuery.data.publication.provider} posts at a similar age:
                      median {number.format(detailQuery.data.ageComparison.medianViews ?? 0)} views (avg {number.format(detailQuery.data.ageComparison.avgViews ?? 0)}).
                    </p>
                  </div>
                )}

                <div>
                  <h4 className="mb-2 font-medium">Observed metric history</h4>
                  <div className="max-h-64 overflow-y-auto rounded-md border">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b bg-muted/40 text-muted-foreground">
                          <th className="p-2 text-left">Date</th>
                          <th className="p-2 text-left">Metric</th>
                          <th className="p-2 text-left">Scope</th>
                          <th className="p-2 text-right">Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detailQuery.data.history.map((h, i) => (
                          <tr key={`${h.bucketDate}-${h.metricName}-${h.granularity}-${i}`} className="border-b last:border-0">
                            <td className="p-2 tabular-nums">{h.bucketDate}</td>
                            <td className="p-2">{h.metricName}</td>
                            <td className="p-2 text-muted-foreground">{h.granularity}</td>
                            <td className="p-2 text-right tabular-nums">{number.format(h.value)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </main>
  );
}
