import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createAdminRouter } from "./router";

afterEach(() => vi.unstubAllGlobals());

function renderAdmin(path: string) {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const history = createMemoryHistory({ initialEntries: [path] });
  const router = createAdminRouter(history);
  render(<QueryClientProvider client={cache}><RouterProvider router={router} /></QueryClientProvider>);
  return history;
}

const session = { authenticated: true, csrf: "admin-csrf" };
const snapshot = { updatedAt: "2026-12-10T09:00:00Z", refreshSeconds: 10, edges: [] };

it("opens Connectivity directly, goes to the legacy admin, and restores Connectivity on Back", async () => {
  const fetch = vi.fn(async (path: string) => {
    if (path === "/api/session") return Response.json(session);
    if (path === "/api/connectivity") return Response.json(snapshot);
    if (path === "/api/status") return Response.json({ fetchedAt: snapshot.updatedAt, stats: null, runs: [] });
    throw new Error("Unexpected API path " + path);
  });
  vi.stubGlobal("fetch", fetch);
  const history = renderAdmin("/v2/system/connectivity");

  expect(await screen.findByRole("heading", { name: "Connectivity" })).toBeVisible();
  const nav = screen.getByRole("navigation", { name: "Admin navigation" });
  expect(within(nav).getByRole("link", { name: "Connectivity" })).toHaveAttribute("aria-current", "page");
  fireEvent.click(within(nav).getByRole("link", { name: "Legacy admin" }));
  expect(await screen.findByRole("heading", { name: "Service operations" })).toBeVisible();

  act(() => history.back());
  expect(await screen.findByRole("heading", { name: "Connectivity" })).toBeVisible();
  expect(fetch.mock.calls.filter(([path]) => path === "/api/session")).toHaveLength(1);
});

it("keeps the requested route through sign-in, and signs out using the shared session", async () => {
  const fetch = vi.fn(async (path: string, _request?: RequestInit) => {
    if (path === "/api/session") return Response.json({}, { status: 401 });
    if (path === "/api/login") return Response.json(session);
    if (path === "/api/connectivity") return Response.json(snapshot);
    if (path === "/api/logout") return Response.json({ authenticated: false });
    throw new Error("Unexpected API path " + path);
  });
  vi.stubGlobal("fetch", fetch);
  const history = renderAdmin("/v2/system/connectivity");

  fireEvent.change(await screen.findByLabelText("Username"), { target: { value: "admin" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findByRole("heading", { name: "Connectivity" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

  expect(await screen.findByRole("button", { name: "Sign in" })).toBeVisible();
  expect(history.location.pathname).toBe("/v2/system/connectivity");
  expect(fetch).toHaveBeenCalledWith("/api/logout", {
    method: "POST",
    headers: { "x-csrf-token": "admin-csrf" },
  });
});

it("opens the mobile navigation, dismisses it with Escape, and follows a route", async () => {
  vi.stubGlobal("fetch", vi.fn(async (path: string) => {
    if (path === "/api/session") return Response.json(session);
    if (path === "/api/v2/publishing/deliveries") return Response.json({ data: [], nextCursor: null });
    return Response.json(snapshot);
  }));
  const history = renderAdmin("/v2");

  const trigger = await screen.findByRole("button", { name: "Open navigation" });
  fireEvent.click(trigger);
  const drawer = await screen.findByRole("dialog", { name: "Reelcast Admin" });
  fireEvent.keyDown(drawer, { key: "Escape" });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await waitFor(() => expect(trigger).toHaveFocus());

  fireEvent.click(trigger);
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("link", { name: "Connectivity" }));
  expect(await screen.findByRole("heading", { name: "Connectivity" })).toBeVisible();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(history.location.pathname).toBe("/v2/system/connectivity");
});

it("inspects a failed delivery from Overview, confirms retry, and verifies the worker result", async () => {
  const base = "/api/v2/publishing/deliveries";
  const failed = {
    id: "42", title: "Weekend watchlist", destination: "bluesky", status: "failed",
    attempts: 1, version: "1:0", eventKey: "weekend:42",
    lastError: "Connection interrupted. Check the destination for a published post.",
    createdAt: snapshot.updatedAt, sentAt: null, manualRetryAt: null, postUrl: null,
    retryBlocked: null, articleUrl: null,
  };
  const queued = { ...failed, status: "pending", nextAttemptAt: snapshot.updatedAt, version: "1:1" };
  const sent = {
    ...queued, status: "sent", attempts: 2, sentAt: snapshot.updatedAt,
    lastError: null, postUrl: "https://bsky.app/profile/example/post/42",
  };
  let retried = false;
  const fetch = vi.fn(async (path: string, _request?: RequestInit) => {
    if (path === "/api/session") return Response.json(session);
    if (path === base) return Response.json({ data: retried ? [] : [failed], nextCursor: null });
    if (path === base + "/42") return Response.json({ data: retried ? sent : failed });
    if (path === base + "/42/retry") {
      retried = true;
      return Response.json({ data: queued }, { status: 202 });
    }
    throw new Error("Unexpected API path " + path);
  });
  vi.stubGlobal("fetch", fetch);
  renderAdmin("/v2");

  fireEvent.click(await screen.findByRole("link", { name: /Weekend watchlist/ }));
  expect(await screen.findByText("Connection interrupted. Check the destination for a published post.")).toBeVisible();
  const retry = screen.getByRole("button", { name: "Queue retry" });
  expect(retry).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox", { name: /confirmed that this post is missing/ }));
  fireEvent.click(retry);
  expect(await screen.findByRole("link", { name: "Open published post" })).toHaveAttribute("href", sent.postUrl);
  expect(screen.getByRole("status")).toHaveTextContent("Sent");
  expect(fetch).toHaveBeenCalledWith(base + "/42/retry", {
    method: "POST",
    headers: { "content-type": "application/json", "x-csrf-token": "admin-csrf" },
    body: JSON.stringify({ confirmedMissing: true, version: "1:0" }),
  });
  fireEvent.click(within(screen.getByRole("main")).getByRole("link", { name: "Overview" }));
  expect(await screen.findByText("No failed deliveries.")).toBeVisible();
});

it("finds an article and features, pins, and removes it with the admin session", async () => {
  const base = "/api/v2/editorial/featured";
  let article = {
    id: "b68ccc4f-a3f6-4cbd-8ac9-5c480fdfca2b", title: "A searchable article",
    source: "Example News", ready: true, featured: false, placement: "automatic",
    articleUrl: "https://reelcast.therama.dev/article/b68ccc4f-a3f6-4cbd-8ac9-5c480fdfca2b",
  };
  const fetch = vi.fn(async (path: string, request?: RequestInit) => {
    if (path === "/api/session") return Response.json(session);
    if (request?.method === "PUT" && path === base + "/" + article.id) {
      const previousPlacement = article.placement;
      const { placement } = JSON.parse(String(request.body));
      article = { ...article, placement, featured: placement === "featured" || placement === "pinned" };
      return Response.json({ data: article, previousPlacement });
    }
    if (path.startsWith(base + "?")) {
      return Response.json({ data: path.includes("q=searchable") ? [article] : [], nextOffset: null });
    }
    throw new Error("Unexpected API path " + path);
  });
  vi.stubGlobal("fetch", fetch);
  renderAdmin("/v2/editorial/featured");

  fireEvent.change(await screen.findByRole("searchbox", { name: "Find an article" }), { target: { value: "searchable" } });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  const composer = await screen.findByRole("link", { name: "Open X composer" });
  const intent = new URL(composer.getAttribute("href")!, "https://admin.example.test");
  expect(intent.pathname).toBe("/api/v2/editorial/articles/" + article.id + "/x-compose");
  expect(intent.searchParams.get("text")).toBe(article.title);
  expect(intent.searchParams.has("url")).toBe(false);
  expect(screen.getByRole("link", { name: "Download article image" })).toHaveAttribute(
    "href", "/api/v2/editorial/articles/" + article.id + "/share-image",
  );
  fireEvent.click(await screen.findByRole("button", { name: /^Feature$/ }));
  expect(await screen.findByText(/Featured manually/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /^Pin$/ }));
  expect(await screen.findByRole("button", { name: "Unpin" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Remove from Featured" }));
  expect(await screen.findByText(/Removed manually/)).toBeVisible();
  expect(fetch).toHaveBeenCalledWith(base + "/" + article.id, {
    method: "PUT",
    headers: { "content-type": "application/json", "x-csrf-token": "admin-csrf" },
    body: JSON.stringify({ placement: "removed" }),
  });
});

it("previews selected sections and destinations, then publishes the saved revision", async () => {
  const base = "/api/v2/editorial/drafts";
  const id = "e0d98f7f-1e02-4aa7-9196-22dfbb111bf1";
  const catalogue = {
    data: [], templates: [{ id: "article", label: "Article", body: "", sections: [], original: false }],
    sections: [{ id: "ott", label: "OTT & Streaming" }, { id: "theatrical", label: "Theatrical" }],
    destinations: ["telegram", "bluesky"],
  };
  let saved: Record<string, unknown> = {};
  const articleUrl = "https://reelcast.therama.dev/article/" + id;
  const fetch = vi.fn(async (path: string, request?: RequestInit) => {
    if (path === "/api/session") return Response.json(session);
    if (path === base && !request?.method) return Response.json(catalogue);
    if (path === base && request?.method === "POST") {
      saved = JSON.parse(String(request.body));
      return Response.json({ data: { ...saved, id, revision: 1, articleId: null, articleUrl,
        captions: [{ destination: "bluesky", text: "The saved caption" }] } }, { status: 201 });
    }
    if (path === base + "/" + id + "/publish") return Response.json({ data: {
      ...saved, id, revision: 1, articleId: id, articleUrl, captions: [],
    } });
    if (path === base + "/" + id) return Response.json({ deliveries: [{ id: "72", destination: "bluesky", status: "pending" }] });
    throw new Error("Unexpected API path " + path);
  });
  vi.stubGlobal("fetch", fetch);
  renderAdmin("/v2/editorial/publishing");

  fireEvent.click(await screen.findByRole("button", { name: "Article" }));
  fireEvent.change(screen.getByLabelText("Headline"), { target: { value: "Template publication" } });
  fireEvent.change(screen.getByLabelText("Summary"), { target: { value: "A preview for the draft." } });
  fireEvent.change(screen.getByLabelText("Article body"), { target: { value: "A manually written article." } });
  fireEvent.click(screen.getByRole("checkbox", { name: "OTT & Streaming" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Theatrical" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "bluesky" }));
  fireEvent.click(screen.getByRole("button", { name: "Save draft and preview" }));

  expect(await screen.findByText("Sections · Articles, OTT & Streaming, Theatrical")).toBeVisible();
  expect(screen.getByText("bluesky caption preview")).toBeVisible();
  expect(screen.queryByRole("link", { name: "Open X composer" })).toBeNull();
  expect(saved).toMatchObject({ templateId: "article", sections: ["ott", "theatrical"], destinations: ["bluesky"] });
  fireEvent.click(screen.getByRole("button", { name: "Publish on ReelCast and queue 1 destination" }));

  expect(await screen.findByRole("link", { name: "Open published article" })).toHaveAttribute("href", articleUrl);
  expect(screen.getByRole("link", { name: "Open X composer" })).toHaveAttribute(
    "href", "/api/v2/editorial/articles/" + id + "/x-compose?text=Template+publication",
  );
  expect(await screen.findByRole("link", { name: "bluesky · pending" })).toHaveAttribute("href", "/v2/publishing/deliveries/72");
  expect(fetch).toHaveBeenCalledWith(base + "/" + id + "/publish", {
    method: "POST", headers: { "content-type": "application/json", "x-csrf-token": "admin-csrf" },
    body: JSON.stringify({ revision: 1 }),
  });
});

it("creates, hides and reorders homepage sections, previews the draft, publishes and restores", async () => {
  const base = "/api/v2/editorial/homepage";
  const spotlight = { id: "00000000-0000-4000-8000-000000000001", kind: "spotlight", title: "Featured spotlight", hidden: false };
  const articles = { id: "00000000-0000-4000-8000-000000000002", kind: "articles", title: "Articles", hidden: false };
  const version = { version: 1, publishedAt: snapshot.updatedAt, restoredFrom: null, sections: [spotlight, articles] };
  let layout = { revision: 1, draft: [spotlight, articles], live: version };
  const fetch = vi.fn(async (path: string, request?: RequestInit) => {
    const input = request?.body ? JSON.parse(String(request.body)) : {};
    if (path === "/api/session") return Response.json(session);
    if (path === base) return Response.json({ data: layout });
    if (path === base + "/versions") return Response.json({ data: [version], nextCursor: null });
    if (path === base + "/preview") return Response.json({
      data: { sections: input.sections.filter((section: { hidden: boolean }) => !section.hidden), unavailable: [] },
    });
    if (path === base + "/draft") {
      layout = { ...layout, revision: 2, draft: input.sections };
      return Response.json({ data: { revision: layout.revision, draft: layout.draft } });
    }
    if (path === base + "/publish") {
      layout = { ...layout, revision: 3, live: { ...version, version: 2, sections: layout.draft } };
      return Response.json({ data: layout });
    }
    if (path === base + "/versions/1") return Response.json({
      data: { version: 1, sections: version.sections, unavailable: [] },
    });
    if (path === base + "/versions/1/restore") {
      layout = { ...layout, revision: 4, live: { ...version, version: 3 } };
      return Response.json({ data: layout });
    }
    throw new Error("Unexpected API path " + path);
  });
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("confirm", () => true);
  renderAdmin("/v2/editorial/homepage");

  fireEvent.change(await screen.findByRole("combobox", { name: "Section type" }), { target: { value: "text" } });
  fireEvent.click(screen.getByRole("button", { name: "Add section" }));
  fireEvent.click(screen.getByRole("button", { name: "Move Text and link up" }));
  fireEvent.click(screen.getByRole("button", { name: "Hide Featured spotlight" }));
  fireEvent.click(screen.getByRole("button", { name: "Preview draft" }));
  const preview = await screen.findByRole("region", { name: "Draft preview" });
  expect(await within(preview).findByRole("heading", { name: "Text and link" })).toBeVisible();
  expect(within(preview).getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent))
    .toEqual(["Draft preview", "Text and link", "Articles"]);
  expect(screen.getByRole("button", { name: "Publish layout" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Mobile" }));
  expect(screen.getByRole("button", { name: "Mobile" })).toHaveAttribute("aria-pressed", "true");

  fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
  expect(await screen.findByText("Draft saved.")).toBeVisible();
  expect(layout.draft.map(({ kind, hidden }) => [kind, hidden]))
    .toEqual([["spotlight", true], ["text", false], ["articles", false]]);
  fireEvent.click(screen.getByRole("button", { name: "Publish layout" }));
  expect(await screen.findByText("Published version 2.")).toBeVisible();
  expect(screen.getByText("Live version 2")).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "Preview version 1" }));
  fireEvent.click(await screen.findByRole("button", { name: "Restore version 1" }));
  expect(await screen.findByText("Live version 3")).toBeVisible();
  expect(screen.getByText(/Saved draft differs from live/)).toBeVisible();
  expect(fetch).toHaveBeenCalledWith(base + "/versions/1/restore", {
    method: "POST", headers: { "content-type": "application/json", "x-csrf-token": "admin-csrf" },
    body: JSON.stringify({ revision: 3 }),
  });
});

function stubChartSize() {
  vi.stubGlobal("ResizeObserver", class implements ResizeObserver {
    constructor(private readonly callback: ResizeObserverCallback) {}
    observe(target: Element) {
      this.callback([{ target, contentRect: { width: 720, height: 224 } } as ResizeObserverEntry], this);
    }
    unobserve() {}
    disconnect() {}
  });
}

it("filters Audience dates, opens source and geography drill-downs, and toggles comparison", async () => {
  stubChartSize();
  const base = "/api/v2/analytics/audience";
  const metrics = { visitors: 2, sessions: 4, pageviews: 8 };
  const previous = { visitors: 2, sessions: 2, pageviews: 2 };
  const pair = { current: metrics, previous };
  const from = "2026-04-03";
  const to = "2026-04-04";
  const source = { key: "utm:facebook", label: "facebook", ...pair };
  const fetch = vi.fn(async (path: string) => {
    if (path === "/api/session") return Response.json(session);
    if (!path.startsWith(base)) throw new Error("Unexpected API path " + path);
    const params = new URLSearchParams(path.split("?")[1]);
    const compare = params.get("compare") === "previous";
    return Response.json({
      current: { from: params.get("from"), to: params.get("to") },
      previous: compare ? { from: "2026-04-01", to: "2026-04-02" } : null,
      firstRecordedAt: "2026-04-01T00:00:00Z", comparisonCovered: compare, partial: false,
      summary: { current: metrics, previous: compare ? previous : null },
      daily: [{ day: from, previousDay: compare ? "2026-04-01" : null, current: metrics, previous: compare ? previous : null }],
      breakdowns: {
        sources: [source], pages: [{ key: "/reviews", label: "/reviews", ...pair }],
        countries: [{ key: "IN", label: "IN", ...pair }],
        cities: params.has("country") ? [{ key: "Mumbai", label: "Mumbai", ...pair }] : [],
        campaigns: params.has("source") ? [{ key: "weekly", label: "weekly", ...pair }] : [],
      },
    });
  });
  vi.stubGlobal("fetch", fetch);
  const history = renderAdmin("/v2/analytics/audience?from=" + from + "&to=" + to);

  const sessions = await screen.findByRole("region", { name: "Sessions started" });
  expect(within(sessions).getByText("4")).toBeVisible();
  expect(within(sessions).getByText("Previous 2")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2026-04-02" } });
  fireEvent.click(screen.getByRole("button", { name: "Apply dates" }));
  await waitFor(() => expect(history.location.search).toContain("from=2026-04-02"));

  fireEvent.click(await screen.findByRole("link", { name: /facebook/ }));
  fireEvent.click(await screen.findByRole("link", { name: "weekly" }));
  await waitFor(() => expect(history.location.search).toContain("campaign=weekly"));

  fireEvent.click(await screen.findByRole("link", { name: "/reviews" }));
  await screen.findByRole("link", { name: "Clear Page filter" });
  fireEvent.click(await screen.findByRole("link", { name: "India" }));
  await screen.findByRole("link", { name: "Clear Country filter" });
  fireEvent.click(await screen.findByRole("link", { name: "Mumbai" }));
  await waitFor(() => expect(history.location.search).toContain("city=Mumbai"));
  expect(decodeURIComponent(history.location.search)).toContain("page=/reviews");

  fireEvent.click(screen.getByRole("checkbox", { name: "Compare previous period" }));
  await waitFor(() => expect(history.location.search).toContain("compare=off"));
  const current = await screen.findByRole("region", { name: "Sessions started" });
  expect(within(current).queryByText("Previous 2")).not.toBeInTheDocument();
  fireEvent.click(await screen.findByRole("link", { name: "Clear Source filter" }));
  await waitFor(() => expect(history.location.search).not.toContain("campaign="));
  expect(history.location.search).toContain("city=Mumbai");
});

it("preserves period filters across publisher, article, OTT platform, and city drill-downs", async () => {
  stubChartSize();
  const path = "/api/v2/analytics/content";
  const id = "1cb89e98-910a-4994-8e5a-db2f3a3959fd";
  const from = "2026-04-03";
  const to = "2026-04-04";
  const article = {
    id, title: "A tracked article", publisher: "Some Publisher",
    url: "https://reelcast.therama.dev/article/" + id, publishedAt: "2026-03-12T08:00:00Z",
  };
  const count = { count: 2, originals: 1, matched: 1, needsReview: 1 };
  const reach = { views: 8, visitors: 5 };
  const fetch = vi.fn(async (url: string) => {
    if (url === "/api/session") return Response.json(session);
    if (!url.startsWith(path + "?")) throw new Error("Unexpected API path " + url);
    const params = new URLSearchParams(url.split("?")[1]);
    const comparison = params.get("compare") === "previous";
    const group = (key: string, label: string, title: string) => ({
      totals: { current: count, previous: comparison ? count : null }, daily: [],
      groups: [{ key, label, current: count, previous: comparison ? count : null }],
      items: [{ id: key, title, label, day: from, bucket: "current", matched: true, review: true }],
    });
    return Response.json({
      siteUrl: "https://reelcast.therama.dev", current: { from: params.get("from"), to: params.get("to") },
      previous: comparison ? { from: "2026-04-01", to: "2026-04-02" } : null,
      partial: false, publishing: group("Some Publisher", "Some Publisher", "Latest published story"),
      reach: {
        totals: { current: reach, previous: comparison ? reach : null }, daily: [],
        firstRecordedAt: "2026-03-12T08:00:00Z", comparisonCovered: true,
        article: params.has("article") ? article : null,
        articles: [{ ...article, current: reach, previous: comparison ? reach : null }],
      },
      ott: group("stream", "Stream service", params.has("platform") ? "Release on selected platform" : "Release A"),
      theatrical: group("pune", "Pune", params.has("city") ? "Release in selected city" : "Theatrical release A"),
    });
  });
  vi.stubGlobal("fetch", fetch);
  const history = renderAdmin("/v2/analytics/content?from=" + from + "&to=" + to);

  expect(await screen.findByRole("heading", { name: "Content & Reach" })).toBeVisible();
  fireEvent.click(await screen.findByRole("link", { name: /^Some Publisher$/ }));
  await screen.findByRole("link", { name: "Clear Publisher filter" });
  fireEvent.click(await screen.findByRole("link", { name: "A tracked article" }));
  expect(await screen.findByRole("link", { name: "Explore this article in Audience" })).toHaveAttribute(
    "href", expect.stringContaining("page=%2Farticle%2F" + id),
  );
  fireEvent.click(await screen.findByRole("link", { name: "Stream service" }));
  expect(await screen.findByText("Release on selected platform")).toBeVisible();
  fireEvent.click(await screen.findByRole("link", { name: "Pune" }));
  expect(await screen.findByText("Release in selected city")).toBeVisible();

  fireEvent.click(screen.getByRole("checkbox", { name: "Compare previous period" }));
  await waitFor(() => expect(history.location.search).toContain("compare=off"));
  const params = new URLSearchParams(history.location.search);
  expect(Object.fromEntries(params)).toMatchObject({
    from, to, publisher: "Some Publisher", article: id, platform: "stream", city: "pune",
  });
});

it("compares Social platform outcomes, pages deliveries and returns from a delivery with the filters intact", async () => {
  stubChartSize();
  const path = "/api/v2/analytics/social";
  const formRoute = "/v2/analytics/social";
  const from = "2026-04-03";
  const to = "2026-04-04";
  const first = {
    id: "42", title: "A post that needs checking", destination: "bluesky", status: "failed", outcome: "uncertain",
    attempts: 1, createdAt: snapshot.updatedAt, sentAt: null, lastError: "Connection interrupted.",
    eventKey: "article:fixture", version: "1:0", retryBlocked: null,
  };
  const second = { ...first, id: "41", title: "Another delivery" };
  const current = { posted: 2, queued: 2, sent: 1, pending: 0, sending: 0, failed: 1, uncertain: 0 };
  const previous = { posted: 0, queued: 1, sent: 0, pending: 0, sending: 0, failed: 0, uncertain: 1 };
  const fetch = vi.fn(async (url: string) => {
    if (url === "/api/session") return Response.json(session);
    if (url === "/api/v2/publishing/deliveries/42") return Response.json({ data: first });
    if (url.startsWith(path + "/deliveries?")) {
      const params = new URLSearchParams(url.split("?")[1]);
      if (params.get("outcome") !== "uncertain" || params.get("period") !== "previous") {
        return Response.json({ data: [], nextCursor: null });
      }
      return Response.json(params.has("cursor")
        ? { data: [second], nextCursor: null }
        : { data: [first], nextCursor: "next-page" });
    }
    if (url.startsWith(path + "?")) return Response.json({
      current: { from, to }, previous: { from: "2026-04-01", to: "2026-04-02" }, partial: false,
      totals: { current, previous },
      platforms: [{ destination: "bluesky", configured: true, current, previous }],
      daily: [{ day: from, previousDay: "2026-04-01", current, previous }],
    });
    throw new Error("Unexpected API path " + url);
  });
  vi.stubGlobal("fetch", fetch);
  const history = renderAdmin(formRoute + "?from=" + from + "&to=" + to);

  fireEvent.click(await screen.findByRole("link", { name: "Bluesky previous needs verification" }));
  expect(await screen.findByRole("link", { name: first.title })).toBeVisible();
  expect(screen.getByRole("combobox", { name: "Delivery period" })).toHaveValue("previous");
  expect(screen.getByRole("combobox", { name: "Outcome" })).toHaveValue("uncertain");
  fireEvent.click(screen.getByRole("button", { name: "Load more deliveries" }));
  expect(await screen.findByRole("link", { name: second.title })).toBeVisible();

  fireEvent.click(screen.getByRole("link", { name: first.title }));
  expect(await screen.findByRole("heading", { name: first.title })).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("Needs verification");
  const back = screen.getByRole("link", { name: "Social analytics" });
  expect(back).toHaveAttribute("href", expect.stringContaining("platform=bluesky"));
  fireEvent.click(back);
  expect(await screen.findByRole("heading", { name: "Social" })).toBeVisible();
  const params = new URLSearchParams(history.location.search);
  expect(Object.fromEntries(params)).toMatchObject({ from, to, platform: "bluesky", period: "previous", outcome: "uncertain" });
  expect(await screen.findByRole("link", { name: first.title })).toBeVisible();
});

it("filters Operations history and returns from runs and related deliveries with the filters intact", async () => {
  const delivery = {
    id: "85", title: "Weekly roundup", destination: "bluesky", eventType: "article.created",
    outcome: "uncertain", status: "failed", attempts: 2, manualRetryCount: 0,
    createdAt: "2026-04-03T10:00:00Z", eventKey: "article:roundup", retryBlocked: null, version: "2:0",
  };
  const run = {
    id: "42", job: "ott", trigger: "cron", status: "partial", startedAt: "2026-04-03T10:00:00Z",
    finishedAt: "2026-04-03T10:03:00Z", durationSec: 180, metrics: { "Releases stored": 5 },
    evidence: [{ label: "Example source", status: "partial", counts: { Errors: 1 }, error: "The operation timed out or was interrupted." }],
    roundupUrl: "https://reelcast.therama.dev/article/roundup", deliveries: [delivery],
  };
  const fetch = vi.fn(async (url: string) => {
    const [path, query] = url.split("?");
    const filters = new URLSearchParams(query);
    if (path === "/api/session") return Response.json(session);
    if (path === "/api/v2/operations/runs") return Response.json({
      data: !filters.has("cursor") ? [run] : [{ ...run, id: "41" }],
      nextCursor: !filters.has("cursor") ? "next" : null,
    });
    if (path === "/api/v2/operations/runs/ott/42") return Response.json({ data: run });
    if (path === "/api/v2/operations/deliveries") return Response.json({ data: [delivery], nextCursor: null });
    if (path === "/api/v2/publishing/deliveries/85") return Response.json({ data: delivery });
    throw new Error("Unexpected API path " + url);
  });
  vi.stubGlobal("fetch", fetch);
  const history = renderAdmin("/v2/operations?from=2026-04-03&to=2026-04-04");

  fireEvent.change(await screen.findByLabelText("Job"), { target: { value: "ott" } });
  await waitFor(() => expect(screen.getByLabelText("Job")).toHaveValue("ott"));
  fireEvent.change(screen.getByLabelText("Status"), { target: { value: "partial" } });
  await waitFor(() => {
    const filters = new URLSearchParams(history.location.search);
    expect(filters.get("status")).toBe("partial");
    expect(filters.get("job")).toBe("ott");
  });
  fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
  expect(await screen.findByRole("link", { name: "OTT harvest #41" })).toBeVisible();
  fireEvent.click(screen.getByRole("link", { name: "OTT harvest #42" }));
  expect(await screen.findByRole("heading", { name: "Example source" })).toBeVisible();
  fireEvent.click(screen.getByRole("link", { name: "Bluesky #85" }));
  expect(await screen.findByRole("heading", { name: "Weekly roundup" })).toBeVisible();
  fireEvent.click(screen.getByRole("link", { name: "Run details" }));
  expect(await screen.findByRole("heading", { name: "OTT harvest #42" })).toBeVisible();
  fireEvent.click(screen.getByRole("link", { name: "Run history" }));
  expect(await screen.findByLabelText("Status")).toHaveValue("partial");
  expect(screen.getByLabelText("Start date")).toHaveValue("2026-04-03");

  fireEvent.click(screen.getByRole("link", { name: "Deliveries" }));
  fireEvent.change(await screen.findByLabelText("Platform"), { target: { value: "bluesky" } });
  await waitFor(() => expect(screen.getByLabelText("Platform")).toHaveValue("bluesky"));
  fireEvent.change(screen.getByLabelText("Status"), { target: { value: "uncertain" } });
  await waitFor(() => expect(screen.getByLabelText("Status")).toHaveValue("uncertain"));
  fireEvent.click(await screen.findByRole("link", { name: "Weekly roundup" }));
  expect(await screen.findByRole("heading", { name: "Weekly roundup" })).toBeVisible();
  fireEvent.click(screen.getByRole("link", { name: "Delivery history" }));
  expect(await screen.findByLabelText("Platform")).toHaveValue("bluesky");
  expect(screen.getByLabelText("Status")).toHaveValue("uncertain");
  expect(screen.getByLabelText("End date")).toHaveValue("2026-04-04");
});

it("filters RSS subscriptions and opens the source's poll errors and lifecycle", async () => {
  const archived = {
    sourceName: "Example Cinema Feed", sourceType: "announcement", sourceKey: "cinema", feedHost: "example.test",
    status: "unsubscribed", subscribedAt: "2026-04-01T09:00:00Z", unsubscribedAt: "2026-04-03T09:00:00Z",
    deletedAt: null, reason: "no_data_48h", lastPollAt: "2026-04-02T22:00:00Z",
    lastDataAt: null, pollHealth: "down", pollEvidence: "current",
  };
  const fetch = vi.fn(async (path: string) => {
    if (path === "/api/session") return Response.json(session);
    if (path === "/api/v2/operations/sources") return Response.json({ data: [
      archived, { ...archived, sourceName: "Other Feed", sourceType: "ott_release", status: "active", pollHealth: "healthy" },
    ] });
    if (path === "/api/v2/operations/sources/announcement/cinema") return Response.json({ data: {
      ...archived, polls: [], agents: [{ id: 10, name: "Cinema", status: "down", polls: [
        { at: archived.lastPollAt, status: "failed", items: null, error: "Upstream returned HTTP 503" },
        { at: "2026-04-02T21:30:00Z", status: "success", items: 0, error: null },
      ] }],
    } });
    throw new Error("Unexpected API path " + path);
  });
  vi.stubGlobal("fetch", fetch);
  const history = renderAdmin("/v2/operations/sources");
  expect(await screen.findByRole("link", { name: "Other Feed" })).toBeVisible();
  fireEvent.change(screen.getByLabelText("Subscription status"), { target: { value: "unsubscribed" } });
  await waitFor(() => expect(screen.queryByRole("link", { name: "Other Feed" })).not.toBeInTheDocument());
  fireEvent.change(screen.getByLabelText("Poll health"), { target: { value: "down" } });
  await waitFor(() => expect(new URLSearchParams(history.location.search).get("health")).toBe("down"));
  fireEvent.click(screen.getByRole("link", { name: "Example Cinema Feed" }));
  expect(await screen.findByRole("heading", { name: "Example Cinema Feed" })).toBeVisible();
  const table = screen.getByRole("table", { name: "Cinema polls" });
  expect(within(table).getByText("Upstream returned HTTP 503")).toBeVisible();
  expect(within(table).getByText("0")).toBeVisible();
  expect(screen.getByText("The lifecycle policy recorded a period without new data.")).toBeVisible();
  fireEvent.click(within(screen.getByRole("main")).getByRole("link", { name: "Sources & RSS" }));
  expect(await screen.findByLabelText("Subscription status")).toHaveValue("unsubscribed");
  expect(screen.getByLabelText("Poll health")).toHaveValue("down");
});

it("filters AI reliability and drills into sanitized provider issue evidence", async () => {
  stubChartSize();
  const metric = { requests: 7, trackedRequests: 3, retries: 2, errors: 1, failures: 1, tasks: 4 };
  const report = {
    from: "2026-04-01", to: "2026-04-05", today: "2026-04-05",
    totals: metric,
    groups: [{ provider: "gemini", pipeline: "ott_release", ...metric }],
    daily: [{ day: "2026-04-05", ...metric }],
    quotas: [],
  };
  const issue = {
    id: "8", provider: "gemini", pipeline: "ott_release", phase: "request_error", category: "rate_limit",
    httpStatus: 429, requestNumber: 2, day: "2026-04-05", happenedAt: "2026-04-05T02:00:00Z", runId: "12",
    sourceKey: "fixture", recordId: null, articleUrl: null,
  };
  const fetch = vi.fn(async (url: string) => {
    const [path, query] = url.split("?");
    if (path === "/api/session") return Response.json(session);
    if (path === "/api/v2/operations/ai-reliability") return Response.json(report);
    if (path === "/api/v2/operations/ai-reliability/issues") {
      const params = new URLSearchParams(query);
      expect(params.get("provider")).toBe("gemini");
      expect(params.get("pipeline")).toBe("ott_release");
      expect(params.get("phase")).toBe("request_error");
      return Response.json({ data: [issue], nextCursor: null });
    }
    throw new Error("Unexpected API path " + url);
  });
  vi.stubGlobal("fetch", fetch);
  renderAdmin("/v2/operations/ai-reliability?provider=gemini");
  expect(await screen.findByLabelText("Provider")).toHaveValue("gemini");
  fireEvent.change(screen.getByLabelText("Pipeline"), { target: { value: "ott_release" } });
  await waitFor(() => expect(screen.getByLabelText("Pipeline")).toHaveValue("ott_release"));
  expect(await screen.findByText(/3 of 7 requests have retry tracking/)).toBeVisible();
  fireEvent.click(screen.getByRole("link", { name: "Inspect request errors" }));
  expect(await screen.findByRole("heading", { name: "Rate limit or quota · HTTP 429" })).toBeVisible();
  expect(screen.getByRole("link", { name: "OTT harvest #12" })).toHaveAttribute("href", "/v2/operations/runs/ott/12");
  fireEvent.click(within(screen.getByRole("main")).getByRole("link", { name: "AI Reliability" }));
  expect(await screen.findByLabelText("Provider")).toHaveValue("gemini");
  expect(screen.getByLabelText("Pipeline")).toHaveValue("ott_release");
});

it("opens TMDB candidate evidence, approves the reviewed version, and filters resolved suggestions", async () => {
  const path = "/api/v2/operations/tmdb-matching";
  const review = {
    reviewId: "Zml4dHVyZQ", queryTitle: "Catalog Movie", version: "2026-04-03T10:45:22.000123Z",
    status: "pending", generatedAt: "2026-04-03T10:45:22.000Z", reviewedAt: null,
    currentTmdbId: 100, currentTmdbTitle: "Old Movie", currentConfidence: 0.6, mappingStatus: "low_confidence",
    suggestedTmdbId: 200, suggestedTmdbTitle: "New Movie", provider: "gemini", model: "fixture",
    rationale: "The original title and release year match.", inputEvidence: { language: "Tamil", releaseDate: "2026-04-03" },
    candidates: [{ id: 200, title: "New Movie", releaseDate: "2026-04-03", originalLanguage: "ta", score: 0.72 }],
  };
  const resolved = { ...review, status: "approved", mappingStatus: "manual", reviewedAt: "2026-04-03T11:00:00Z" };
  let approved = false;
  const fetch = vi.fn(async (url: string, request?: RequestInit) => {
    if (url === "/api/session") return Response.json(session);
    if (url === path + "?status=pending") return Response.json({ data: approved ? [] : [review], nextCursor: null });
    if (url === path + "?status=resolved") return Response.json({ data: [resolved], nextCursor: null });
    if (url === path + "/" + review.reviewId) {
      if (request?.method === "POST") approved = true;
      return Response.json({ data: approved ? resolved : review });
    }
    throw new Error("Unexpected API path " + url);
  });
  vi.stubGlobal("fetch", fetch);
  renderAdmin("/v2/operations/tmdb-matching");
  fireEvent.click(await screen.findByRole("link", { name: "Catalog Movie" }));
  expect(await screen.findByText("The original title and release year match.")).toBeVisible();
  expect(within(screen.getByRole("table", { name: "Candidate matches" })).getByText("72%")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Approve suggestion" }));
  expect(fetch.mock.calls.some(([, request]) => request?.method === "POST")).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Confirm approval" }));
  expect(await screen.findByText(/^Approved ·/)).toBeVisible();
  expect(fetch).toHaveBeenCalledWith(path + "/" + review.reviewId, {
    method: "POST", headers: { "content-type": "application/json", "x-csrf-token": "admin-csrf" },
    body: JSON.stringify({ decision: "approve", version: review.version }),
  });
  fireEvent.click(within(screen.getByRole("main")).getByRole("link", { name: "TMDB Matching" }));
  expect(await screen.findByText("No suggestions match this status.")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Suggestion status"), { target: { value: "resolved" } });
  fireEvent.click(await screen.findByRole("link", { name: "Catalog Movie" }));
  expect(await screen.findByText(/^Approved ·/)).toBeVisible();
  fireEvent.click(within(screen.getByRole("main")).getByRole("link", { name: "TMDB Matching" }));
  expect(await screen.findByLabelText("Suggestion status")).toHaveValue("resolved");
});

it("filters Actor Review and shows ranked scores and historical evidence without write actions", async () => {
  const path = "/api/v2/operations/actor-review";
  const actorId = "00000000-0000-4000-8000-000000000123";
  const historicalId = "00000000-0000-4000-8000-000000000124";
  const row = {
    id: actorId, mentionName: "Vijay", normalizedName: "vijay", status: "ambiguous", confidence: 0.72, extractor: "llm",
    createdAt: "2026-04-03T10:00:00Z", announcementTitle: "Cinema Story", sourceSlug: "fixture-feed",
    candidateId: 123, candidateName: "Vijay", articleUrl: null, cachedProfile: null,
    scoreBreakdown: { nameSimilarity: 1, titleOverlap: 0, semantic: null, total: 0.72 },
  };
  const evidence = {
    recordedAt: row.createdAt, query: "Vijay", origin: "cache", reason: "close_scores", expectedLanguages: ["ta"],
    extractedTitles: [], thresholds: { autoTag: 0.6, review: 0.38, minMargin: 0.08 },
    weights: { nameSimilarity: 0.36, titleOverlap: 0.24, department: 0.14, popularity: 0.12, language: 0.08, semantic: 0.06 },
    margin: 0.02, candidates: [
      { id: 123, name: "Vijay", department: "Acting", aliases: ["Joseph Vijay"], credits: ["Leo"], languages: ["ta"],
        matchedCredit: null, breakdown: row.scoreBreakdown },
      { id: 124, name: "Vijay Kumar", department: "Acting", aliases: [], credits: [], languages: [],
        matchedCredit: null, breakdown: { ...row.scoreBreakdown, total: 0.70 } },
    ],
  };
  const historical = { ...row, id: historicalId, mentionName: "Historical mention", evidence: null };
  const fetch = vi.fn(async (url: string, request?: RequestInit) => {
    const [base, query] = url.split("?");
    expect(request?.method ?? "GET").toBe("GET");
    if (url === "/api/session") return Response.json(session);
    if (base === path) return Response.json({ data: query ? [row, historical] : [row], nextCursor: null });
    if (base === path + "/" + actorId) return Response.json({ data: { ...row, evidence } });
    if (base === path + "/" + historicalId) return Response.json({ data: historical });
    throw new Error("Unexpected API path " + url);
  });
  vi.stubGlobal("fetch", fetch);
  const history = renderAdmin("/v2/operations/actor-review");
  fireEvent.change(await screen.findByLabelText("Status"), { target: { value: "all" } });
  fireEvent.change(screen.getByLabelText("Search"), { target: { value: "fixture" } });
  fireEvent.change(screen.getByLabelText("Minimum score (%)"), { target: { value: "70" } });
  fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));
  await waitFor(() => {
    const params = new URLSearchParams(history.location.search);
    expect(params.get("q")).toBe("fixture");
    expect(params.get("minConfidence")).toBe("70");
    expect(params.get("status")).toBe("all");
  });
  fireEvent.click(await screen.findByRole("link", { name: /^Vijay$/ }));
  expect(await screen.findByText("The leading scores were too close for automatic verification.")).toBeVisible();
  expect(screen.getByRole("link", { name: "Vijay Kumar" })).toHaveAttribute("href", "https://www.themoviedb.org/person/124");
  expect(screen.queryByRole("button", { name: /approve|reject/i })).not.toBeInTheDocument();
  fireEvent.click(within(screen.getByRole("main")).getByRole("link", { name: "Actor Review" }));
  expect(await screen.findByLabelText("Minimum score (%)")).toHaveValue(70);
  fireEvent.click(await screen.findByRole("link", { name: "Historical mention" }));
  expect(await screen.findByRole("heading", { name: "Recorded score breakdown" })).toBeVisible();
  expect(screen.getByText("This older entry contains the top score and any linked profile.")).toBeVisible();
});

it("filters catalog coverage and restores the selected gap after a title drill-down", async () => {
  const path = "/api/v2/catalog/coverage";
  const film = {
    id: "fixture-film", catalog: "theatrical", title: "Example Film", mediaType: "movie",
    releaseState: "now_showing", releaseDate: null, platformName: null, season: null,
    ratingGaps: ["imdb"], metadataGaps: ["releaseDate"], ratingStatus: "checked",
  };
  const detail = {
    ...film, tmdbId: 122, tmdbTitle: "Example Film", tmdbConfidence: 0.86, matchReviewId: null,
    matchStatus: "matched", imdbId: null, imdb: null, metacritic: 0, tomatometer: 0, popcornmeter: 70,
    ratingsFetchedAt: "2026-04-05T02:00:00Z", hasPoster: true, languages: ["Tamil"], genres: ["Drama"],
    runtimeMin: 110, certificate: "U", dateNeedsReview: false, lastSeenAt: "2026-04-05T02:00:00Z",
    observations: [], cities: [{ city: "Chennai", phase: "now_showing", releaseDate: null }],
  };
  const fetch = vi.fn(async (url: string) => {
    const [base, query] = url.split("?");
    const params = new URLSearchParams(query);
    if (url === "/api/session") return Response.json(session);
    if (base === path) return Response.json({
      data: params.get("catalog") === "theatrical" ? [film] : [], nextCursor: null,
      counts: { total: 1, eligible: 1, missingRatings: 1, missingMetadata: 1 },
    });
    if (base === path + "/detail" && params.get("id") === film.id) return Response.json({ data: detail });
    throw new Error("Unexpected API path " + url);
  });
  vi.stubGlobal("fetch", fetch);
  renderAdmin("/v2/catalog/coverage");
  fireEvent.change(await screen.findByLabelText("Catalog"), { target: { value: "theatrical" } });
  fireEvent.change(screen.getByLabelText("Coverage gap"), { target: { value: "imdb" } });
  fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));
  fireEvent.click(await screen.findByRole("link", { name: "Example Film" }));
  expect(await screen.findByRole("heading", { name: "Example Film" })).toBeVisible();
  expect(screen.getByText("0 / 100")).toBeVisible();
  expect(screen.getByText("0%")).toBeVisible();
  expect(screen.getByText("Chennai")).toBeVisible();
  fireEvent.click(within(screen.getByRole("main")).getByRole("link", { name: "Ratings & Catalog Coverage" }));
  expect(await screen.findByLabelText("Catalog")).toHaveValue("theatrical");
  expect(screen.getByLabelText("Coverage gap")).toHaveValue("imdb");
});

it("links an uncertain delivery and queues a separate one-platform repost", async () => {
  const base = "/api/v2/publishing/deliveries/42";
  const initial = {
    id: "42", title: "Recovery story", destination: "bluesky", status: "failed", outcome: "uncertain",
    version: "2:0", attempts: 2, createdAt: snapshot.updatedAt, lastError: "Publish attempt interrupted; outcome unknown",
    eventKey: "article:fixture", postUrl: null,
  };
  const verified = { ...initial, status: "sent", outcome: "sent", postVerifiedAt: snapshot.updatedAt,
    repostDestinations: ["instagram"], postUrl: "https://bsky.app/profile/reelcast.bsky.social/post/example" };
  let current: typeof initial | typeof verified = initial;
  const fetch = vi.fn(async (url: string, request?: RequestInit) => {
    if (url === "/api/session") return Response.json(session);
    if (url === base) return Response.json({ data: current });
    if (url === base + "/link-post") {
      expect(JSON.parse(String(request?.body))).toEqual({ version: "2:0", postUrl: verified.postUrl, confirmedExisting: true });
      current = verified;
      return Response.json({ data: verified });
    }
    if (url === base + "/repost") {
      expect(JSON.parse(String(request?.body))).toEqual({ version: "2:0", destination: "instagram", requestId: expect.any(String) });
      return Response.json({ data: { ...verified, id: "43", status: "pending", destination: "instagram", repostOfDeliveryId: "42" } }, { status: 202 });
    }
    throw new Error("Unexpected API path " + url);
  });
  vi.stubGlobal("fetch", fetch);
  renderAdmin("/v2/publishing/deliveries/42");
  const permalink = await screen.findByLabelText("Post permalink");
  expect(screen.getByRole("button", { name: "Link verified post" })).toBeDisabled();
  fireEvent.change(permalink, { target: { value: verified.postUrl } });
  fireEvent.click(screen.getByLabelText(/I opened the post and verified/));
  fireEvent.click(screen.getByRole("button", { name: "Link verified post" }));
  expect(await screen.findByRole("link", { name: "Open published post" })).toHaveAttribute("href", verified.postUrl);
  fireEvent.change(screen.getByLabelText("Repost destination"), { target: { value: "instagram" } });
  fireEvent.click(screen.getByLabelText(/I want to queue a separate post/));
  fireEvent.click(screen.getByRole("button", { name: "Queue repost" }));
  expect(await screen.findByRole("link", { name: "Open delivery #43" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Open published post" })).toBeVisible();
  expect(fetch.mock.calls.filter(([, request]) => request?.method === "POST")).toHaveLength(2);
});

it("can manage FeaturePlus for an original without changing its placement", async () => {
  const article = { id: "test-original", title: "An Original", source: "ReelCast", ready: true, featured: false,
    placement: "removed", articleUrl: "https://reelcast.therama.dev/article/test-original", featurePlusEligible: true, featurePlus: false };
  let featurePlus = false;
  const fetch = vi.fn(async (url: string, request?: RequestInit) => {
    if (url === "/api/session") return Response.json(session);
    if (url.startsWith("/api/v2/editorial/featured?")) return Response.json({ data: url.includes("view=originals") ? [{ ...article, featurePlus }] : [], nextOffset: null });
    if (url === "/api/v2/editorial/featured/test-original/feature-plus") {
      expect(request?.method).toBe("PUT");
      featurePlus = JSON.parse(String(request?.body)).enabled;
      return Response.json({ data: { ...article, featurePlus } });
    }
    throw new Error("Unexpected API path " + url);
  });
  vi.stubGlobal("fetch", fetch);
  renderAdmin("/v2/editorial/featured");
  fireEvent.click(await screen.findByRole("button", { name: "ReelCast originals" }));
  fireEvent.click(await screen.findByRole("button", { name: "Enable FeaturePlus" }));
  expect(await screen.findByRole("button", { name: "Clear FeaturePlus" })).toBeVisible();
  expect(screen.getByText(/Removed manually/)).toBeVisible();
});

it("generates an English video with the selected voice and shows its job history", async () => {
  const base = "/api/v2/editorial/videos";
  const article = { articleId: "article-test", title: "Friday screening", publisher: "Source",
    articleUrl: "https://reelcast.test/article/article-test", imageUrl: "https://images.test/film.jpg", summary: "A screening opens Friday." };
  const job = { id: "10000000-0000-4000-8000-000000000001", articleId: article.articleId, title: article.title, voice: "af_heart", status: "completed", stage: "validation",
    createdAt: "2026-12-11T08:00:00Z", attemptCount: 1, claudeModel: "claude-test", promptVersion: "en-v1",
    artifact: { path: "job-test/video.mp4", duration: 58, timedWords: 112 } };
  let generated = false;
  const fetch = vi.fn(async (path: string, _request?: RequestInit) => {
    if (path === "/api/session") return Response.json(session);
    if (path.startsWith(base + "/articles?")) return Response.json({ data: [article], nextOffset: null });
    if (path === base + "/jobs") return Response.json({ data: generated ? [job] : [], nextCursor: null, enabled: true,
      voices: [{ id: "am_michael", label: "Michael" }, { id: "af_heart", label: "Heart" }], defaultVoice: "am_michael" });
    if (path === base + "/articles/" + article.articleId + "/generate") {
      generated = true;
      return Response.json({ data: job }, { status: 202 });
    }
    if (path === base + "/jobs/" + job.id) return Response.json({ data: {
      ...job, script: { segments: [{ text: "The first screening opens Friday." }] },
    } });
    throw new Error("Unexpected API path " + path);
  });
  vi.stubGlobal("fetch", fetch);
  renderAdmin("/v2/editorial/videos");

  expect(await screen.findByRole("heading", { name: "Videos" })).toBeVisible();
  const select = screen.getByRole("region", { name: "Select an article" });
  expect(within(select).queryByRole("button", { name: "Generate video" })).not.toBeInTheDocument();
  fireEvent.click(await within(select).findByRole("button", { name: /Friday screening/ }));
  expect(within(select).getByText(article.summary)).toBeVisible();
  expect(generated).toBe(false);

  const button = await within(select).findByRole("button", { name: "Generate video" });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.change(within(select).getByRole("combobox", { name: "Narration voice" }), { target: { value: "af_heart" } });
  const image = new File(["test image bytes"], "replacement.png", { type: "image/png" });
  fireEvent.change(within(select).getByLabelText("Upload custom image"), { target: { files: [image] } });
  fireEvent.click(button);
  expect(await screen.findByText("58.0 seconds · 112 timed words")).toBeVisible();
  expect(screen.getByText("job-test/video.mp4")).toBeVisible();
  expect(screen.getByText("Narration voice · Heart")).toBeVisible();
  const request = fetch.mock.calls.find(([path]) => path.endsWith("/generate"))?.[1];
  expect(request?.headers).toMatchObject({ "x-csrf-token": session.csrf });
  const payload = JSON.parse(String(request?.body));
  expect(payload.requestId).toMatch(/^[a-f0-9-]{36}$/i);
  expect(payload.voice).toBe("af_heart");
  expect(payload.customImage).toBe("dGVzdCBpbWFnZSBieXRlcw==");
  expect(fetch.mock.calls.filter(([, request]) => request?.method === "POST")).toHaveLength(1);
});

it("opens the selected job directly and plays only the verified Nextcloud video", async () => {
  const id = "10000000-0000-4000-8000-000000000002";
  const base = "/api/v2/editorial/videos";
  const job = {
    id, title: "Saved screening video", status: "completed", stage: "validation", attemptCount: 1,
    createdAt: "2026-12-11T08:00:00Z", archiveStatus: "verified", archiveAttemptCount: 1,
    archiveVerifiedAt: "2026-12-11T08:02:00Z", artifact: { path: "local/video.mp4", duration: 52, timedWords: 106 },
    archiveAssets: { video: { path: "ReelCast/Videos/video.mp4", bytes: 1000 } },
  };
  const fetch = vi.fn(async (path: string) => {
    if (path === "/api/session") return Response.json(session);
    if (path.startsWith(base + "/articles?")) return Response.json({ data: [], nextOffset: null });
    if (path === base + "/jobs") return Response.json({ data: [job], nextCursor: null, enabled: true, archiveEnabled: true });
    if (path === base + "/jobs/" + id) return Response.json({ data: job });
    throw new Error("Unexpected API path " + path);
  });
  vi.stubGlobal("fetch", fetch);
  renderAdmin("/v2/editorial/videos?job=" + id);
  const video = await screen.findByLabelText("Saved video preview");
  expect(video).toHaveAttribute("src", base + "/jobs/" + id + "/preview");
  expect(screen.getByText("ReelCast/Videos/video.mp4")).toBeVisible();
  expect(screen.queryByRole("button", { name: /publish/i })).not.toBeInTheDocument();
});

it("binds an explicit Telegram simulation approval to the verified video and reviewed copy", async () => {
  const id = "10000000-0000-4000-8000-000000000004";
  const base = "/api/v2/editorial/videos";
  const videoSha = "a".repeat(64);
  const channel = "@reelcast_video_test";
  const job = {
    id, title: "Test screening", status: "completed", stage: "validation", attemptCount: 1,
    createdAt: "2026-12-11T08:00:00Z", archiveStatus: "verified", archiveAttemptCount: 1,
    artifact: { duration: 48, timedWords: 96, path: "worker/video.mp4" },
    archiveAssets: { video: { path: "ReelCast/Videos/video.mp4", bytes: 1700, sha256: videoSha } },
  };
  let approved: { caption: string; hashtags: string[] } | undefined;
  const fetch = vi.fn(async (path: string, request?: RequestInit) => {
    if (path === "/api/session") return Response.json(session);
    if (path.startsWith(base + "/articles?")) return Response.json({ data: [], nextOffset: null });
    if (path === base + "/jobs") return Response.json({ data: [job], nextCursor: null, enabled: true, archiveEnabled: true });
    if (path === base + "/jobs/" + id) return Response.json({ data: {
      ...job, telegramTest: { enabled: true, channel, approval: approved && {
        ...approved, channel, status: "simulated", attempts: 1, receipt: "telegram-mock-fixture",
      } },
    } });
    if (path === base + "/jobs/" + id + "/telegram-test/approve") {
      approved = JSON.parse(String(request?.body));
      expect(approved).toEqual({ archiveSha256: videoSha, channel, caption: "Edited caption", hashtags: ["#Film"] });
      expect(request?.headers).toMatchObject({ "x-csrf-token": session.csrf });
      return Response.json({ data: approved }, { status: 202 });
    }
    throw new Error("Unexpected API path " + path);
  });
  vi.stubGlobal("fetch", fetch);
  renderAdmin("/v2/editorial/videos?job=" + id);
  expect(await screen.findByLabelText("Saved video preview")).toBeInTheDocument();
  const review = await screen.findByRole("region", { name: "Telegram simulation" });
  const submit = within(review).getByRole("button", { name: "Approve & simulate" });
  expect(submit).toBeDisabled();
  fireEvent.click(within(review).getByRole("checkbox"));
  fireEvent.change(within(review).getByLabelText("Caption"), { target: { value: "Edited caption" } });
  fireEvent.change(within(review).getByLabelText("Hashtags"), { target: { value: "#Film #film" } });
  expect(submit).toBeDisabled();
  expect(approved).toBeUndefined();
  fireEvent.click(within(review).getByRole("checkbox"));
  fireEvent.click(submit);
  expect(await within(review).findByText("Telegram simulation succeeded")).toBeVisible();
  expect(within(review).getByText("Test receipt telegram-mock-fixture")).toBeVisible();
  expect(fetch.mock.calls.filter(([, request]) => request?.method === "POST")).toHaveLength(1);
});

it("keeps Instagram and Facebook approvals independent after previewing the verified video", async () => {
  const id = "10000000-0000-4000-8000-000000000009";
  const base = "/api/v2/editorial/videos";
  const articleUrl = "https://r.therama.dev/reel01";
  const sha256 = "a".repeat(64);
  const metaReels = [
    { destination: "instagram", accountId: "111", enabled: true, publication: null },
    { destination: "facebook", accountId: "222", enabled: true, eligible: false, publication: null },
  ];
  const job = { id, articleId: "source", shortArticleUrl: articleUrl, reelCaptionLimit: 2200, title: "Film news", status: "completed", stage: "validation",
    attemptCount: 1, archiveStatus: "verified", createdAt: "2026-12-11T04:00:00Z",
    artifact: { path: "fixture/video.mp4", duration: 40, timedWords: 50 },
    archiveAssets: { video: { sha256, path: "reels/video.mp4", bytes: 1024 } }, metaReels,
    eligibility: { facebook: { eligible: false, reason: "The saved video is outside the duration limit.",
      maxBytes: 64 * 1024 * 1024, minSeconds: 4, maxSeconds: 90 } } };
  const requestPath = base + "/jobs/" + id + "/meta-reels/approve";
  const fetch = vi.fn(async (path: string, request?: RequestInit) => {
    if (path === "/api/session") return Response.json(session);
    if (path.startsWith(base + "/articles?")) return Response.json({ data: [], nextOffset: null });
    if (path === base + "/jobs") return Response.json({ data: [job], nextCursor: null, enabled: true, archiveEnabled: true });
    if (path === base + "/jobs/" + id) return Response.json({ data: job });
    if (path === requestPath && request?.method === "POST") {
      return Response.json({ data: { status: "queued", caption: "Reviewed caption", accountId: "111" } }, { status: 202 });
    }
    throw new Error("Unexpected API path " + path);
  });
  vi.stubGlobal("fetch", fetch);
  renderAdmin("/v2/editorial/videos?job=" + id);
  const instagram = within(await screen.findByRole("region", { name: "Instagram Reels" }));
  const facebook = within(screen.getByRole("region", { name: "Facebook Reels" }));
  expect(screen.getByText(/outside the duration limit.*90 s/)).toBeVisible();
  expect(instagram.getByText(/https:\/\/r\.therama\.dev\/reel01/)).toBeVisible();
  const submit = instagram.getByRole("button", { name: "Approve & publish to Instagram Reels" });
  const approve = instagram.getByRole("checkbox");
  expect(submit).toBeDisabled();
  expect(approve).toBeDisabled();
  fireEvent.playing(screen.getByLabelText("Saved video preview"));
  fireEvent.click(approve);
  expect(submit).toBeEnabled();
  expect(facebook.getByRole("button", { name: "Approve & publish to Facebook Reels" })).toBeDisabled();
  fireEvent.change(instagram.getByRole("textbox", { name: "Caption and hashtags" }), { target: { value: "Reviewed caption" } });
  expect(submit).toBeDisabled();
  fireEvent.click(approve);
  fireEvent.click(submit);
  await waitFor(() => expect(fetch.mock.calls.find(([path]) => path === requestPath)).toBeDefined());
  const request = fetch.mock.calls.find(([path]) => path === requestPath)?.[1];
  expect(request?.headers).toMatchObject({ "x-csrf-token": session.csrf });
  expect(JSON.parse(String(request?.body))).toEqual({ destination: "instagram", accountId: "111",
    archiveSha256: sha256, articleUrl, text: "Reviewed caption" });
});

it("shows a new Telegram draft alongside a historical receipt without offering another post", async () => {
  const id = "10000000-0000-4000-8000-000000000011";
  const articleUrl = "https://r.therama.dev/reel02";
  const base = "/api/v2/editorial/videos";
  const job = { id, articleId: "metadata", shortArticleUrl: articleUrl, title: "Film news", status: "completed", stage: "validation",
    attemptCount: 1, archiveStatus: "verified", createdAt: "2026-12-11T04:00:00Z",
    artifact: { path: "fixture/video.mp4", duration: 40, timedWords: 50 },
    archiveAssets: { video: { sha256: "b".repeat(64), path: "reels/video.mp4", bytes: 1024 } },
    telegram: { enabled: true, articleUrl, publication: { status: "sent", caption: "Original posted copy",
      hashtags: [], imported: true, url: "https://t.me/reelcast_fixture/14" } },
    socialMetadata: { enabled: true, status: "ready", sourceBasis: "publisher_text", drafts: {
      telegram: { caption: "New Telegram copy", hashtags: ["#Dune"] },
      instagram: { text: "Instagram copy" }, facebook: { text: "Facebook copy" },
    } },
  };
  const fetch = vi.fn(async (path: string, request?: RequestInit) => {
    if (request?.method === "POST") throw new Error("Unexpected POST " + path);
    if (path === "/api/session") return Response.json(session);
    if (path.startsWith(base + "/articles?")) return Response.json({ data: [], nextOffset: null });
    if (path === base + "/jobs") return Response.json({ data: [job], nextCursor: null, enabled: true, archiveEnabled: true });
    if (path === base + "/jobs/" + id) return Response.json({ data: job });
    throw new Error("Unexpected API path " + path);
  });
  vi.stubGlobal("fetch", fetch);
  renderAdmin("/v2/editorial/videos?job=" + id);
  const draft = within(await screen.findByRole("region", { name: "Telegram draft preview" }));
  const history = within(screen.getByRole("region", { name: "Telegram publishing" }));
  expect(draft.getByText("New Telegram copy")).toBeVisible();
  expect(draft.getByText("#Dune")).toBeVisible();
  expect(draft.getByRole("link")).toHaveAttribute("href", articleUrl);
  expect(history.getByText("Original posted copy")).toBeVisible();
  expect(history.getByRole("link", { name: "View Telegram post" })).toHaveAttribute("href", "https://t.me/reelcast_fixture/14");
  expect(screen.queryByRole("button", { name: "Approve & publish to Telegram" })).toBeNull();
});

it("prefills three social destinations while keeping manual changes and requiring approval of updated copy", async () => {
  const id = "10000000-0000-4000-8000-000000000010";
  const base = "/api/v2/editorial/videos";
  const articleUrl = "https://r.therama.dev/reel02";
  const sha256 = "b".repeat(64);
  const draftPath = base + "/jobs/" + id + "/social-metadata";
  const job = { id, articleId: "metadata", shortArticleUrl: articleUrl, title: "Film news", status: "completed", stage: "validation",
    attemptCount: 1, archiveStatus: "verified", createdAt: "2026-12-11T04:00:00Z",
    artifact: { path: "fixture/video.mp4", duration: 40, timedWords: 50 },
    archiveAssets: { video: { sha256, path: "reels/video.mp4", bytes: 1024 } },
    telegram: { enabled: true, articleUrl, publication: null },
    telegramChannel: { channel: "@reelcast_fixture", title: "ReelCast fixture" },
    metaReels: [
      { destination: "instagram", accountId: "111", enabled: true, publication: null },
      { destination: "facebook", accountId: "222", enabled: true, publication: null },
    ] };
  let generated = false;
  const fetch = vi.fn(async (path: string, request?: RequestInit) => {
    if (path === "/api/session") return Response.json(session);
    if (path.startsWith(base + "/articles?")) return Response.json({ data: [], nextOffset: null });
    if (path === base + "/jobs") return Response.json({ data: [job], nextCursor: null, enabled: true, archiveEnabled: true });
    if (path === base + "/jobs/" + id) return Response.json({ data: { ...job, socialMetadata: generated ? {
      enabled: true, status: "ready", sourceBasis: "publisher_text",
      drafts: {
        telegram: { caption: "Telegram Claude copy", hashtags: ["#Dune"] },
        instagram: { text: "Instagram Claude copy\n\n#Dune" },
        facebook: { text: "Facebook Claude copy\n\n#Dune" },
      },
    } : { enabled: true, status: "missing", drafts: null } } });
    if (path === draftPath && request?.method === "POST") {
      generated = true;
      expect(request.headers).toMatchObject({ "x-csrf-token": session.csrf });
      return Response.json({ data: { status: "queued" } }, { status: 202 });
    }
    throw new Error("Unexpected API path " + path);
  });
  vi.stubGlobal("fetch", fetch);
  renderAdmin("/v2/editorial/videos?job=" + id);
  const telegram = within(await screen.findByRole("region", { name: "Telegram publishing" }));
  const instagram = within(screen.getByRole("region", { name: "Instagram Reels" }));
  const facebook = within(screen.getByRole("region", { name: "Facebook Reels" }));
  fireEvent.playing(screen.getByLabelText("Saved video preview"));
  fireEvent.click(instagram.getByRole("checkbox"));
  expect(instagram.getByRole("button", { name: "Approve & publish to Instagram Reels" })).toBeEnabled();
  fireEvent.change(facebook.getByRole("textbox", { name: "Description and hashtags" }), {
    target: { value: "Manual Facebook copy" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Generate social drafts" }));
  expect(await screen.findByText(/Drafts ready · Claude/)).toBeVisible();
  expect(telegram.getByLabelText("Caption")).toHaveValue("Telegram Claude copy");
  expect(telegram.getByLabelText("Hashtags")).toHaveValue("#Dune");
  expect(instagram.getByRole("textbox", { name: "Caption and hashtags" })).toHaveValue("Instagram Claude copy\n\n#Dune");
  expect(facebook.getByRole("textbox", { name: "Description and hashtags" })).toHaveValue("Manual Facebook copy");
  expect(instagram.getByRole("checkbox")).not.toBeChecked();
  expect(instagram.getByRole("button", { name: "Approve & publish to Instagram Reels" })).toBeDisabled();
  expect(fetch.mock.calls.filter(([, request]) => request?.method === "POST").map(([path]) => path)).toEqual([draftPath]);
});

it.each(["search", "url"] as const)("converts an article from %s and deep-links to draft review", async (mode) => {
  const base = "/api/v2/editorial/imports";
  const drafts = "/api/v2/editorial/drafts";
  const jobId = "3f8c0330-2b8b-4fc0-ad56-0f801fb88e03";
  const draftId = "43fd5db4-4ce0-49e0-858c-c1d4bbe9d597";
  const url = "https://publisher.example/film/story";
  const job = { id: jobId, status: "ready", draftId, articleId: null, source: { url, title: "A festival film" } };
  const article = { id: "article", label: "Article", body: "", sections: [], original: false };
  const fetch = vi.fn(async (path: string, request?: RequestInit) => {
    if (path === "/api/session") return Response.json(session);
    if (path === base + "/capabilities") return Response.json({
      search: true, url: true, regions: [{ value: "IN", label: "India" }], languages: [],
      windows: [{ value: "week", label: "Last 7 days" }],
    });
    if (path === base + "/search") return Response.json({
      results: [{ url, title: "A festival film", publisher: "Cinema Daily", relatedSources: [] }],
    });
    if (path === base + "/jobs" && request?.method === "POST") return Response.json({ data: job }, { status: 202 });
    if (path === base + "/jobs") return Response.json({ data: [], nextCursor: null });
    if (path === base + "/jobs/" + jobId) return Response.json({ data: job });
    if (path === drafts) return Response.json({ data: [], templates: [article], sections: [], destinations: ["slack"] });
    if (path === drafts + "/" + draftId) return Response.json({ data: {
      id: draftId, templateId: "article", title: "A festival film", body: "The festival will screen a new film.",
      summary: "The festival announces its slate.", ctaLabel: null, ctaUrl: null, sections: [], destinations: [],
      revision: 1, articleId: null, captions: [], importSource: { name: "Cinema Daily", url, warnings: [],
        evidence: [{ claim: "A new film is on the slate.", excerpt: "The festival will screen a new film." }] },
    } });
    throw new Error("Unexpected API path " + path);
  });
  vi.stubGlobal("fetch", fetch);
  renderAdmin("/v2/editorial/imports");
  if (mode === "search") {
    fireEvent.change(await screen.findByLabelText("Keywords"), { target: { value: "festival film" } });
    await waitFor(() => expect(screen.getByRole("button", { name: "Search", exact: true })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Search", exact: true }));
    expect(await screen.findByRole("heading", { name: "A festival film" })).toBeVisible();
  } else {
    const tab = await screen.findByRole("tab", { name: "Paste a URL" });
    fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });
    fireEvent.change(await screen.findByLabelText("Publisher article URL"), { target: { value: url } });
  }
  await waitFor(() => expect(screen.getByRole("button", { name: "Convert to draft" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Convert to draft" }));
  fireEvent.click(await screen.findByRole("link", { name: "Review draft" }));

  expect(await screen.findByRole("link", { name: "Read the source at Cinema Daily" })).toHaveAttribute("href", url);
  expect(screen.getByRole("checkbox", { name: "slack" })).not.toBeChecked();
  expect(fetch).toHaveBeenCalledWith(base + "/jobs", {
    method: "POST", headers: { "content-type": "application/json", "x-csrf-token": session.csrf },
    body: JSON.stringify({ sourceUrl: url, inputMode: mode }),
  });
});

it("opens Digest subscribers from the Analytics navigation", async () => {
  const fetch = vi.fn(async (path: string) => {
    if (path === "/api/session") return Response.json(session);
    if (path.startsWith("/api/v2/digests/admin/summary"))
      return Response.json({
        data: {
          generatedAt: snapshot.updatedAt,
          days: 30,
          total: 0,
          byStatus: { active: 0, pending: 0, unsubscribed: 0, suppressed: 0 },
          activeByFrequency: { daily: 0, weekly: 0, monthly: 0 },
          trend: [],
          funnel: {
            signups: 0,
            confirmSent: 0,
            confirmFailed: 0,
            remindersSent: 0,
            confirmed: 0,
            pending: 0,
            oldestPendingAt: null,
          },
          sending: {
            paused: true,
            forcedByEnv: false,
            schedulerEnabled: false,
            next: { sendAt: "2026-12-16T21:00:00Z", frequency: "daily" },
          },
          lastEdition: null,
        },
      });
    if (path === "/api/status")
      return Response.json({ fetchedAt: snapshot.updatedAt, stats: null, runs: [] });
    if (path.startsWith("/api/v2/publishing/deliveries"))
      return Response.json({ data: [], total: 0 });
    throw new Error("Unexpected API path " + path);
  });
  vi.stubGlobal("fetch", fetch);
  renderAdmin("/v2/analytics/digest");

  expect(await screen.findByRole("heading", { name: "Email digest" })).toBeVisible();
  const nav = screen.getByRole("navigation", { name: "Admin navigation" });
  expect(within(nav).getByRole("link", { name: "Digest subscribers" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(await screen.findByText(/digest scheduler is off/)).toBeVisible();
});
