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
