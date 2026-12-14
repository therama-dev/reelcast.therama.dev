import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createAdminRouter } from "./router";

beforeEach(() => {
  if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

const base = "/api/v2/editorial/videos";
const articleId = "5f7791b7-820a-4b7f-b58b-61910e058f3f";
const title =
  "Avengers Doomsday advance booking: Marvel film crosses Rs 190 crore in India pre-sales";
const jobId = "f83a0bb8-c88d-41c8-97e7-baf6128c00e5";
const articleUrl = "https://reelcast.therama.dev/article/" + articleId;
const shortArticleUrl = "https://r.example.test/doomsday";
const archiveSha256 = "f".repeat(64);

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("applies a shared schedule, approves an individual override and stops idle status traffic", async () => {
  const history = {
    data: [
      {
        id: jobId,
        title,
        articleUrl,
        imageUrl: null,
        archiveStatus: "verified",
        status: "completed",
        voice: "michael",
        duration: 59,
        createdAt: "2026-12-13T10:00:00Z",
        deliveries: [],
      },
    ],
    nextCursor: null,
    voices: [{ id: "michael", label: "Michael" }],
    defaultVoice: "michael",
    enabled: true,
    archiveEnabled: true,
  };
  const eligibility = {
    eligible: true,
    reason: null,
    maxBytes: 50000000,
    minSeconds: 0,
    maxSeconds: 180,
  };
  const job = {
    id: jobId,
    title,
    articleId,
    voice: "michael",
    articleUrl,
    shortArticleUrl,
    artifact: { duration: 59, bytes: 1000 },
    archiveAssets: { video: { sha256: archiveSha256 } },
    telegram: { enabled: true },
    telegramChannel: { channel: "@fixture", title: "Fixture channel" },
    metaReels: [
      { destination: "facebook", enabled: true, accountId: "1234" },
      { destination: "instagram", enabled: true, accountId: "2345" },
    ],
    eligibility: {
      telegram: eligibility,
      facebook: eligibility,
      instagram: eligibility,
      bluesky: eligibility,
      threads: eligibility,
      youtube: eligibility,
    },
    reelcast: null,
    youtubeTest: {
      enabled: true,
      channelId: "UC" + "a".repeat(22),
      manifestSha256: "e".repeat(64),
      draft: {
        title: "Doomsday pre-sales",
        description: "Read the story",
        tags: ["Marvel"],
        categoryId: "24",
      },
    },
    socialUploads: [
      {
        destination: "bluesky",
        target: "reelcast.example.test",
        accountLabel: "@reelcast.example.test",
        enabled: true,
        draft: { message: "Doomsday pre-sales #Avengers", detail: "Vertical video with captions" },
        limits: { message: 300, detail: 1000 },
      },
      {
        destination: "threads",
        target: "123",
        accountLabel: "123",
        enabled: true,
        draft: { message: "Doomsday on Threads", detail: "Marvel" },
        limits: { message: 500, detail: 50 },
      },
    ],
    socialMetadata: {
      enabled: true,
      status: "ready",
      lastError: null,
      drafts: {
        telegram: { caption: "Doomsday pre-sales", hashtags: ["#Doomsday"] },
        instagram: { text: "Film update" },
        facebook: { text: "Marvel advance booking" },
      },
    },
  };
  let approved = false;
  const fetch = vi.fn(async (path: string, request?: RequestInit) => {
    if (path === "/api/session")
      return Response.json({ authenticated: true, csrf: "studio-fixture" });
    if (path.startsWith(base + "/studio/history?")) return Response.json(history);
    if (path.startsWith(base + "/articles?"))
      return Response.json({
        data: [
          {
            articleId,
            title,
            publisher: "Fixture news",
            articleUrl,
            imageUrl: "https://example.test/art.jpg",
          },
        ],
      });
    if (path === base + "/jobs/" + jobId + "?studio=1") return Response.json({ data: job });
    if (path === base + "/studio/" + jobId + "/status")
      return Response.json({
        data: {
          id: jobId,
          active: false,
          status: "completed",
          stage: "validation",
          archiveStatus: "verified",
          attemptCount: 1,
          metadataStatus: "ready",
          siteStatus: null,
          deliveries: approved
            ? [
                {
                  destination: "telegram",
                  status: "sent",
                  postUrl: "https://t.me/fixture/123",
                  attemptCount: 1,
                  updatedAt: null,
                  lastError: null,
                },
                {
                  destination: "facebook",
                  status: "failed",
                  attemptCount: 1,
                  updatedAt: null,
                  lastError: "Fixture rejected",
                  retryable: true,
                },
                {
                  destination: "bluesky",
                  status: "sent",
                  postUrl: "https://bsky.app/profile/reelcast.example.test/post/3jzfcijpj2z2a",
                  attemptCount: 1,
                  updatedAt: null,
                  lastError: null,
                },
                {
                  destination: "threads",
                  status: "scheduled",
                  scheduledAt: "2099-06-01T14:30:00.000Z",
                  attemptCount: null,
                  updatedAt: null,
                  lastError: null,
                },
              ]
            : [],
        },
      });
    if (path === base + "/studio/" + jobId + "/approve" && request?.method === "POST") {
      const data = JSON.parse(String(request.body));
      expect(data).toEqual({
        archiveSha256,
        articleUrl: shortArticleUrl,
        destinations: [
          {
            destination: "telegram",
            copy: { channel: "@fixture", caption: "Doomsday pre-sales", hashtags: ["#Doomsday"] },
          },
          {
            destination: "facebook",
            copy: {
              accountId: "1234",
              text: "Edited booking update",
              scheduledAt: "2099-06-01T14:30:00.000Z",
            },
          },
          {
            destination: "bluesky",
            copy: {
              target: "reelcast.example.test",
              message: "Doomsday pre-sales #Avengers",
              detail: "Vertical video with captions",
            },
          },
          {
            destination: "threads",
            copy: {
              target: "123",
              message: "Doomsday on Threads",
              detail: "Marvel",
              scheduledAt: "2099-06-01T14:30:00.000Z",
            },
          },
          {
            destination: "youtube",
            copy: {
              channelId: "UC" + "a".repeat(22),
              manifestSha256: "e".repeat(64),
              copy: {
                title: "Doomsday pre-sales",
                description: "Read the story",
                tags: ["Marvel"],
                categoryId: "24",
                madeForKids: false,
              },
              scheduledAt: "2099-06-01T15:30:00.000Z",
            },
          },
        ],
      });
      approved = true;
      return Response.json(
        {
          data: {
            destinations: ["telegram", "facebook", "bluesky", "threads", "youtube"],
          },
        },
        { status: 202 },
      );
    }
    throw new Error("Unexpected API path " + path);
  });
  vi.stubGlobal("fetch", fetch);
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createAdminRouter(
    createMemoryHistory({ initialEntries: ["/v2/editorial/studio"] }),
  );
  render(
    <QueryClientProvider client={cache}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  fireEvent.change(await screen.findByRole("searchbox", { name: "Search articles" }), {
    target: { value: articleUrl },
  });
  fireEvent.click(screen.getByRole("button", { name: "Search articles" }));
  fireEvent.click(await screen.findByRole("button", { name: new RegExp("Fixture news") }));
  const version = await screen.findByRole("button", { name: /Review saved video/ });
  fireEvent.click(version);
  await screen.findByText("Verified and ready to publish", { exact: false });
  const composer = screen.getByRole("link", { name: "Open X composer" });
  const intent = new URL(composer.getAttribute("href")!, "https://admin.example.test");
  expect(intent.pathname).toBe("/api/v2/editorial/articles/" + articleId + "/x-compose");
  expect(intent.searchParams.get("text")).toBe(title);
  expect(intent.searchParams.get("format")).toBe("video");
  expect(intent.searchParams.has("url")).toBe(false);
  expect(composer).toHaveAttribute("target", "_blank");
  expect(screen.getByRole("link", { name: "Download verified MP4" })).toHaveAttribute(
    "href", base + "/studio/" + jobId + "/download",
  );
  const review = screen.getByRole("region", { name: "Social platform previews" });
  expect(screen.getByRole("tab", { name: /Queue & History/ })).toBeVisible();
  fireEvent.click(within(review).getByRole("checkbox", { name: "Telegram" }));
  fireEvent.click(within(review).getByRole("checkbox", { name: "Facebook Reels" }));
  fireEvent.click(within(review).getByRole("checkbox", { name: "Bluesky" }));
  fireEvent.click(within(review).getByRole("checkbox", { name: "Threads" }));
  fireEvent.click(within(review).getByRole("checkbox", { name: "YouTube Shorts" }));
  // Expand YouTube, Facebook, and Threads cards to inspect/edit individual fields
  const ytCard = within(review).getByRole("article", { name: "YouTube Shorts preview" });
  fireEvent.click(within(ytCard).getByRole("button", { name: /Edit/ }));
  fireEvent.change(within(ytCard).getByLabelText("YouTube audience"), {
    target: { value: "general" },
  });
  const fbCard = within(review).getByRole("article", { name: "Facebook Reels preview" });
  fireEvent.click(within(fbCard).getByRole("button", { name: /Edit/ }));
  const threadsCard = within(review).getByRole("article", { name: "Threads preview" });
  fireEvent.click(within(threadsCard).getByRole("button", { name: /Edit/ }));
  const shared = within(review).getByLabelText("Shared publish time (IST)");
  const apply = within(review).getByRole("button", { name: "Apply to 3 selected platforms" });
  expect(apply).toBeDisabled();
  fireEvent.change(shared, { target: { value: "2000-01-01T20:00" } });
  expect(apply).toBeDisabled();
  fireEvent.change(shared, { target: { value: "2099-06-01T20:00" } });
  expect(apply).toBeEnabled();
  fireEvent.click(apply);
  for (const platform of ["Facebook Reels", "Threads", "YouTube Shorts"]) {
    expect(within(review).getByLabelText(platform + " publish time (IST)")).toHaveValue(
      "2099-06-01T20:00",
    );
  }
  const instagramNow = within(review).getByRole("checkbox", {
    name: /Instagram Reels.*Publish now/,
  });
  fireEvent.click(instagramNow);
  const igCard = within(review).getByRole("article", { name: "Instagram Reels preview" });
  fireEvent.click(within(igCard).getByRole("button", { name: /Edit/ }));
  fireEvent.change(within(igCard).getByLabelText("Instagram Reels caption or description"), {
    target: { value: "Reviewed Instagram copy" },
  });
  expect(within(review).queryByLabelText("Instagram Reels publish time (IST)")).toBeNull();
  expect(
    within(review).getByRole("button", { name: "Apply to 3 selected platforms" }),
  ).toBeVisible();
  fireEvent.click(within(review).getByRole("button", { name: "Schedule in Meta Business Suite" }));
  expect(instagramNow).not.toBeChecked();
  const handoff = await screen.findByRole("article", { name: "Instagram Reels delivery" });
  expect(
    within(handoff).getAllByText(/Reviewed Instagram copy.*https:\/\/r.example.test\/doomsday/s)
      .length,
  ).toBeGreaterThanOrEqual(1);
  const instagramApproval = within(handoff).getByRole("checkbox", { name: /Instagram scheduling/ });
  expect(instagramApproval).toBeDisabled();
  expect(within(handoff).queryByRole("link", { name: "Open Meta Business Suite" })).toBeNull();
  expect(
    within(review).getByText(/Doomsday pre-sales #Avengers.*https:\/\/r.example.test\/doomsday/s),
  ).toBeVisible();
  const approval = within(review).getByRole("checkbox", {
    name: /I reviewed the video and approve the displayed copy/,
  });
  expect(approval).toBeDisabled();
  fireEvent.playing(screen.getByLabelText("Saved video preview"));
  fireEvent.click(instagramApproval);
  expect(within(handoff).getByRole("link", { name: "Open Meta Business Suite" })).toHaveAttribute(
    "href",
    "https://business.facebook.com/latest/planner",
  );
  expect(within(handoff).getByRole("link", { name: "Download verified MP4" })).toBeVisible();
  expect(within(handoff).getByRole("link", { name: "Download Meta 4:5 MP4" })).toHaveAttribute(
    "href",
    "/api/v2/editorial/videos/studio/f83a0bb8-c88d-41c8-97e7-baf6128c00e5/download?format=meta",
  );
  expect(fetch.mock.calls.filter(([path]) => path.endsWith("/approve"))).toHaveLength(0);
  fireEvent.click(approval);
  fireEvent.change(within(review).getByLabelText("Facebook Reels caption or description"), {
    target: { value: "Edited booking update" },
  });
  const send = within(review).getByRole("button", { name: "Approve selected and save schedule" });
  expect(send).toBeDisabled();
  fireEvent.click(approval);
  expect(send).toBeEnabled();
  fireEvent.change(within(review).getByLabelText("YouTube Shorts publish time (IST)"), {
    target: { value: "2099-06-01T21:00" },
  });
  expect(within(review).getByLabelText("Threads publish time (IST)")).toHaveValue(
    "2099-06-01T20:00",
  );
  expect(send).toBeDisabled();
  expect(fetch.mock.calls.filter(([path]) => path.endsWith("/approve"))).toHaveLength(0);
  fireEvent.click(approval);
  fireEvent.click(send);
  const postLinks = await screen.findAllByRole("link", { name: "View post" });
  expect(postLinks.map((link) => link.getAttribute("href"))).toEqual(
    expect.arrayContaining([
      "https://t.me/fixture/123",
      "https://bsky.app/profile/reelcast.example.test/post/3jzfcijpj2z2a",
    ]),
  );
  expect(screen.getByRole("button", { name: "Retry saved copy" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Cancel schedule" })).toBeVisible();
  const reads = fetch.mock.calls.length;
  vi.useFakeTimers();
  await act(() => vi.advanceTimersByTimeAsync(6000));
  expect(fetch.mock.calls.length).toBe(reads);
  expect(fetch.mock.calls.filter(([path]) => path.endsWith("/approve"))).toHaveLength(1);
  expect(router.state.location.search).toMatchObject({ job: jobId });
}, 15000);

it("aborts a running video and regenerates the same article with revised options", async () => {
  const replacementId = "da5f1495-3c2f-4eae-8ecd-7d6f1e803b8e";
  const article = {
    articleId,
    title,
    articleUrl,
    publisher: "Fixture news",
    imageUrl: "https://example.test/art.jpg",
  };
  let aborted = false;
  let generated = false;
  const fetch = vi.fn(async (path: string, request?: RequestInit) => {
    const status = aborted ? "cancelled" : "running";
    if (path === "/api/session")
      return Response.json({ authenticated: true, csrf: "studio-fixture" });
    if (path.startsWith(base + "/articles?")) return Response.json({ data: [article] });
    if (path.startsWith(base + "/studio/history?"))
      return Response.json({
        data: [
          {
            id: jobId,
            title,
            articleUrl,
            status,
            archiveStatus: "pending",
            duration: null,
            voice: "michael",
            createdAt: "2026-12-13T10:00:00Z",
            deliveries: [],
          },
        ],
        nextCursor: null,
        voices: [
          { id: "michael", label: "Michael" },
          { id: "bella", label: "Bella" },
        ],
        defaultVoice: "michael",
        enabled: true,
        archiveEnabled: true,
      });
    if ([jobId, replacementId].some((id) => path === base + "/jobs/" + id + "?studio=1")) {
      return Response.json({
        data: {
          ...article,
          id: path.includes(replacementId) ? replacementId : jobId,
          shortArticleUrl,
          voice: "michael",
          audioSpeed: 0.94,
          archiveAssets: null,
          telegram: { enabled: true },
        },
      });
    }
    if (path.endsWith("/status")) {
      const replacement = path.includes(replacementId);
      return Response.json({
        data: {
          id: replacement ? replacementId : jobId,
          active: replacement || !aborted,
          status: replacement ? "queued" : status,
          stage: "narration",
          attemptCount: replacement ? 0 : 1,
          archiveStatus: "pending",
          metadataStatus: null,
          deliveries: [],
        },
      });
    }
    if (path === base + "/studio/" + jobId + "/abort" && request?.method === "POST") {
      expect(new Headers(request.headers).get("x-csrf-token")).toBe("studio-fixture");
      aborted = true;
      return Response.json({ data: { id: jobId, status: "cancelled" } });
    }
    if (path === base + "/articles/" + articleId + "/generate" && request?.method === "POST") {
      expect(aborted).toBe(true);
      expect(JSON.parse(String(request.body))).toEqual({
        requestId: expect.any(String),
        voice: "bella",
        audioSpeed: 1.3,
        customImage: "Zml4dHVyZQ==",
      });
      generated = true;
      return Response.json({ data: { id: replacementId } }, { status: 202 });
    }
    throw new Error("Unexpected API path " + path);
  });
  vi.stubGlobal("fetch", fetch);
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createAdminRouter(
    createMemoryHistory({ initialEntries: ["/v2/editorial/studio?job=" + jobId] }),
  );
  render(
    <QueryClientProvider client={cache}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

  const review = await screen.findByRole("region", { name: "Video review" });
  expect(await within(review).findByText(/Generating voice and timed captions/)).toBeVisible();
  const stop = await within(review).findByRole("button", { name: "Abort generation" });
  fireEvent.click(stop);
  expect(await within(review).findByText(/Generation aborted/)).toBeVisible();
  const regen = within(review).getByRole("button", { name: "Change options and regenerate" });
  expect(regen).toBeEnabled();
  fireEvent.click(regen);
  const create = await screen.findByRole("region", { name: "Create a video" });
  fireEvent.change(within(create).getByLabelText("Audio speed"), { target: { value: "1.3" } });
  expect(within(create).getByLabelText("Audio speed")).toHaveValue(1.3);
  fireEvent.change(within(create).getByLabelText("Narration voice"), {
    target: { value: "bella" },
  });
  fireEvent.change(within(create).getByLabelText(/^Custom image/), {
    target: { files: [new File(["fixture"], "replacement.png", { type: "image/png" })] },
  });
  const generate = within(create).getByRole("button", { name: "Generate video in Studio" });
  await waitFor(() => expect(generate).toBeEnabled());
  fireEvent.click(generate);
  await waitFor(() => expect(router.state.location.search).toMatchObject({ job: replacementId }));
  expect(generated).toBe(true);
  expect(fetch.mock.calls.filter(([path]) => path.endsWith("/abort"))).toHaveLength(1);
  expect(fetch.mock.calls.some(([path]) => path.endsWith("/approve"))).toBe(false);
});

it("verifies Video Studio 2.0 E2E: history 9-dot matrix, create slider, single playback unlock for ReelCast, AI copy regen, logs popover, and IST presets", async () => {
  const manifestSha256 = "e".repeat(64);
  const history = {
    data: [
      {
        id: jobId,
        title,
        articleUrl,
        imageUrl: "https://example.test/art.jpg",
        archiveStatus: "verified",
        status: "completed",
        voice: "michael",
        duration: 59,
        createdAt: "2026-12-13T10:00:00Z",
        deliveries: [
          {
            destination: "telegram",
            status: "sent",
            postUrl: "https://t.me/fixture/123",
            attemptCount: 1,
            updatedAt: "2026-12-13T10:05:00Z",
            lastError: null,
            history: [
              {
                id: "evt-1",
                stage: "sent",
                attempt: 1,
                error: null,
                at: "2026-12-13T10:05:00Z",
              },
            ],
          },
        ],
      },
    ],
    nextCursor: null,
    voices: [{ id: "michael", label: "Michael" }],
    defaultVoice: "michael",
    enabled: true,
    archiveEnabled: true,
  };
  const eligibility = {
    eligible: true,
    reason: null,
    maxBytes: 50000000,
    minSeconds: 0,
    maxSeconds: 180,
  };
  const job = {
    id: jobId,
    title,
    articleId,
    voice: "michael",
    articleUrl,
    shortArticleUrl,
    artifact: { duration: 59, bytes: 1000 },
    archiveAssets: { video: { sha256: archiveSha256 }, manifest: { sha256: manifestSha256 } },
    telegram: { enabled: true },
    telegramChannel: { channel: "@fixture", title: "Fixture channel" },
    metaReels: [
      { destination: "facebook", enabled: true, accountId: "1234" },
      { destination: "instagram", enabled: true, accountId: "2345" },
    ],
    eligibility: {
      reelcast: eligibility,
      telegram: eligibility,
      facebook: eligibility,
      instagram: eligibility,
      threads: eligibility,
      youtube: eligibility,
    },
    reelcast: {
      title,
      summary: "Marvel film pre-sales summary",
      articleUrl,
      activeJobId: null,
      enabled: true,
      publication: null,
    },
    youtubeTest: {
      enabled: true,
      channelId: "UC" + "a".repeat(22),
      manifestSha256,
      draft: {
        title: "Doomsday pre-sales",
        description: "Read the story",
        tags: ["Marvel"],
        categoryId: "24",
      },
    },
    socialUploads: [
      {
        destination: "threads",
        target: "123",
        accountLabel: "123",
        enabled: true,
        draft: { message: "Doomsday on Threads", detail: "Marvel" },
        limits: { message: 500, detail: 50 },
      },
    ],
    socialMetadata: {
      enabled: true,
      status: "ready",
      lastError: null,
      drafts: {
        telegram: { caption: "Doomsday pre-sales", hashtags: ["#Doomsday"] },
        instagram: { text: "Film update" },
        facebook: { text: "Marvel advance booking" },
      },
    },
  };
  let reelcastApproved = false;
  let aiRegenerated = false;

  const fetch = vi.fn(async (path: string, request?: RequestInit) => {
    if (path === "/api/session")
      return Response.json({ authenticated: true, csrf: "studio-fixture" });
    if (path.startsWith(base + "/studio/history?")) return Response.json(history);
    if (path.startsWith(base + "/articles?"))
      return Response.json({
        data: [
          {
            articleId,
            title,
            publisher: "Fixture news",
            articleUrl,
            imageUrl: "https://example.test/art.jpg",
          },
        ],
      });
    if (path === base + "/jobs/" + jobId + "?studio=1") return Response.json({ data: job });
    if (path === base + "/jobs/" + jobId + "/reelcast/preview/transcript")
      return Response.json({ data: "Hello world transcript." });
    if (path === base + "/studio/" + jobId + "/status")
      return Response.json({
        data: {
          id: jobId,
          active: false,
          status: "completed",
          stage: "validation",
          archiveStatus: "verified",
          attemptCount: 1,
          metadataStatus: "ready",
          siteStatus: reelcastApproved ? "queued" : null,
          deliveries: history.data[0].deliveries,
        },
      });
    if (path === base + "/jobs/" + jobId + "/social-metadata" && request?.method === "POST") {
      aiRegenerated = true;
      return Response.json({ data: { status: "queued" } }, { status: 202 });
    }
    if (path === base + "/jobs/" + jobId + "/reelcast/approve" && request?.method === "POST") {
      reelcastApproved = true;
      return Response.json(
        { data: { requestId: "req-1", status: "queued", lastError: null } },
        { status: 202 },
      );
    }
    throw new Error("Unexpected API path " + path);
  });
  vi.stubGlobal("fetch", fetch);

  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createAdminRouter(
    createMemoryHistory({ initialEntries: ["/v2/editorial/studio"] }),
  );
  render(
    <QueryClientProvider client={cache}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

  // 1. Verify Create form live search, recent video badge, and audio speed slider/presets
  fireEvent.change(await screen.findByRole("searchbox", { name: "Search articles" }), {
    target: { value: articleUrl },
  });
  fireEvent.click(screen.getByRole("button", { name: "Search articles" }));
  const articleBtn = await screen.findByRole("button", { name: /Fixture news/ });
  expect(within(articleBtn).getByText("1 recent video")).toBeVisible();
  fireEvent.click(articleBtn);
  expect(screen.getByRole("slider")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "1.20x" }));
  expect(screen.getByLabelText("Audio speed")).toHaveValue(1.2);

  // 2. Switch to Queue & History tab, verify 9-dot matrix, and open job in Workspace
  const historyTab = screen.getByRole("tab", { name: /Queue & History/ });
  fireEvent.mouseDown(historyTab, { button: 0 });
  fireEvent.click(historyTab);
  expect(await screen.findByLabelText("Platform delivery statuses")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Open Studio" }));

  // 3. Verify Workspace left column: Transcript & Captions tabs + Single Playback Gate
  const review = await screen.findByRole("region", { name: "Video review" });
  expect(await within(review).findByText("Hello world transcript.")).toBeVisible();
  const captionsTab = within(review).getByRole("tab", { name: "Captions (.vtt)" });
  fireEvent.mouseDown(captionsTab, { button: 0 });
  fireEvent.click(captionsTab);
  expect(await within(review).findByRole("link", { name: /Download captions\.vtt/ })).toBeVisible();

  // Play video once -> unlocks BOTH ReelCast site publishing and Social publishing
  fireEvent.playing(within(review).getByLabelText("Saved video preview"));
  expect(await within(review).findByText(/Watched & unlocked for publishing/)).toBeVisible();

  const reelcast = screen.getByRole("region", { name: "Publish on ReelCast" });
  const rcCheck = within(reelcast).getByRole("checkbox");
  expect(rcCheck).toBeEnabled();
  fireEvent.click(rcCheck);
  fireEvent.click(within(reelcast).getByRole("button", { name: /Approve & publish on ReelCast/ }));
  await waitFor(() => expect(reelcastApproved).toBe(true));

  // 4. Verify Unified Matrix: Logs popover, Quick-Select, Schedule Presets, AI Draft Ready & Regen
  const social = screen.getByRole("region", { name: "Social platform previews" });
  fireEvent.click(within(social).getByRole("button", { name: "View Logs (1)" }));
  expect(await screen.findByText("Stage & attempt logs")).toBeVisible();

  fireEvent.click(within(social).getByRole("button", { name: "Short-form" }));
  fireEvent.click(within(social).getByRole("button", { name: "Schedule" }));
  fireEvent.click(within(social).getByRole("button", { name: "+1 hr" }));

  const fbCard = within(social).getByRole("article", { name: "Facebook Reels preview" });
  fireEvent.click(within(fbCard).getByRole("button", { name: /Edit/ }));
  expect(within(fbCard).getByText("AI Draft Ready")).toBeVisible();
  expect(within(fbCard).getByLabelText("Facebook Reels length meter")).toBeVisible();
  fireEvent.click(within(fbCard).getByRole("button", { name: "Regenerate AI Copy" }));
  await waitFor(() => expect(aiRegenerated).toBe(true));
}, 15000);
