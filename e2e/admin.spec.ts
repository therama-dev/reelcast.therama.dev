import { test, expect } from "@playwright/test";
const paths = [
  "/v2",
  "/v2/editorial/publishing",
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
