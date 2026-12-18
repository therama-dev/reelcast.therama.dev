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

test.describe("ReelCast Originals", () => {
  test("the header opens Originals and every card image carries the badge", async ({ page, isMobile }) => {
    await page.goto("/");
    await expect(page.getByLabel("Theme: light")).toBeVisible();
    const nav = page.getByRole("link", { name: "Originals", exact: true });
    if (isMobile) await nav.scrollIntoViewIfNeeded();
    await nav.click();
    await expect(page).toHaveURL(/\/originals$/);
    await expect(page.getByRole("heading", { level: 1, name: "ReelCast Originals" })).toBeVisible();
    const cards = page.getByTestId("originals-grid").getByRole("article");
    await expect(cards).toHaveCount(2);
    for (const card of await cards.all()) {
      const badge = card.getByTestId("original-badge");
      await expect(badge).toHaveText("ReelCast Original");
      const [b, c] = [await badge.boundingBox(), await card.boundingBox()];
      expect(b!.x - c!.x).toBeLessThan(16);
      expect(b!.y - c!.y).toBeLessThan(16);
    }
    await expect(page.getByText(/featureplus/i)).toHaveCount(0);
  });

  test("filters write to the URL and survive a reload", async ({ page }) => {
    await page.goto("/originals");
    await expect(page.getByLabel("Theme: light")).toBeVisible();
    await page.getByRole("button", { name: "Box office" }).click();
    await expect(page).toHaveURL(/kind=box_office/);
    const grid = page.getByTestId("originals-grid");
    await expect(grid.getByRole("article")).toHaveCount(1);
    await expect(grid).toContainText("Box office this morning");
    await page.reload();
    await expect(page.getByRole("button", { name: "Box office" })).toHaveAttribute("aria-pressed", "true");
    await expect(grid.getByRole("article")).toHaveCount(1);
    await page.getByRole("button", { name: "All" }).click();
    await expect(page).toHaveURL(/\/originals$/);
    await expect(grid.getByRole("article")).toHaveCount(2);
  });

  test("an Original shows headings, a list and a carousel with the badge", async ({ page }) => {
    await page.goto("/article/11111111-1111-4111-8111-111111111111");
    await expect(page.getByLabel("Theme: light")).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "If you pick one" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 3, name: "Also new" })).toBeVisible();
    await expect(page.getByTestId("article-body").getByRole("listitem")).toHaveCount(2);
    await expect(page.getByText("Dates and platforms are as reported")).toBeVisible();
    const carousel = page.getByRole("figure");
    await expect(carousel.getByRole("img")).toHaveAttribute("alt", "Mountain Film still");
    await expect(carousel.getByTestId("original-badge")).toBeVisible();
    await expect(page.getByRole("link", { name: /Read original at/ })).toHaveCount(0);
    await carousel.getByRole("button", { name: "Next image" }).click();
    await expect(carousel.getByRole("img")).toHaveAttribute("alt", "Lake Series still");
    await carousel.getByRole("button", { name: "Previous image" }).click();
    await expect(carousel.getByRole("img")).toHaveAttribute("alt", "Mountain Film still");
  });
});

// SEO title pages: canonical URLs, redirects, 404s, structured data and sitemaps (stub API in e2e/catalog.mjs).
const jsonLd = async (page: import("@playwright/test").Page) =>
  Promise.all(
    (await page.locator('script[type="application/ld+json"]').allTextContents()).map((t) => JSON.parse(t)),
  );

test("a film page renders its facts, canonical URL and Movie structured data", async ({ page }) => {
  const response = await page.goto("/movie/101-mountain-film");
  expect(response?.status()).toBe(200);
  expect(response?.headers()["cache-control"]).toContain("s-maxage=");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mountain Film (2025)");
  await expect(page).toHaveTitle("Mountain Film (2025): Cast, Release Date & Where to Watch | Reelcast");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://reelcast.therama.dev/movie/101-mountain-film",
  );
  const [movie, crumbs] = await jsonLd(page);
  expect(movie).toMatchObject({ "@type": "Movie", name: "Mountain Film", duration: "PT2H22M" });
  expect(movie.actor[0].url).toBe("https://reelcast.therama.dev/actor/201-asha-rao");
  expect(crumbs["@type"]).toBe("BreadcrumbList");
  await expect(page.getByRole("link", { name: "Aha" })).toHaveAttribute("href", "/ott/aha");
  await page.getByRole("link", { name: /Asha Rao/ }).click();
  await expect(page).toHaveURL(/\/actor\/201-asha-rao$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Asha Rao");
});

test("old and mistyped slugs redirect permanently to the canonical URL", async ({ request }) => {
  for (const [from, to] of [
    ["/movie/101", "/movie/101-mountain-film"],
    ["/movie/101-old-name", "/movie/101-mountain-film"],
    ["/actor/201", "/actor/201-asha-rao"],
    ["/ott/AHA", "/ott/aha"],
  ]) {
    const res = await request.get(from, { maxRedirects: 0 });
    expect(res.status(), from).toBe(301);
    expect(new URL(res.headers()["location"]!, "http://x").pathname, from).toBe(to);
  }
});

test("ids without a page are real 404s", async ({ request }) => {
  for (const path of ["/movie/999-nothing", "/series/101-mountain-film", "/actor/999", "/ott/no-such-platform", "/movie/abc"]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
});

test("a person page links their films and carries Person structured data", async ({ page }) => {
  await page.goto("/actor/201-asha-rao");
  await expect(page.getByText("Born 4 March 1990 in Hyderabad, India")).toBeVisible();
  const [person] = await jsonLd(page);
  expect(person).toMatchObject({ "@type": "Person", name: "Asha Rao", birthDate: "1990-03-04" });
  await page.getByRole("link", { name: /Mountain Film/ }).click();
  await expect(page).toHaveURL(/\/movie\/101-mountain-film$/);
});

test("a platform page lists its titles and is reachable from the OTT calendar", async ({ page }) => {
  await page.goto("/ott?view=month&date=2025-05-02");
  await page.getByRole("navigation", { name: "New releases by platform" }).getByRole("link", { name: "Aha" }).click();
  await expect(page).toHaveURL(/\/ott\/aha$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("New on Aha");
  const [collection] = await jsonLd(page);
  expect(collection.mainEntity.itemListElement[0].url).toBe("https://reelcast.therama.dev/movie/101-mountain-film");
  await page.getByRole("link", { name: /Mountain Film/ }).click();
  await expect(page).toHaveURL(/\/movie\/101-mountain-film$/);
});

test("the OTT calendar links a matched title to its page", async ({ page }) => {
  await page.goto("/ott?view=day&date=2025-05-02");
  await expect(page.getByLabel("Theme: light")).toBeVisible();
  await page.getByRole("button", { name: /Mountain Film/ }).click();
  await page.getByRole("link", { name: "Cast, details and where to watch →" }).click();
  await expect(page).toHaveURL(/\/movie\/101-mountain-film$/);
});

test("sitemaps and robots.txt point crawlers at every page", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Sitemap: https://reelcast.therama.dev/sitemap.xml");
  const index = await request.get("/sitemap.xml");
  expect(index.headers()["content-type"]).toContain("application/xml");
  expect(await index.text()).toContain("<loc>https://reelcast.therama.dev/sitemaps/movies.xml</loc>");
  const movies = await (await request.get("/sitemaps/movies.xml")).text();
  expect(movies).toContain("<loc>https://reelcast.therama.dev/movie/101-mountain-film</loc><lastmod>2026-12-01</lastmod>");
  expect(await (await request.get("/sitemaps/people.xml")).text()).toContain("/actor/201-asha-rao");
  expect(await (await request.get("/sitemaps/platforms.xml")).text()).toContain("/ott/aha");
  expect((await request.get("/sitemaps/nope.xml")).status()).toBe(404);
});

// Awards polls, against the in-memory poll store in e2e/catalog.mjs. Each test has its own browser
// context, so its own voter cookie. Oscars voting (and the home banner) close on 2027-01-21 13:30 UTC.
test.describe("awards polls", () => {
  test.skip(Date.now() >= Date.parse("2027-01-21T13:30:00Z"), "Oscars voting has closed");
  const category = "/polls/oscars/animated-short-film";

  test("home banner leads to the polls", async ({ page }) => {
    // The list view: the stub catalog has no managed home page for the default tile view.
    await page.goto("/?view=list");
    await expect(
      page.getByRole("heading", { name: "Think you can call the winners?" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Yes, I'm in" }).click();
    await expect(page).toHaveURL(/\/polls$/);
    await expect(page.getByRole("link", { name: /Oscar nominations/ })).toBeVisible();
  });

  test("pick an award, a category and a nominee, then see the results", async ({ page }) => {
    await page.goto("/polls");
    await page.getByRole("link", { name: /Oscar nominations/ }).click();
    await expect(page).toHaveURL(/\/polls\/oscars$/);
    await page.getByRole("link", { name: /^Animated Short Film/ }).click();
    await expect(page).toHaveURL(new RegExp(category + "$"));
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Animated Short Film");

    await expect(page.locator("fieldset")).toBeEnabled();
    // The radio itself is visually hidden; readers pick by its card (the label).
    await page.locator("label", { has: page.locator('input[value="apart"]') }).click();
    await expect(page.locator('input[value="apart"]')).toBeChecked();
    await expect(page.getByText("Votes are final.")).toBeVisible();
    await page.getByRole("button", { name: "Lock in my vote" }).click();

    await expect(page.getByText("Your vote is in.")).toBeVisible();
    await expect(page.getByRole("link", { name: /Next: Casting/ })).toBeVisible();

    // The vote is kept for this browser: results again after a reload, and the ballot shows the pick.
    await page.reload();
    await expect(page.getByText("Your vote is in.")).toBeVisible();
    await page.goto("/polls/oscars");
    await expect(page.getByRole("progressbar", { name: "1 of 12 categories voted" })).toBeVisible();
    await expect(page.getByText("Your pick: Apart")).toBeVisible();
  });

  test("a second vote in the same poll keeps the first pick", async ({ page, baseURL }) => {
    await page.goto(category);
    const vote = (option: string) =>
      page.request.post("/api/polls", {
        headers: { origin: baseURL!, "content-type": "application/json" },
        data: { poll: "oscars99-animated-short-film", option },
      });
    const first = await vote("apart");
    expect(first.status()).toBe(200);
    const again = await vote("because-today-is-saturday");
    expect(again.status()).toBe(409);
    expect(await again.json()).toMatchObject({
      error: "You've already voted in this poll.",
      myVote: "apart",
    });
    await page.reload();
    await expect(page.getByText("Your vote is in.")).toBeVisible();
  });

  test("votes from another site are refused", async ({ page }) => {
    const res = await page.request.post("/api/polls", {
      headers: { origin: "https://elsewhere.example", "content-type": "application/json" },
      data: { poll: "oscars99-animated-short-film", option: "apart" },
    });
    expect(res.status()).toBe(403);
  });

  test("short share links open the poll", async ({ page }) => {
    const short = await page.request.get("/p/1e00k", { maxRedirects: 0 });
    expect(short.status()).toBe(301);
    expect(short.headers()["location"]).toBe(category);
    expect((await page.request.get("/p/zzzzz", { maxRedirects: 0 })).status()).toBe(404);
    await page.goto("/p/1e00k");
    await expect(page).toHaveURL(new RegExp(category + "$"));
  });
});

// The poll share images the social posts and link previews use: exact sizes, so no platform crops or refuses them.
test.describe("poll share images", () => {
  // Width and height from a JPEG's frame header (SOF0 or SOF1: baseline, which Instagram needs).
  const jpegSize = (bytes: Buffer) => {
    let i = 2;
    while (i + 9 < bytes.length && bytes[i] === 0xff) {
      const marker = bytes[i + 1]!;
      if (marker === 0xc0 || marker === 0xc1) {
        return {
          width: bytes.readUInt16BE(i + 7),
          height: bytes.readUInt16BE(i + 5),
          baseline: true,
        };
      }
      if (marker >= 0xc2 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { width: 0, height: 0, baseline: false };
      }
      i += 2 + bytes.readUInt16BE(i + 2);
    }
    return null;
  };
  const poll = "oscars99-animated-short-film";

  for (const [suffix, width, height] of [
    ["", 1200, 630],
    ["-post", 1080, 1350],
    ["-story", 1080, 1920],
    ["-results-post", 1080, 1350],
    ["-results-story", 1080, 1920],
  ] as const) {
    test(`${poll}${suffix}.jpg is a ${width} by ${height} baseline JPEG`, async ({ request }) => {
      const res = await request.get(`/og/polls/${poll}${suffix}.jpg`);
      expect(res.status()).toBe(200);
      expect(res.headers()["content-type"]).toBe("image/jpeg");
      const bytes = await res.body();
      expect(bytes.length).toBeLessThan(900_000);
      expect(jpegSize(bytes)).toEqual({ width, height, baseline: true });
    });
  }

  test("a ballot image is cached for a day and a results image for five minutes", async ({
    request,
  }) => {
    const ballot = await request.get(`/og/polls/${poll}-post.jpg`);
    // Ten minutes instead when a poster could not be loaded, so the image is drawn again soon.
    expect(ballot.headers()["cache-control"]).toMatch(/s-maxage=(86400|600)\b/);
    const results = await request.get(`/og/polls/${poll}-results-post.jpg`);
    expect(results.headers()["cache-control"]).toContain("s-maxage=300");
  });

  test("an unknown poll or name has no image", async ({ request }) => {
    expect((await request.get("/og/polls/not-a-poll-post.jpg")).status()).toBe(404);
    expect((await request.get("/og/polls/oscars99-animated-short-film.png")).status()).toBe(404);
  });
});
