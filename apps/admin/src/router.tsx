import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
  type RouterHistory,
} from "@tanstack/react-router";
import { parseDeliverySearch, parseSocialSearch } from "./social-types";
import { parseCoverageSearch } from "./catalog-coverage-types";
import { parseActorSearch } from "./actor-review-types";
import { parseMatchingSearch } from "./tmdb-review-types";
import { parseIssueSearch, parseReliabilitySearch } from "./ai-reliability-types";
import { parseRssSearch } from "./rss-types";
import { parseOperationsOrigin, parseOperationsSearch } from "./operations-types";
import { parseContentSearch } from "./content-types";
import { parseAudienceSearch } from "./audience-types";
import { AdminLink } from "./AdminLink";
import { AdminSession } from "./AdminSession";
import { AdminShell, Overview } from "./AdminShell";

const root = createRootRoute({
  component: () => <AdminSession><Outlet /></AdminSession>,
  notFoundComponent: () => (
    <main className="mx-auto max-w-3xl space-y-4 p-8">
      <h1 className="font-display text-3xl font-semibold">Page not found</h1>
      <AdminLink to="/v2" className="text-primary underline">Go to admin overview</AdminLink>
    </main>
  ),
});

const legacy = lazyRouteComponent(() => import("./LegacyAdmin"), "LegacyAdmin");
const currentLanding = createRoute({ getParentRoute: () => root, path: "/", component: legacy });
const legacyRoute = createRoute({ getParentRoute: () => root, path: "legacy", component: legacy });
const v2 = createRoute({ getParentRoute: () => root, path: "v2", component: AdminShell });
const overview = createRoute({ getParentRoute: () => v2, path: "/", component: Overview });
const connectivity = createRoute({
  getParentRoute: () => v2,
  path: "system/connectivity",
  component: lazyRouteComponent(() => import("./ConnectivityPanel"), "ConnectivityPanel"),
  pendingComponent: () => <p className="p-8" role="status">Loading connectivity…</p>,
});

export const deliveryRoute = createRoute({
  getParentRoute: () => v2,
  path: "publishing/deliveries/$id",
  validateSearch: (search) => parseOperationsOrigin(search) ?? parseDeliverySearch(search),
  component: lazyRouteComponent(() => import("./DeliveryDetail"), "DeliveryDetail"),
});

const featured = createRoute({
  getParentRoute: () => v2,
  path: "editorial/featured",
  component: lazyRouteComponent(() => import("./FeaturedPlacement"), "FeaturedPlacement"),
});

const autoPost = createRoute({
  getParentRoute: () => v2,
  path: "editorial/auto-post",
  component: lazyRouteComponent(() => import("./SocialAutoPost"), "SocialAutoPost"),
});

function optionalEditorialId(value: unknown) {
  return typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value) ? value : undefined;
}

const articleImports = createRoute({
  getParentRoute: () => v2,
  path: "editorial/imports",
  validateSearch: (search) => ({ job: optionalEditorialId(search.job) }),
  component: lazyRouteComponent(() => import("./ArticleImports"), "ArticleImports"),
});

const publishing = createRoute({
  getParentRoute: () => v2,
  path: "editorial/publishing",
  validateSearch: (search) => ({ draft: optionalEditorialId(search.draft) }),
  component: lazyRouteComponent(() => import("./TemplatePublishing"), "TemplatePublishing"),
});

export const originalsRoute = createRoute({
  getParentRoute: () => v2,
  path: "editorial/originals",
  validateSearch: (search: Record<string, unknown>): { tab?: "draft" | "published" | "hidden"; id?: string } => ({
    ...(search.tab === "draft" || search.tab === "published" || search.tab === "hidden" ? { tab: search.tab } : {}),
    ...(optionalEditorialId(search.id) ? { id: optionalEditorialId(search.id) as string } : {}),
  }),
  component: lazyRouteComponent(() => import("./OriginalsAdmin"), "OriginalsAdmin"),
});

const videos = createRoute({
  getParentRoute: () => v2,
  path: "editorial/videos",
  validateSearch: (search) => ({
    job: typeof search.job === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(search.job)
      ? search.job : undefined,
  }),
  component: lazyRouteComponent(() => import("./EditorialVideos"), "EditorialVideos"),
});

const studio = createRoute({
  getParentRoute: () => v2,
  path: "editorial/studio",
  validateSearch: (search) => ({ job: optionalEditorialId(search.job) }),
  component: lazyRouteComponent(() => import("./EditorialStudio"), "EditorialStudio"),
});

const homepage = createRoute({
  getParentRoute: () => v2,
  path: "editorial/homepage",
  component: lazyRouteComponent(() => import("./HomepageEditor"), "HomepageEditor"),
});

export const audienceRoute = createRoute({
  getParentRoute: () => v2,
  path: "analytics/audience",
  validateSearch: parseAudienceSearch,
  component: lazyRouteComponent(() => import("./Audience"), "Audience"),
});

export const contentRoute = createRoute({
  getParentRoute: () => v2,
  path: "analytics/content",
  validateSearch: parseContentSearch,
  component: lazyRouteComponent(() => import("./ContentReach"), "ContentReach"),
});

export const socialRoute = createRoute({
  getParentRoute: () => v2,
  path: "analytics/social",
  validateSearch: parseSocialSearch,
  component: lazyRouteComponent(() => import("./SocialAnalytics"), "SocialAnalytics"),
});

export const socialPerformanceRoute = createRoute({
  getParentRoute: () => v2,
  path: "analytics/social/performance",
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string | undefined>,
  component: lazyRouteComponent(() => import("./SocialPostPerformance"), "SocialPostPerformance"),
});
const digestSubscribers = createRoute({
  getParentRoute: () => v2,
  path: "analytics/digest",
  component: lazyRouteComponent(() => import("./DigestSubscribers"), "DigestSubscribers"),
});

export const operationsRoute = createRoute({
  getParentRoute: () => v2,
  path: "operations",
  validateSearch: parseOperationsSearch,
  component: lazyRouteComponent(() => import("./OperationsHistory"), "OperationsHistory"),
});

const incidents = createRoute({
  getParentRoute: () => v2,
  path: "operations/incidents",
  component: lazyRouteComponent(() => import("./Incidents"), "Incidents"),
});

export const runRoute = createRoute({
  getParentRoute: () => v2,
  path: "operations/runs/$job/$id",
  validateSearch: parseOperationsSearch,
  component: lazyRouteComponent(() => import("./RunDetail"), "RunDetail"),
});

export const rssSourcesRoute = createRoute({
  getParentRoute: () => v2,
  path: "operations/sources",
  validateSearch: parseRssSearch,
  component: lazyRouteComponent(() => import("./RssSources"), "RssSources"),
});

export const rssFeedRoute = createRoute({
  getParentRoute: () => v2,
  path: "operations/sources/$sourceType/$sourceKey",
  validateSearch: parseRssSearch,
  component: lazyRouteComponent(() => import("./RssFeedDetail"), "RssFeedDetail"),
});

export const aiReliabilityRoute = createRoute({
  getParentRoute: () => v2,
  path: "operations/ai-reliability",
  validateSearch: parseReliabilitySearch,
  component: lazyRouteComponent(() => import("./AiReliability"), "AiReliability"),
});

export const aiIssuesRoute = createRoute({
  getParentRoute: () => v2,
  path: "operations/ai-reliability/issues",
  validateSearch: parseIssueSearch,
  component: lazyRouteComponent(() => import("./AiReliabilityIssues"), "AiReliabilityIssues"),
});

export const tmdbMatchingRoute = createRoute({
  getParentRoute: () => v2,
  path: "operations/tmdb-matching",
  validateSearch: parseMatchingSearch,
  component: lazyRouteComponent(() => import("./TmdbMatching"), "TmdbMatching"),
});

export const tmdbReviewRoute = createRoute({
  getParentRoute: () => v2,
  path: "operations/tmdb-matching/$id",
  validateSearch: parseMatchingSearch,
  component: lazyRouteComponent(() => import("./TmdbReviewDetail"), "TmdbReviewDetail"),
});

export const actorReviewRoute = createRoute({
  getParentRoute: () => v2,
  path: "operations/actor-review",
  validateSearch: parseActorSearch,
  component: lazyRouteComponent(() => import("./ActorReview"), "ActorReview"),
});

export const actorDetailRoute = createRoute({
  getParentRoute: () => v2,
  path: "operations/actor-review/$id",
  validateSearch: parseActorSearch,
  component: lazyRouteComponent(() => import("./ActorReviewDetail"), "ActorReviewDetail"),
});

export const catalogCoverageRoute = createRoute({
  getParentRoute: () => v2,
  path: "catalog/coverage",
  validateSearch: parseCoverageSearch,
  component: lazyRouteComponent(() => import("./CatalogCoverage"), "CatalogCoverage"),
});

export const catalogTitleRoute = createRoute({
  getParentRoute: () => v2,
  path: "catalog/coverage/$kind/$id",
  validateSearch: parseCoverageSearch,
  component: lazyRouteComponent(() => import("./CatalogCoverageDetail"), "CatalogCoverageDetail"),
});

const diagnostics = createRoute({
  getParentRoute: () => v2,
  path: "system/diagnostics",
  component: lazyRouteComponent(() => import("./Diagnostics"), "Diagnostics"),
});

const adminAudit = createRoute({
  getParentRoute: () => v2,
  path: "system/audit",
  component: lazyRouteComponent(() => import("./AdminAudit"), "AdminAudit"),
});

const apiInsights = createRoute({
  getParentRoute: () => v2,
  path: "system/api-insights",
  component: lazyRouteComponent(() => import("./ApiInsights"), "ApiInsights"),
});

const qualityAI = lazyRouteComponent(() => import("./QualityAI"), "QualityAI");
const investigationList = createRoute({ getParentRoute: () => v2, path: "system/quality/investigations", component: qualityAI });
const investigationDetail = createRoute({ getParentRoute: () => v2, path: "system/quality/investigations/$id", component: qualityAI });
const qualityTicket = createRoute({ getParentRoute: () => v2, path: "system/quality/tickets/$id", component: qualityAI });
const knowledgeBase = createRoute({ getParentRoute: () => v2, path: "system/quality/knowledge", component: qualityAI });
const qualitySettings = createRoute({ getParentRoute: () => v2, path: "system/quality/settings", component: qualityAI });

const qualityHub = createRoute({
  getParentRoute: () => v2,
  path: "system/quality",
  component: lazyRouteComponent(() => import("./QualityHub"), "QualityHub"),
});

const dbInsights = createRoute({
  getParentRoute: () => v2,
  path: "system/db-insights",
  component: lazyRouteComponent(() => import("./DbInsights"), "DbInsights"),
});

const redisInsights = createRoute({
  getParentRoute: () => v2,
  path: "system/redis-insights",
  component: lazyRouteComponent(() => import("./RedisInsights"), "RedisInsights"),
});

const subscriptions = createRoute({
  getParentRoute: () => v2,
  path: "system/subscriptions",
  component: lazyRouteComponent(() => import("./Subscriptions"), "Subscriptions"),
});

const studioProjects = createRoute({
  getParentRoute: () => v2,
  path: "studio",
  component: lazyRouteComponent(() => import("./studio/StudioProjects"), "StudioProjects"),
});

const studioDefaults = createRoute({
  getParentRoute: () => v2,
  path: "studio/defaults",
  component: lazyRouteComponent(() => import("./studio/StudioDefaults"), "StudioDefaults"),
});

const studioVideos = createRoute({
  getParentRoute: () => v2,
  path: "studio/videos",
  component: lazyRouteComponent(() => import("./studio/StudioVideos"), "StudioVideos"),
});

const studioEditor = createRoute({
  getParentRoute: () => v2,
  path: "studio/$id",
  component: lazyRouteComponent(() => import("./studio/StudioEditor"), "StudioEditor"),
});

const routeTree = root.addChildren([currentLanding, legacyRoute, v2.addChildren([overview, studioProjects, studioDefaults, studioVideos, studioEditor, connectivity, deliveryRoute, featured, autoPost, publishing, originalsRoute, articleImports, videos, studio, homepage, audienceRoute, contentRoute, socialRoute, socialPerformanceRoute, digestSubscribers, operationsRoute, incidents, runRoute, rssSourcesRoute, rssFeedRoute, aiReliabilityRoute, aiIssuesRoute, tmdbMatchingRoute, tmdbReviewRoute, actorReviewRoute, actorDetailRoute, catalogCoverageRoute, catalogTitleRoute, diagnostics, adminAudit, apiInsights, dbInsights, redisInsights, qualityHub, investigationList, investigationDetail, qualityTicket, knowledgeBase, qualitySettings, subscriptions])]);

export function createAdminRouter(history?: RouterHistory) {
  return createRouter({ routeTree, ...(history && { history }), scrollRestoration: true });
}
