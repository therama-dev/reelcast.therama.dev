import { expect, test, type Page } from "@playwright/test";

// Studio end to end in a real browser against the built admin app. The API is a stub that behaves like the gateway:
// it keeps state, so drafting a script, making the voice and starting a master change what the page shows next.
const session = { authenticated: true, csrf: "fixture" };
const textStyle = {
  bg: "#FFAA43",
  fg: "#101010",
  accent: "#FFAA43",
  fontId: "montserrat-bold",
  sizePx: 40,
  align: "left",
};
const settings = {
  schemaVersion: 1,
  logo: { enabled: true, assetId: null, position: "tr", sizePct: 8, opacity: 1 },
  heading: { enabled: true, text: "REELCAST / MOVIE NEWS", style: textStyle },
  title: {
    enabled: true,
    text: "Doomsday pre-sales",
    durationSec: 3,
    style: { ...textStyle, fontId: "montserrat-extrabold" },
    animation: "fade",
  },
  captions: {
    enabled: true,
    preset: "karaoke",
    fontId: "montserrat-bold",
    sizePx: 64,
    activeColor: "#FFAA43",
    inactiveColor: "#F6F7F1",
    position: "bottom",
    maxWordsPerGroup: 6,
  },
  narration: { voice: "am_michael", audioSpeed: 0.94, lufs: -16 },
  transitions: { type: "cut", durationSec: 0.4 },
  background: { mode: "blur-fill", color: "#101010" },
};
const config = {
  canvases: { landscape: { width: 1920, height: 1080 }, vertical: { width: 1080, height: 1920 } },
  fps: 30,
  safeAreas: {
    landscape: { top: 54, bottom: 54, side: 96 },
    vertical: { top: 285, bottom: 285, side: 60 },
  },
  presets: [],
  limits: {
    maxItems: 40,
    maxClipBytes: 157286400,
    maxClipSeconds: 120,
    maxTotalSeconds: 180,
    maxImageBytes: 20000000,
  },
  voices: [
    { id: "am_michael", label: "Michael" },
    { id: "af_heart", label: "Heart" },
  ],
};
const id = "10000000-0000-4000-8000-000000000001";
const base = "/v2/studio";

function stub(page: Page) {
  const calls: string[] = [];
  let script: Record<string, unknown> | null = null;
  let renders: Record<string, unknown>[] = [];
  const tags: Record<string, unknown>[] = [];
  const project = {
    id,
    sequence: "1",
    title: "Doomsday pre-sales",
    orientation: "landscape",
    articleId: null,
    articleUrl: null,
    input: { kind: "text", text: "Doomsday crosses Rs 190 crore." },
    status: "draft",
    settings,
    defaultsVersion: 0,
    voice: "am_michael",
    audioSpeed: 0.94,
    revision: 1,
    createdBy: "admin",
    createdAt: "2026-12-18T08:00:00Z",
    updatedBy: null,
    updatedAt: "2026-12-18T08:00:00Z",
  };
  const scriptState = (ready = false) => ({
    script,
    model: script ? "claude-test" : null,
    promptVersion: null,
    revision: 1,
    narration: script
      ? { hash: "h", ready, ...(ready ? { durationSec: 9 } : { state: "none" }) }
      : null,
  });
  void page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api/, "");
    const method = request.method();
    const json = (data: unknown, status = 200) => route.fulfill({ status, json: data });
    if (path === "/session") return json(session);
    if (!path.startsWith(base)) return route.fulfill({ status: 503, json: { detail: "Offline" } });
    if (path === base + "/config") return json({ data: config });
    if (path === base + "/defaults")
      return json({ data: { settings, version: 0, updatedAt: null, updatedBy: null } });
    if (path === base + "/projects") return json({ data: [project], page: { nextBefore: null } });
    if (path === base + "/videos")
      return json({
        data: [
          {
            id: "40000000-0000-4000-8000-000000000001",
            renderId: "30000000-0000-4000-8000-0000000000aa",
            projectId: id,
            title: "Doomsday pre-sales",
            role: "master",
            preset: null,
            orientation: "landscape",
            width: 1920,
            height: 1080,
            durationMs: 14600,
            bytes: 3000000,
            path: "ReelCast/Studio/Videos/p/r/video.mp4",
            verifiedAt: "2026-12-18T09:00:00Z",
            articles: [],
          },
        ],
      });
    if (path === `${base}/projects/${id}`) return json({ data: project });
    if (path === `${base}/projects/${id}/media`) return json({ data: [] });
    if (path === `${base}/projects/${id}/tags`) {
      if (method === "POST") {
        const body = request.postDataJSON();
        calls.push("tag:" + body.label);
        tags.push({ ...body, tmdbId: body.tmdbId ?? null, source: body.tmdbId ? "tmdb" : "admin" });
      }
      return json({ data: tags });
    }
    if (path === base + "/tmdb/search")
      return json({
        data: [{ kind: "movie", tmdbId: 7, label: "Doomsday", year: "2026", note: "hi" }],
      });
    if (path === `${base}/projects/${id}/script/draft`) {
      calls.push("draft");
      script = {
        source: "claude",
        wordCount: 7,
        estimatedSeconds: 3,
        tooLong: false,
        styleWarnings: [],
        segments: [
          { text: "Doomsday opens big.", pause_after: "short", pace: "normal", emphasis: [] },
          {
            text: "Pre-sales cross one ninety crore.",
            pause_after: "none",
            pace: "normal",
            emphasis: [],
          },
        ],
      };
      return json({ data: scriptState() });
    }
    if (path === `${base}/projects/${id}/script`) return json({ data: scriptState() });
    if (path === `${base}/projects/${id}/renders`) {
      if (method === "POST") {
        const body = request.postDataJSON();
        calls.push("render:" + body.kind);
        renders = [
          {
            id: body.requestId,
            projectId: id,
            kind: body.kind,
            preset: null,
            status: "running",
            stage: "encode",
            lastError: null,
            artifact: null,
            timings: null,
            archiveStatus: "pending",
            videoId: null,
            videoPath: null,
            createdBy: "admin",
            createdAt: "2026-12-18T09:00:00Z",
            finishedAt: null,
          },
        ];
        return json({ data: renders[0] }, 202);
      }
      return json({ data: renders });
    }
    return route.fulfill({ status: 404, json: { error: "Not stubbed: " + path } });
  });
  return calls;
}

test("the Studio list opens a project", async ({ page }) => {
  stub(page);
  await page.goto("/v2/studio");
  await expect(page.getByRole("heading", { name: "Studio", exact: true })).toBeVisible();
  await page.getByText("Doomsday pre-sales").first().click();
  await expect(page).toHaveURL(new RegExp("/v2/studio/" + id));
  await expect(page.getByRole("heading", { name: "Script and voice" })).toBeVisible();
});

test("a project goes from tags and a drafted script to a master render", async ({ page }) => {
  const calls = stub(page);
  await page.goto("/v2/studio/" + id);

  await page.getByPlaceholder(/Search TMDB/).fill("Doomsday");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("button", { name: "Add tag" }).click();
  await expect(page.getByLabel("Remove tag Doomsday")).toBeVisible();
  expect(calls).toContain("tag:Doomsday");

  await page.getByRole("button", { name: "Draft with Claude" }).click();
  await expect(page.locator("textarea").first()).toHaveValue("Doomsday opens big.");
  await expect(page.getByText(/of 425 words/)).toBeVisible();

  await page.getByRole("button", { name: /Render the 1920×1080 master/ }).click();
  await expect(page.getByText("Encoding the video")).toBeVisible();
  expect(calls).toContain("render:master");
  await expect(page.getByRole("button", { name: /Render the 1920×1080 master/ })).toBeDisabled();
});

test("the saved videos page lists a master and opens its project", async ({ page }) => {
  stub(page);
  await page.goto("/v2/studio/videos");
  await expect(page.getByText("Master · 1920×1080 · 14.6 s · 2.9 MB")).toBeVisible();
  await page.getByRole("button", { name: "Open project" }).click();
  await expect(page).toHaveURL(new RegExp("/v2/studio/" + id));
});

test("on a phone the editor has side padding and does not scroll sideways", async ({ page }) => {
  stub(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/v2/studio/" + id);
  await expect(page.getByRole("heading", { name: "Script and voice" })).toBeVisible();
  const box = await page.getByRole("main").boundingBox();
  expect(box?.x ?? 0).toBeGreaterThanOrEqual(0);
  const title = await page.getByRole("textbox", { name: "Title", exact: true }).boundingBox();
  expect(title?.x ?? 0).toBeGreaterThanOrEqual(12);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

test("an API outage shows an explanation instead of a blank page", async ({ page }) => {
  await page.route("**/api/**", (route) =>
    route.fulfill(
      route.request().url().endsWith("/session")
        ? { json: session }
        : { status: 503, json: { error: "Studio is disabled." } },
    ),
  );
  await page.goto("/v2/studio/" + id);
  await expect(page.getByRole("alert").first()).toBeVisible();
});
