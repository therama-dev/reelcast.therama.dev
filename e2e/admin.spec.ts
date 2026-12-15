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
