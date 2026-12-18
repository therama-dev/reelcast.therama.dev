import { test, expect } from "@playwright/test";
const paths = [
  "/v2",
  "/v2/studio",
  "/v2/studio/defaults",
  "/v2/editorial/publishing",
  "/v2/editorial/originals",
  "/v2/editorial/imports",
  "/v2/editorial/videos",
  "/v2/editorial/studio",
  "/v2/editorial/homepage",
  "/v2/editorial/featured",
  "/v2/editorial/auto-post",
  "/v2/analytics/audience",
  "/v2/analytics/content",
  "/v2/analytics/social",
  "/v2/analytics/social/performance",
  "/v2/analytics/digest",
  "/v2/operations",
  "/v2/operations/incidents",
  "/v2/operations/sources",
  "/v2/operations/ai-reliability",
  "/v2/operations/tmdb-matching",
  "/v2/operations/actor-review",
  "/v2/catalog/coverage",
  "/v2/system/connectivity",
  "/v2/system/diagnostics",
  "/v2/system/audit",
  "/v2/system/api-insights",
  "/v2/system/db-insights",
  "/v2/system/redis-insights",
  "/v2/system/quality",
  "/v2/system/subscriptions",
];
const session = { authenticated: true, csrf: "fixture" };
for (const path of paths) {
  test("login restores " + path, async ({ page }) => {
    await page.route("**/api/**", (route) =>
      route.fulfill(
        route.request().url().endsWith("/login") ? { json: session } : { status: 401, json: {} },
      ),
    );
    await page.goto(path);
    await page.getByLabel("Username").fill("editor");
    await page.getByLabel("Password").fill("test");
    await page.route("**/api/**", (route) =>
      route.request().url().endsWith("/login")
        ? route.fallback()
        : route.fulfill({ status: 503, json: { detail: "Offline" } }),
    );
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByLabel("Sign out")).toBeVisible();
    await expect(page).toHaveURL((url) => url.pathname === path);
  });
  test("navigate and sign out from " + path, async ({ page }) => {
    await page.route("**/api/**", (route) =>
      route.fulfill(
        route.request().url().endsWith("/session")
          ? { json: session }
          : route.request().url().endsWith("/logout")
            ? { json: {} }
            : { status: 503, json: { detail: "Offline" } },
      ),
    );
    await page.goto(path === "/v2" ? "/v2/system/connectivity" : "/v2");
    if ((page.viewportSize()?.width ?? 0) < 768) await page.getByLabel("Open navigation").click();
    await page.locator('nav:visible a[href="' + path + '"]').click();
    await expect(page).toHaveURL((url) => url.pathname === path);
    const logout = page.waitForRequest("**/api/logout");
    await page.getByLabel("Sign out").click();
    expect((await logout).headers()["x-csrf-token"]).toBe("fixture");
    await expect(page.getByLabel("Password")).toBeVisible();
  });
}

for (const path of ["/v2/analytics/social", "/v2/analytics/content", "/v2/analytics/audience"]) {
  for (const days of [7, 30, 90]) {
    test(path + " keeps " + days + " day period on reload during outage", async ({ page }) => {
      await page.route("**/api/**", (route) =>
        route.fulfill(
          route.request().url().endsWith("/session")
            ? { json: session }
            : { status: 503, json: { detail: "Offline" } },
        ),
      );
      await page.goto(path + "?from=2024-02-01&to=2024-02-29");
      const preset = page.getByRole("button", { name: "Last " + days + " days", exact: true });
      await preset.click();
      await expect(page).toHaveURL((url) => {
        const start = Date.parse(url.searchParams.get("from") ?? "");
        const end = Date.parse(url.searchParams.get("to") ?? "");
        return end - start === (days - 1) * 86400000;
      });
      await page.getByLabel("Compare previous period").uncheck();
      await expect(page).toHaveURL(/compare=off/);
      await page.reload();
      await expect(preset).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByLabel("Compare previous period")).not.toBeChecked();
    });
  }
}

test("Quality Hub tracks both repositories and protects ticket changes", async ({ page }) => {
  const repositories = ["therama-dev/ott-ingest", "therama-dev/reelcast.therama.dev"];
  const states = ["Open", "Investigating", "Closed"];
  const ticket = {
    id: "8",
    name: "Catalog contract",
    state: "Open",
    priority: "High",
    suite: "unit",
    history: [],
    failures: [],
    occurrences: 1,
    streak: 0,
    branch: "master",
    owner_name: "",
  };
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/session") return route.fulfill({ json: session });
    if (url.pathname.endsWith("/tickets/8")) return route.fulfill({ json: { ok: true } });
    if (!url.pathname.endsWith("/quality")) return route.fulfill({ status: 503, json: {} });
    const repo = url.searchParams.get("repo") || repositories[0];
    return route.fulfill({
      json: {
        repo,
        repositories,
        settings: { configured: true },
        states,
        trend: [],
        tickets: repo === repositories[1] ? [ticket] : [],
        coverage: [],
        tests: [],
        runs: [],
        pushes: [],
      },
    });
  });
  await page.goto("/v2/system/quality");
  await expect(page.getByRole("heading", { name: "Quality Hub" })).toBeVisible();
  await page.getByLabel("Repository", { exact: true }).selectOption(repositories[1]);
  await page.getByRole("button", { name: "Failure tickets", exact: true }).click();
  await page.getByText("OTT-0008", { exact: true }).click();
  await page.getByLabel("Status", { exact: true }).selectOption("Investigating");
  await page.getByLabel("Investigation note").fill("Reproduced in CI");
  const sent = page.waitForRequest("**/api/v2/system/quality/tickets/8");
  await page.getByRole("button", { name: "Save ticket" }).click();
  const request = await sent;
  expect(request.headers()["x-csrf-token"]).toBe("fixture");
  expect(request.postDataJSON()).toMatchObject({
    state: "Investigating",
    comment: "Reproduced in CI",
  });
  await expect(page.getByText("Ticket saved")).toBeVisible();
});

test("Quality Hub shows test history, coverage and local download links", async ({ page }) => {
  const repo = "therama-dev/ott-ingest";
  const run = {
    id: "42",
    sha: "0123456789abcdef",
    attempt: 1,
    status: "success",
    started: "2026-12-15T10:00:00Z",
    total: 2,
    passed: 2,
    branch: "main",
    jobs: [],
    artifacts: [{ id: "4321", name: "reports-unit-1", available: true }],
  };
  const data = {
    repo,
    repositories: [repo],
    settings: { configured: true },
    states: [],
    trend: [],
    tickets: [],
    pushes: [],
    runs: [run],
    tests: [
      { suite: "unit", name: "Lookup date", total: 2, failed: 1, flaky: true, ms: 20, slowest: 23 },
    ],
    coverage: [
      {
        name: "reports-unit-1",
        run_id: "42",
        attempt: 1,
        started: run.started,
        coverage: [{ file: "src/quality.ts", lines: [4, 5], branches: [2, 3], functions: [1, 2] }],
      },
    ],
  };
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    return route.fulfill({
      json: url.pathname.endsWith("/session")
        ? session
        : url.pathname.endsWith("/history")
          ? [{ ...run, outcome: "failed", ms: 23, evidence: "Wrong date" }]
          : data,
    });
  });
  await page.goto("/v2/system/quality");
  await page.getByRole("button", { name: "Flaky tests", exact: true }).click();
  await page.getByText("Lookup date").click();
  await expect(page.getByText("Wrong date")).toBeVisible();
  await page.getByRole("button", { name: "Coverage", exact: true }).click();
  await page.getByText(/Lines 80.0%/).click();
  await expect(page.getByText("src/quality.ts")).toBeVisible();
  await page.getByRole("button", { name: "Reports", exact: true }).click();
  await expect(page.getByRole("link", { name: "Download ZIP" })).toHaveAttribute(
    "href",
    "/api/v2/system/quality/reports/4321",
  );
});

test.describe("Gemini investigations", () => {
  const base = "/v2/system/quality";
  const repo = "therama-dev/ott-ingest";
  const model = "gemini-3.5-flash-lite";
  const current = {
    id: "81",
    ticket: "7",
    subject: "Calendar field",
    state: "completed",
    branch: "main",
    repo,
    model,
    created: "2026-12-16T00:00:00Z",
    attempt: 1,
    tries: 1,
    sha: "abcf1920",
    run_id: "123",
    kind: "test",
    input_tokens: 10,
    output_tokens: 4,
    cost_usd: null,
    accurate: null,
    analysis: {
      summary: "Missing alias",
      cause: "The field was renamed",
      reasoning: "Fixture shows an empty field",
      fix: "Alias the release column",
      reproduce: "npm run test:services",
      patch: "--- a/movie.ts\n+++ b/movie.ts\n+alias",
      confidence: "High",
      category: "Database",
      files: [{ path: "src/movie.ts", line: 17 }],
    },
    evidence: {
      text: "Error in movie.ts",
      log: "Expected Friday",
      hint: "Check field name",
      command: "npm run test:services",
      files: [],
      similar: [],
    },
  };
  const ticket = {
    id: "7",
    name: "Calendar field",
    repo,
    branch: "main",
    priority: "High",
    state: "Open",
    streak: 0,
    history: [],
    failures: [],
  };
  const options = {
    enabled: true,
    automatic: true,
    model,
    dailyLimit: 30,
    retries: 2,
    retention: 365,
    inputPrice: null,
    outputPrice: null,
    build: true,
    test: true,
    coverage: true,
    flaky: true,
    notifications: true,
    history: true,
  };
  const sample = {
    repositories: [repo],
    models: [model],
    configured: true,
    options,
    used: 2,
    metrics: [],
    items: [
      current,
      { ...current, id: "80", analysis: { ...current.analysis, summary: "Prior diagnosis" } },
    ],
    knowledge: [
      {
        ticket: "7",
        name: "Calendar field",
        cause: "Changed field",
        fix: "Restored alias",
        repo,
        state: "Verified",
        last_seen: current.created,
        related: [],
      },
    ],
  };
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/**", async (route) => {
      const req = route.request(),
        u = new URL(req.url());
      if (u.pathname.endsWith("/session")) return route.fulfill({ json: session });
      if (!u.pathname.endsWith("/quality/ai")) return route.fulfill({ status: 404, json: {} });
      if (req.method() === "POST") return route.fulfill({ json: { ok: true } });
      return route.fulfill({
        json: { ...sample, ticket: u.searchParams.has("ticket") ? ticket : null },
      });
    });
  });
  test("opens a diagnosis, searches evidence, compares and exports", async ({ page }) => {
    await page.goto(base + "/investigations");
    await page.getByLabel("Search investigations").fill("ott-0007");
    await page.getByRole("link", { name: "#81 · Calendar field" }).click();
    await expect(page.getByText("Missing alias")).toBeVisible();
    await page.getByLabel("Search evidence").fill("Friday");
    await expect(page.getByText("Expected Friday")).toBeVisible();
    await expect(page.getByText("Error in movie.ts")).toHaveCount(0);
    await expect(page.getByText(/src\/movie.ts/)).toHaveAttribute("href", /movie.ts#L17$/);
    await page.getByText("Suggested diff", { exact: false }).click();
    const dl = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download patch" }).click();
    expect((await dl).suggestedFilename()).toBe("suggestion-81.diff");
    await page.getByLabel("Compare investigation").selectOption("80");
    await expect(page.getByText("Prior diagnosis")).toBeVisible();
  });
  test("reviews and records a developer fix using CSRF", async ({ page }) => {
    await page.goto(base + "/tickets/7");
    const post = () =>
      page.waitForRequest((r) => r.method() === "POST" && r.url().includes("/quality/ai"));
    const feedback = post();
    await page.getByRole("button", { name: "Accurate", exact: true }).click();
    expect((await feedback).postDataJSON()).toMatchObject({ investigation: "81", accurate: true });
    await page.getByLabel("Confirmed cause").fill("Renamed property");
    await page.getByLabel("Actual fix").fill("Updated mapper");
    const resolution = post();
    await page.getByRole("button", { name: "Save resolution" }).click();
    expect((await resolution).headers()["x-csrf-token"]).toBe("fixture");
    expect((await resolution).postDataJSON()).toMatchObject({
      action: "resolution",
      ticket: "7",
      fix: "Updated mapper",
    });
    await page.getByRole("link", { name: "Knowledge base" }).click();
    await page.getByLabel("Find resolution").fill("Restored");
    await expect(page.getByText("Restored alias")).toBeVisible();
  });
  test("limits Gemini tasks without exposing credentials", async ({ page }) => {
    await page.goto(base + "/settings");
    await page.getByLabel(/Daily Gemini task limit/).fill("12");
    const save = page.waitForRequest(
      (r) => r.method() === "POST" && r.url().includes("/quality/ai"),
    );
    await page.getByRole("button", { name: "Save AI settings" }).click();
    const req = await save;
    expect(req.postDataJSON()).toMatchObject({
      action: "settings",
      options: { model, dailyLimit: 12 },
    });
    expect(req.postDataJSON().options).not.toHaveProperty("apiKey");
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  });
});

test("Digest subscribers shows counts and pauses sending with CSRF", async ({ page }) => {
  let paused = false;
  const summary = () => ({
    generatedAt: "2026-12-16T10:00:00Z",
    days: 30,
    total: 412,
    byStatus: { pending: 37, active: 318, unsubscribed: 49, suppressed: 8 },
    activeByFrequency: { daily: 201, weekly: 164, monthly: 92 },
    trend: [{ day: "2026-12-15", signups: 9, confirmed: 6, unsubscribed: 1, suppressed: 0 }],
    funnel: {
      signups: 120,
      confirmSent: 118,
      confirmFailed: 2,
      remindersSent: 40,
      confirmed: 83,
      pending: 37,
      oldestPendingAt: "2026-12-14T08:00:00Z",
    },
    sending: {
      paused,
      forcedByEnv: false,
      schedulerEnabled: true,
      next: { sendAt: "2026-12-16T21:00:00Z", frequency: "daily" },
    },
    lastEdition: null,
  });
  await page.route("**/api/**", (route) => {
    const url = route.request().url();
    if (url.endsWith("/session")) return route.fulfill({ json: session });
    if (url.includes("/v2/digests/admin/summary"))
      return route.fulfill({ json: { data: summary() } });
    if (url.endsWith("/v2/digests/settings/pause")) {
      paused = route.request().postDataJSON().sendPaused;
      return route.fulfill({ json: { data: { sendPaused: paused } } });
    }
    return route.fulfill({ status: 503, json: { detail: "Offline" } });
  });
  await page.goto("/v2/analytics/digest");
  await expect(page.getByRole("heading", { name: "Email digest" })).toBeVisible();
  await expect(page.getByText("318").first()).toBeVisible();
  await page.getByRole("button", { name: "Pause sending" }).click();
  const write = page.waitForRequest("**/v2/digests/settings/pause");
  await page.getByRole("button", { name: "Yes, pause sending" }).click();
  const request = await write;
  expect(request.headers()["x-csrf-token"]).toBe("fixture");
  expect(request.postDataJSON()).toEqual({ sendPaused: true });
  await expect(page.getByRole("button", { name: "Resume sending" })).toBeVisible();
});

test.describe("Originals admin", () => {
  test("write, preview, publish, add an image and unpublish an Original", async ({ page }) => {
    type Row = Record<string, unknown> & { id: string; revision: number; articleId: string | null; hidden: boolean; media: Record<string, unknown>[] };
    const rows: Row[] = [];
    const writes: { method: string; url: string; csrf: string | undefined }[] = [];
    const view = (r: Row) => ({ ...r, mediaCount: r.media.length, coverUrl: (r.media[0]?.url as string) ?? null });
    await page.route("**/api/**", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const method = request.method();
      const body = request.postData() ? JSON.parse(request.postData()!) : undefined;
      if (method !== "GET") writes.push({ method, url: url.pathname, csrf: request.headers()["x-csrf-token"] });
      if (url.pathname === "/api/session") return route.fulfill({ json: session });
      const base = "/api/v2/editorial/originals";
      if (url.pathname === base && method === "GET") {
        return route.fulfill({ json: { data: rows.map(view), enabled: true, types: ["ott_weekly", "theatre_daily"], languages: ["Telugu"], cities: ["mumbai"], destinations: [] } });
      }
      if (url.pathname === base && method === "POST") {
        const row: Row = { ...body, id: "00000000-0000-4000-8000-000000000001", revision: 1, articleId: null, hidden: false, origin: "manual", media: [], checkWarnings: [] };
        rows.push(row);
        return route.fulfill({ status: 201, json: { data: view(row) } });
      }
      if (url.pathname === base + "/ideas") return route.fulfill({ json: { data: [], hiddenCount: 0 } });
      if (url.pathname === base + "/runs") return route.fulfill({ json: { data: [], auto: false } });
      if (url.pathname === base + "/poll-posts") {
        return route.fulfill({ json: { data: { upcoming: [], history: [], polls: {}, settings: { enabled: false, approval: true, paused: false, destinations: [], minVotes: 20, endDate: "2027-03-15" } } } });
      }
      const row = rows[0];
      if (!row) return route.fulfill({ status: 503, json: { detail: "Offline" } });
      if (url.pathname.endsWith("/publish")) {
        row.articleId = row.id;
        return route.fulfill({ json: { data: view(row) } });
      }
      if (url.pathname.endsWith("/unpublish")) {
        row.hidden = true;
        return route.fulfill({ json: { data: view(row) } });
      }
      if (url.pathname.endsWith("/media") && method === "POST") {
        row.media.push({ id: "11111111-1111-4111-8111-111111111111", position: 0, url: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='9'/%3E", alt: body.alt, credit: null, width: 16, height: 9, cover: true });
        return route.fulfill({ status: 201, json: { data: row.media[0] } });
      }
      if (url.pathname.endsWith("/media")) return route.fulfill({ json: { data: row.media } });
      return route.fulfill({ json: { data: view(row) } });
    });

    await page.goto("/v2/editorial/originals");
    const create = page.getByRole("button", { name: "New Original" });
    await expect(create).toBeEnabled();
    await create.click();
    await page.getByLabel("Headline").fill("This week on OTT in Telugu: five new titles and one big premiere");
    await page.getByLabel("Summary").fill("Five new Telugu titles reach streaming this week.");
    await page.getByLabel("Article body").fill("## If you pick one\n\nMountain Film.\n\n- Lake Series\n- Valley Film");
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByText("Draft saved.")).toBeVisible();
    await expect(page).toHaveURL(/id=00000000-0000-4000-8000-000000000001/);

    await page.getByLabel("Image file").setInputFiles({ name: "still.png", mimeType: "image/png", buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]) });
    await page.getByLabel("Alt text").fill("Mountain Film still");
    await page.getByRole("button", { name: "Add image" }).click();
    await expect(page.getByText("1 / 10 · the cover shows on cards and shares")).toBeVisible();

    await page.getByRole("tab", { name: "preview" }).click();
    const preview = page.getByTestId("original-preview");
    await expect(preview.getByRole("heading", { level: 2, name: "If you pick one" })).toBeVisible();
    await expect(preview.getByTestId("original-badge").first()).toBeVisible();

    await page.getByRole("button", { name: "Publish on ReelCast only" }).click();
    await expect(page.getByText("Published on ReelCast.")).toBeVisible();
    await expect(page.getByRole("tab", { name: /Published 1/ })).toHaveAttribute("aria-selected", "true");

    page.once("dialog", (dialog) => void dialog.accept());
    await page.getByRole("button", { name: "Unpublish" }).click();
    await expect(page.getByText(/no longer appears on the site/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Restore" })).toBeVisible();
    expect(writes.length).toBeGreaterThanOrEqual(4);
    expect(writes.every((w) => w.csrf === "fixture")).toBe(true);
  });

  test("approve a day of poll posts, skip one and pause posting", async ({ page }) => {
    const info = (category: string, event: string, award: string) => ({
      award,
      event,
      category,
      section: "Film",
      closesAt: "2099-12-31T00:00:00.000Z",
      open: true,
    });
    const polls = {
      "gg84-best-director": info("Best Director", "84th Golden Globes", "golden-globes"),
      "oscars99-original-song": info("Original Song", "99th Oscars", "oscars"),
    };
    const post = (id: string, fields: Record<string, unknown>) => ({
      id,
      postDate: "2099-12-21",
      slot: "evening",
      slotAt: "2099-12-21T12:30:00Z",
      kind: "poll",
      polls: ["gg84-best-director"],
      format: "feed",
      status: "planned",
      snapshot: null,
      votesAtSnapshot: null,
      captions: {},
      captionEdited: false,
      imageUrls: [],
      destinations: ["facebook", "instagram", "threads"],
      approvedBy: null,
      reason: null,
      deliveries: [],
      ...fields,
    });
    const posts = [
      post("1", {}),
      post("2", {
        slot: "story",
        slotAt: "2099-12-21T14:30:00Z",
        kind: "story",
        format: "story",
        destinations: ["facebook", "instagram"],
      }),
      post("3", {
        slot: "night",
        slotAt: "2099-12-21T16:00:00Z",
        polls: ["oscars99-original-song"],
      }),
    ];
    const settings = {
      enabled: true,
      approval: true,
      paused: false,
      destinations: ["facebook", "instagram", "threads"],
      minVotes: 20,
      endDate: "2099-12-31",
    };
    const writes: { path: string; body: unknown; csrf: string | undefined }[] = [];
    await page.route("**/api/**", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const body = request.postData() ? JSON.parse(request.postData()!) : undefined;
      const base = "/api/v2/editorial/originals";
      if (request.method() !== "GET")
        writes.push({ path: url.pathname, body, csrf: request.headers()["x-csrf-token"] });
      if (url.pathname === "/api/session") return route.fulfill({ json: session });
      if (url.pathname === base)
        return route.fulfill({
          json: {
            data: [],
            enabled: true,
            types: ["ott_weekly"],
            languages: ["Telugu"],
            cities: [],
            destinations: [],
          },
        });
      if (url.pathname === base + "/ideas")
        return route.fulfill({ json: { data: [], hiddenCount: 0 } });
      if (url.pathname === base + "/runs")
        return route.fulfill({ json: { data: [], auto: false } });
      if (url.pathname === base + "/poll-posts") {
        const active = ["planned", "approved", "preparing", "queued"];
        return route.fulfill({
          json: {
            data: {
              upcoming: posts.filter((p) => active.includes(p.status)),
              history: posts.filter((p) => !active.includes(p.status)),
              polls,
              settings,
            },
          },
        });
      }
      if (url.pathname === base + "/poll-posts/approve") {
        for (const p of posts)
          if (p.postDate === body.date && p.status === "planned") p.status = "approved";
        return route.fulfill({ json: { data: { approved: posts.map((p) => p.id) } } });
      }
      if (url.pathname === base + "/poll-posts/pause") {
        settings.paused = body.paused;
        return route.fulfill({ json: { data: { paused: body.paused } } });
      }
      const skip = url.pathname.match(/\/poll-posts\/(\d+)\/skip$/);
      if (skip) {
        Object.assign(
          posts.find((p) => p.id === skip[1])!,
          { status: "skipped", reason: "Skipped by an editor." },
        );
        return route.fulfill({ json: { data: { skipped: true } } });
      }
      return route.fulfill({ status: 503, json: { detail: "Offline" } });
    });

    await page.goto("/v2/editorial/originals");
    const panel = page.getByRole("region", { name: "Poll posts" });
    await expect(panel.getByText("Only approved posts go out.")).toBeVisible();
    const evening = panel.getByRole("listitem", { name: "18:00 Poll" });
    await expect(evening).toContainText("Best Director, 84th Golden Globes");
    await expect(evening).toContainText("Waiting for approval");
    await expect(panel.getByRole("listitem", { name: "20:00 Story" })).toBeVisible();

    await panel.getByRole("button", { name: "Approve the day" }).click();
    await expect(panel.getByText(/Approved the posts for/)).toBeVisible();
    expect(writes.find((w) => w.path.endsWith("/poll-posts/approve"))).toEqual({
      path: "/api/v2/editorial/originals/poll-posts/approve",
      body: { date: "2099-12-21" },
      csrf: "fixture",
    });
    const night = panel.getByRole("listitem", { name: "21:30 Poll" });
    await expect(night).toContainText("Approved");

    await night.getByRole("button", { name: "Skip" }).click();
    await expect(panel.getByText("Skipped.")).toBeVisible();
    await expect(panel.getByRole("listitem", { name: "21:30 Poll" })).toHaveCount(0);
    expect(writes.find((w) => w.path.endsWith("/poll-posts/3/skip"))?.csrf).toBe("fixture");

    page.once("dialog", (dialog) => dialog.accept());
    await panel.getByRole("button", { name: "Pause posting" }).click();
    await expect(panel.getByText("Poll posts paused.")).toBeVisible();
    await expect(panel.getByRole("button", { name: "Resume posting" })).toBeVisible();
    expect(writes.find((w) => w.path.endsWith("/poll-posts/pause"))).toEqual({
      path: "/api/v2/editorial/originals/poll-posts/pause",
      body: { paused: true },
      csrf: "fixture",
    });
  });
  test("write a weekly OTT guide with Claude and see what to check", async ({ page }) => {
    const draft = {
      id: "00000000-0000-4000-8000-000000000009", title: "This week on OTT in Telugu: 14 to 20 December, with two new titles",
      summary: "Two Telugu titles reach streaming this week.", body: "Two titles this week.\n\n## Arriving this week\n\n### Mountain Film\n\nNetflix, 18 December. Film, in Telugu.",
      ctaLabel: null, ctaUrl: null, originalType: "ott_weekly", origin: "claude", language: "Telugu", city: null, destinations: [],
      revision: 1, articleId: null, hidden: false, updatedAt: "2026-12-16T10:00:00Z", publishedAt: null, mediaCount: 0, coverUrl: null,
      checkWarnings: ["headline is 58 characters; aim for 60 to 90"], media: [],
    };
    let polls = 0;
    let generated: unknown;
    await page.route("**/api/**", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const base = "/api/v2/editorial/originals";
      if (url.pathname === "/api/session") return route.fulfill({ json: session });
      if (url.pathname === base) {
        return route.fulfill({ json: { data: polls >= 2 ? [draft] : [], enabled: true, claude: true, generateTypes: ["ott_weekly"],
          types: ["ott_weekly"], languages: ["Telugu", "Tamil"], cities: [], destinations: [] } });
      }
      if (url.pathname === base + "/ideas") return route.fulfill({ json: { data: [], hiddenCount: 0 } });
      if (url.pathname === base + "/runs") return route.fulfill({ json: { data: [], auto: false } });
      if (url.pathname === base + "/generate") {
        generated = JSON.parse(request.postData()!);
        return route.fulfill({ status: 202, json: { data: { id: "7", draftId: null, state: "queued", reason: null, tries: 0 } } });
      }
      if (url.pathname === base + "/jobs/7") {
        polls += 1;
        return route.fulfill({ json: { data: polls >= 2
          ? { id: "7", draftId: draft.id, state: "done", reason: "1 warning(s)", tries: 1 }
          : { id: "7", draftId: null, state: "running", reason: null, tries: 1 } } });
      }
      if (url.pathname === `${base}/${draft.id}`) return route.fulfill({ json: { data: draft } });
      if (url.pathname === `${base}/${draft.id}/media`) return route.fulfill({ json: { data: [] } });
      return route.fulfill({ status: 404, json: { error: "Not stubbed" } });
    });

    await page.goto("/v2/editorial/originals");
    const panel = page.getByRole("region", { name: "Write with Claude" });
    await panel.getByLabel("Week").fill("2026-12-16");
    await expect(panel.getByText("Monday 2026-12-14 to Sunday 2026-12-20")).toBeVisible();
    await panel.getByRole("button", { name: "Write draft" }).click();
    await expect(panel.getByRole("status")).toHaveText("Draft ready, with 1 warning(s). Check them before publishing.");
    expect(generated).toEqual({ originalType: "ott_weekly", language: "Telugu", from: "2026-12-14", to: "2026-12-20" });
    await expect(page).toHaveURL(/id=00000000-0000-4000-8000-000000000009/);
    await expect(page.getByLabel("Headline")).toHaveValue(draft.title);
    await expect(page.getByRole("note", { name: "Things to check" })).toContainText("headline is 58 characters");
    await expect(page.getByRole("button", { name: "Rewrite with fresh facts" })).toBeVisible();
  });

  test("write a weekly theatre guide for a city", async ({ page }) => {
    let generated: unknown;
    await page.route("**/api/**", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const base = "/api/v2/editorial/originals";
      if (url.pathname === "/api/session") return route.fulfill({ json: session });
      if (url.pathname === base) {
        return route.fulfill({ json: { data: [], enabled: true, claude: true,
          generateTypes: ["ott_weekly", "ott_daily", "theatre_weekly", "theatre_daily", "box_office_daily"],
          types: ["theatre_weekly"], languages: ["Telugu"], cities: ["hyderabad", "vizag"], destinations: [] } });
      }
      if (url.pathname === base + "/ideas") return route.fulfill({ json: { data: [], hiddenCount: 0 } });
      if (url.pathname === base + "/runs") return route.fulfill({ json: { data: [], auto: false } });
      if (url.pathname === base + "/generate") {
        generated = JSON.parse(request.postData()!);
        return route.fulfill({ status: 202, json: { data: { id: "8", draftId: null, state: "queued", reason: null, tries: 0 } } });
      }
      if (url.pathname === base + "/jobs/8") {
        return route.fulfill({ json: { data: { id: "8", draftId: null, state: "failed", reason: "No films open in vizag in that period.", tries: 1 } } });
      }
      return route.fulfill({ status: 404, json: { error: "Not stubbed" } });
    });

    await page.goto("/v2/editorial/originals");
    const panel = page.getByRole("region", { name: "Write with Claude" });
    await panel.getByLabel("Guide to write").selectOption("theatre_weekly");
    await panel.getByLabel("Guide city").selectOption({ label: "Visakhapatnam" });
    await panel.getByLabel("Week").fill("2026-12-21");
    await expect(panel.getByText("Friday 2026-12-18 to Thursday 2026-12-24")).toBeVisible();
    await panel.getByRole("button", { name: "Write draft" }).click();
    await expect(panel.getByRole("status")).toContainText("No films open in vizag");
    expect(generated).toEqual({ originalType: "theatre_weekly", city: "vizag", from: "2026-12-18", to: "2026-12-24" });
  });

  test("pick an idea and land in the editor, or snooze it", async ({ page }) => {
    const ideas = [
      { key: "buzz:star film", kind: "buzz", title: "Star Film is in the news", detail: "3 sources, 4 stories in the last three days.",
        score: 54, covered: false, items: [], action: { type: "compose", originalType: "explainer", language: null, title: "Star Film" } },
      { key: "theatre_to_streaming:2026-12-14", kind: "theatre_to_streaming", title: "2 films from theatres reach streaming soon",
        detail: "Within the next two weeks: Hall Film (Netflix, 2026-12-22), Screen Film (Netflix, 2026-12-25).", score: 55, covered: false,
        items: [], action: { type: "compose", originalType: "theatre_to_streaming", language: null, title: "From theatres to streaming" } },
    ];
    const hidden: string[] = [];
    await page.route("**/api/**", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const base = "/api/v2/editorial/originals";
      if (url.pathname === "/api/session") return route.fulfill({ json: session });
      if (url.pathname === base) {
        return route.fulfill({ json: { data: [], enabled: true, claude: true, generateTypes: ["ott_weekly"],
          types: ["ott_weekly", "theatre_to_streaming", "explainer", "feature"], languages: ["Telugu"], cities: [], destinations: [] } });
      }
      if (url.pathname === base + "/runs") return route.fulfill({ json: { data: [], auto: false } });
      if (url.pathname === base + "/ideas") {
        return route.fulfill({ json: { data: ideas.filter((i) => !hidden.includes(i.key)), hiddenCount: hidden.length } });
      }
      if (url.pathname === base + "/ideas/hide") {
        expect(request.headers()["x-csrf-token"]).toBe("fixture");
        hidden.push(JSON.parse(request.postData()!).key);
        return route.fulfill({ json: { ok: true } });
      }
      return route.fulfill({ status: 404, json: { error: "Not stubbed" } });
    });

    await page.goto("/v2/editorial/originals");
    const panel = page.getByRole("region", { name: "Ideas" });
    const streaming = panel.getByRole("listitem", { name: "2 films from theatres reach streaming soon" });
    await expect(streaming).toContainText("Hall Film (Netflix, 2026-12-22)");
    await streaming.getByRole("button", { name: "Start draft" }).click();
    await expect(page.getByLabel("Headline")).toHaveValue("From theatres to streaming");
    await expect(page.getByLabel("Type")).toHaveValue("theatre_to_streaming");

    await panel.getByRole("listitem", { name: "Star Film is in the news" }).getByRole("button", { name: "Snooze a week" }).click();
    await expect(panel.getByRole("listitem", { name: "Star Film is in the news" })).toHaveCount(0);
    await expect(panel.getByRole("button", { name: "Show 1 hidden" })).toBeVisible();
  });

  test("retry a missed automatic Original", async ({ page }) => {
    const runs = [
      { id: "12", originalType: "ott_weekly", periodKey: "2027-01-04", scope: "telugu", status: "failed", scheduledFor: "2027-01-04T03:30:00Z",
        attempts: 1, reason: "Missed its time (the server was busy or down). Retry to run it now.", draftId: null, articleId: null },
    ];
    let retried = "";
    await page.route("**/api/**", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const base = "/api/v2/editorial/originals";
      if (url.pathname === "/api/session") return route.fulfill({ json: session });
      if (url.pathname === base) {
        return route.fulfill({ json: { data: [], enabled: true, types: ["ott_weekly"], languages: ["Telugu"], cities: [], destinations: [] } });
      }
      if (url.pathname === base + "/ideas") return route.fulfill({ json: { data: [], hiddenCount: 0 } });
      if (url.pathname === base + "/runs") {
        return route.fulfill({ json: { data: runs.filter((r) => url.searchParams.get("status") === "all" || r.status === "failed"), auto: true } });
      }
      if (url.pathname === base + "/report") {
        return route.fulfill({ json: { data: { day: "2027-01-05",
          yesterday: { day: "2027-01-04", counts: { published: 2, drafted: 0, skipped: 1, failed: 1, planned: 0, generating: 0 } },
          today: [{ type: "box_office_daily", scope: "", at: "11:30" }], waitingDrafts: [], missed: 1,
          claude: { tasks: 2, requests: 2, errors: 0, limit: 5 } } } });
      }
      if (url.pathname === base + "/runs/12/retry") {
        retried = request.headers()["x-csrf-token"] ?? "";
        runs[0]!.status = "planned";
        return route.fulfill({ json: { ok: true } });
      }
      return route.fulfill({ status: 404, json: { error: "Not stubbed" } });
    });

    await page.goto("/v2/editorial/originals");
    const section = page.getByRole("region", { name: "Automatic runs" });
    await expect(section.getByLabel("Morning report")).toContainText("Yesterday: 2 published, 0 held for review, 1 skipped, 1 missed.");
    await expect(section.getByLabel("Morning report")).toContainText("11:30 Box office");
    const telugu = section.getByRole("listitem", { name: "telugu 2027-01-04" });
    await expect(telugu).toContainText("Weekly OTT, Telugu");
    await expect(telugu).toContainText("Missed its time");
    await telugu.getByRole("button", { name: "Retry" }).click();
    await expect(section.getByText("Queued. It runs within a minute.")).toBeVisible();
    await expect(section.getByText("Nothing missed.")).toBeVisible();
    expect(retried).toBe("fixture");
    await section.getByRole("button", { name: "Show all runs" }).click();
    await expect(section.getByRole("listitem", { name: "telugu 2027-01-04" })).toContainText("Planned");
  });
});
