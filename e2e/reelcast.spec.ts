import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page, baseURL }) => {
  // A restored preference signals that the server-rendered controls have hydrated.
  await page.addInitScript(() => localStorage.setItem("reelcast-theme", "light"));
  await page.route("**/*", (route) =>
    route
      .request()
      .url()
      .startsWith(baseURL + "/")
      ? route.continue()
      : route.abort(),
  );
});
for (const path of ["/calendar", "/ott"]) {
  const filter = path === "/ott" ? "platform" : "city";
  for (const [view, from, previous, next] of [
    ["day", "2024-02-29", "2024-02-28", "2024-03-01"],
    ["day", "2025-01-01", "2024-12-31", "2025-01-02"],
    ["day", "2025-02-28", "2025-02-27", "2025-03-01"],
    ["week", "2024-03-01", "2024-02-23", "2024-03-08"],
    ["week", "2025-01-02", "2024-12-26", "2025-01-09"],
    ["week", "2026-04-28", "2026-04-21", "2026-05-05"],
    ["month", "2024-01-31", "2023-12-31", "2024-02-29"],
    ["month", "2025-03-31", "2025-02-28", "2025-04-30"],
    ["month", "2026-12-15", "2026-11-15", "2027-01-15"],
  ]) {
    for (const [direction, target] of [
      ["Previous", previous],
      ["Next", next],
    ]) {
      test([path, view, from, direction].join(" "), async ({ page }) => {
        await page.goto(path + "?view=" + view + "&date=" + from + "&" + filter + "=demo");
        await expect(page.getByLabel("Theme: light")).toBeVisible();
        await page.getByRole("button", { name: direction, exact: true }).click();
        await expect(page).toHaveURL(
          (url) =>
            url.searchParams.get("date") === target && url.searchParams.get(filter) === "demo",
        );
        await expect(
          page.getByRole("tab", { name: new RegExp("^" + view + "$", "i") }),
        ).toHaveAttribute("aria-selected", "true");
        await page.goBack();
        await expect(page).toHaveURL((url) => url.searchParams.get("date") === from);
      });
    }
  }
  const views = ["day", "week", "month"];
  for (const view of views)
    for (const target of views.filter((v) => v !== view)) {
      test(path + " switch " + view + " to " + target, async ({ page }) => {
        await page.goto(path + "?view=" + view + "&date=2025-05-02");
        await expect(page.getByLabel("Theme: light")).toBeVisible();
        await page.getByRole("tab", { name: new RegExp("^" + target + "$", "i") }).click();
        await expect(page).toHaveURL(
          (url) =>
            url.searchParams.get("view") === target &&
            url.searchParams.get("date") === "2025-05-02",
        );
        await page.reload();
        await expect(
          page.getByRole("tab", { name: new RegExp("^" + target + "$", "i") }),
        ).toHaveAttribute("aria-selected", "true");
      });
    }
}
for (const q of [
  "  Film news  ",
  "A&B + C",
  "తెలుగు",
  "#1",
  "A/B?",
  "🎬",
  "x".repeat(125),
  "   ",
]) {
  test("submit search " + q, async ({ page }) => {
    await page.goto("/about");
    const field = page.getByRole("searchbox");
    await field.fill(q);
    await field.press("Enter");
    const term = q.trim().slice(0, 120);
    await expect(page.locator("h1")).toHaveText(
      term ? "Results for “" + term + "”" : "Search articles",
    );
    await expect(
      page.getByText(
        term ? "No matching articles found." : "Enter a title, publisher, or topic above.",
      ),
    ).toBeVisible();
  });
}

for (const [type, title, other] of [
  ["Movies", "Mountain Film", "Lake Series"],
  ["Web Series", "Lake Series", "Mountain Film"],
]) {
  test(type + " clears the old platform and opens the correct evidence", async ({ page }) => {
    await page.goto("/ott?date=2025-05-02&view=day&platform=demo");
    await expect(page.getByLabel("Theme: light")).toBeVisible();
    await page.getByRole("tab", { name: type, exact: true }).click();
    await expect(page).toHaveURL((url) => !url.searchParams.has("platform"));
    await expect(page.getByText(other, { exact: true })).toHaveCount(0);
    await page.getByText(title, { exact: true }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: title })).toBeVisible();
    await expect(dialog.getByText("Confirmed for 2 May.")).toBeVisible();
    await expect(dialog.getByRole("link", { name: /Source: Daily/ })).toHaveAttribute(
      "href",
      "https://example.org/story",
    );
    await expect(dialog.getByRole("link", { name: /IMDb\s*8\.1/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });
}

for (const [path, heading, left] of [
  ["/oscars", "Oscars", "Shortlists"],
  ["/golden-globes", "Golden Globes", "Nominations"],
] as const) {
  test(path + " shows nominations beside its stories", async ({ page, viewport }) => {
    const narrow = (viewport?.width ?? 0) < 1024;
    await page.goto(path);
    await expect(page.getByLabel("Theme: light")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    const nominations = page.getByRole("region", { name: left, exact: true });
    const articles = page.getByRole("region", { name: "Articles", exact: true });
    await expect(nominations).toBeVisible();
    if (narrow) {
      await expect(articles).toBeHidden();
      await page.getByRole("button", { name: "Articles", exact: true }).click();
      await expect(articles).toBeVisible();
      await expect(nominations).toBeHidden();
    } else {
      const a = (await nominations.boundingBox())!;
      const b = (await articles.boundingBox())!;
      expect(a.y).toBe(b.y);
      expect(a.x + a.width).toBeLessThan(b.x);
      expect(Math.abs(a.width - b.width)).toBeLessThanOrEqual(1);
    }
    await expect(articles.getByRole("article")).toHaveCount(20);
    await articles.getByRole("button", { name: "Load more stories" }).click();
    await expect(articles.getByRole("article")).toHaveCount(21);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test(path + " filters stories by a nominee and keeps it in the address", async ({ page, viewport }) => {
    await page.goto(path);
    await expect(page.getByLabel("Theme: light")).toBeVisible();
    await page.getByRole("button", { name: "Mountain Film", exact: true }).click();
    await expect(page).toHaveURL((url) => url.searchParams.get("title") === "Mountain Film");
    if ((viewport?.width ?? 0) < 1024) {
      await page.getByRole("button", { name: "Articles", exact: true }).click();
    }
    const articles = page.getByRole("region", { name: "Articles", exact: true });
    await expect(articles.getByRole("article")).toHaveCount(1);
    await articles.getByRole("button", { name: "Clear" }).click();
    await expect(page).toHaveURL((url) => !url.searchParams.has("title"));
    await expect(articles.getByRole("article")).toHaveCount(20);
  });
}

test("header links open both awards pages and the group filter narrows categories", async ({ page }) => {
  await page.goto("/about");
  await expect(page.getByLabel("Theme: light")).toBeVisible();
  await page.getByRole("navigation").first().getByRole("link", { name: "Golden Globes" }).click();
  await expect(page.getByRole("region", { name: "Picture" })).toBeVisible();
  await page.getByRole("button", { name: "Television" }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get("group") === "tv");
  await expect(page.getByRole("region", { name: "Picture" })).toHaveCount(0);
  await page.getByRole("navigation").first().getByRole("link", { name: "Oscars" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Oscars" })).toBeVisible();
});

test.describe("digest email links", () => {
  const token = "a".repeat(43);
  const info = (scope: string) => ({
    scope,
    state: "valid",
    email: "r***@example.com",
    status: scope === "confirm" ? "pending" : "active",
    frequencies: ["weekly"],
    targetFrequencies: ["weekly"],
  });
  test("confirm takes one tap", async ({ page }) => {
    await page.route(/\/api\/digests\/manage\?/, (route) =>
      route.fulfill({ json: { data: info("confirm") } }),
    );
    await page.route("**/api/digests/confirm", (route) =>
      route.fulfill({ json: { state: "confirmed", frequencies: ["weekly"] } }),
    );
    await page.goto("/digest/confirm?token=" + token);
    const confirm = page.waitForRequest("**/api/digests/confirm");
    await page.getByRole("button", { name: "Yes, confirm my subscription" }).click();
    expect((await confirm).postDataJSON()).toEqual({ token });
    await expect(page.getByText("You're in")).toBeVisible();
  });
  test("unsubscribe needs one confirm click", async ({ page }) => {
    await page.route(/\/api\/digests\/manage\?/, (route) =>
      route.fulfill({ json: { data: info("unsubscribe") } }),
    );
    let posted = false;
    await page.route("**/api/digests/unsubscribe", (route) => {
      posted = true;
      return route.fulfill({ json: { state: "unsubscribed" } });
    });
    await page.goto("/digest/unsubscribe?token=" + token);
    await expect(page.getByText("r***@example.com")).toBeVisible();
    expect(posted).toBe(false);
    await page.getByRole("button", { name: "Unsubscribe", exact: true }).click();
    await expect(page.getByText("You're unsubscribed")).toBeVisible();
    expect(posted).toBe(true);
  });
});
