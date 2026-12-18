import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createAdminRouter } from "../router";
import type {
  StudioConfig,
  StudioMedia,
  StudioProject,
  StudioRender,
  StudioSettings,
} from "./studio-types";

afterEach(() => vi.unstubAllGlobals());

function renderAdmin(path: string) {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const history = createMemoryHistory({ initialEntries: [path] });
  render(
    <QueryClientProvider client={cache}>
      <RouterProvider router={createAdminRouter(history)} />
    </QueryClientProvider>,
  );
  return history;
}

const session = { authenticated: true, csrf: "admin-csrf" };
const textStyle = {
  bg: "#FFAA43",
  fg: "#101010",
  accent: "#FFAA43",
  fontId: "montserrat-bold",
  sizePx: 40,
  align: "left",
} as const;
const settings: StudioSettings = {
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
const config: StudioConfig = {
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
const project: StudioProject = {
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
const base = "/api/v2/studio";

const noScript: StudioScript = {
  script: null,
  model: null,
  promptVersion: null,
  narration: null,
  revision: 1,
};

it("shows a Studio menu group with Projects and Defaults, next to the untouched Video Studio item", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string) => {
      if (path === "/api/session") return Response.json(session);
      if (path.startsWith(base + "/projects"))
        return Response.json({ data: [project], page: { nextBefore: null } });
      throw new Error("Unexpected API path " + path);
    }),
  );
  renderAdmin("/v2/studio");
  expect(await screen.findByRole("heading", { name: "Studio" })).toBeVisible();
  const nav = screen.getByRole("navigation", { name: "Admin navigation" });
  expect(within(nav).getByRole("link", { name: "Projects" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(within(nav).getByRole("link", { name: "Defaults" })).toBeVisible();
  expect(within(nav).getByRole("link", { name: "Saved videos" })).toHaveAttribute(
    "href",
    "/v2/studio/videos",
  );
  expect(within(nav).getByRole("link", { name: "Video Studio" })).toHaveAttribute(
    "href",
    "/v2/editorial/studio",
  );
  expect(await screen.findByText("Doomsday pre-sales")).toBeVisible();
});

it("creates a landscape project from typed text and opens its editor", async () => {
  let created: unknown;
  const fetch = vi.fn(async (path: string, request?: RequestInit) => {
    if (path === "/api/session") return Response.json(session);
    if (path === base + "/projects" && request?.method === "POST") {
      created = JSON.parse(String(request.body));
      return Response.json({ data: project }, { status: 201 });
    }
    if (path.startsWith(base + "/projects?") || path === base + "/projects")
      return Response.json({ data: [], page: { nextBefore: null } });
    if (path === `${base}/projects/${id}/media`) return Response.json({ data: [] });
    if (path === `${base}/projects/${id}/renders`) return Response.json({ data: [] });
    if (path === `${base}/projects/${id}/tags`) return Response.json({ data: [] });
    if (path === `${base}/projects/${id}/script`) return Response.json({ data: noScript });
    if (path === `${base}/projects/${id}`) return Response.json({ data: project });
    if (path === base + "/config") return Response.json({ data: config });
    if (path === base + "/defaults")
      return Response.json({ data: { settings, version: 0, updatedAt: null, updatedBy: null } });
    throw new Error("Unexpected API path " + path);
  });
  vi.stubGlobal("fetch", fetch);
  renderAdmin("/v2/studio");
  fireEvent.change(await screen.findByLabelText(/^Text or summary/), {
    target: { value: "Doomsday crosses Rs 190 crore." },
  });
  expect(screen.getByLabelText("Format")).toHaveValue("landscape");
  fireEvent.click(screen.getByRole("button", { name: "Create project" }));
  expect(await screen.findByRole("heading", { name: "Doomsday pre-sales" })).toBeVisible();
  expect(created).toMatchObject({
    orientation: "landscape",
    input: { kind: "text", text: "Doomsday crosses Rs 190 crore." },
  });
  expect((created as { requestId: string }).requestId).toMatch(/^[0-9a-f-]{36}$/);
  const post = fetch.mock.calls.find(
    ([path, r]) => path === base + "/projects" && r?.method === "POST",
  );
  expect(post?.[1]?.headers).toMatchObject({ "x-csrf-token": "admin-csrf" });
});

it("saves editor changes with the revision, and on a stale revision offers a reload instead of overwriting", async () => {
  let saved: Record<string, unknown> | undefined;
  let conflict = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string, request?: RequestInit) => {
      if (path === "/api/session") return Response.json(session);
      if (path === base + "/config") return Response.json({ data: config });
      if (path === base + "/defaults")
        return Response.json({ data: { settings, version: 0, updatedAt: null, updatedBy: null } });
      if (path === `${base}/projects/${id}` && request?.method === "PATCH") {
        saved = JSON.parse(String(request.body));
        if (conflict)
          return Response.json(
            {
              error: "Someone else changed this project. Reload it and apply your edit again.",
              revision: 2,
            },
            { status: 409 },
          );
        return Response.json({ data: { ...project, revision: 2, title: String(saved?.title) } });
      }
      if (path === `${base}/projects/${id}/media`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}/renders`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}/tags`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}/script`) return Response.json({ data: noScript });
      if (path === `${base}/projects/${id}`) return Response.json({ data: project });
      throw new Error("Unexpected API path " + path);
    }),
  );
  renderAdmin("/v2/studio/" + id);
  const title = await screen.findByLabelText("Title");
  fireEvent.change(title, { target: { value: "Doomsday weekend" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Saved."));
  expect(saved).toMatchObject({
    revision: 1,
    title: "Doomsday weekend",
    orientation: "landscape",
    voice: "am_michael",
  });

  conflict = true;
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Another edit" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Someone else changed this project");
  expect(saved).toMatchObject({ revision: 2 });
  expect(screen.getByRole("button", { name: "Reload the latest version" })).toBeVisible();
});

it("edits and saves the defaults with the version that was read", async () => {
  let body: Record<string, unknown> | undefined;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string, request?: RequestInit) => {
      if (path === "/api/session") return Response.json(session);
      if (path === base + "/config") return Response.json({ data: config });
      if (path === base + "/defaults" && request?.method === "PUT") {
        body = JSON.parse(String(request.body));
        return Response.json({
          data: {
            settings: body?.settings,
            version: 1,
            updatedAt: "2026-12-18T09:00:00Z",
            updatedBy: "admin",
          },
        });
      }
      if (path === base + "/defaults")
        return Response.json({ data: { settings, version: 0, updatedAt: null, updatedBy: null } });
      throw new Error("Unexpected API path " + path);
    }),
  );
  renderAdmin("/v2/studio/defaults");
  // selects fill their grid cell instead of spilling over the neighbouring field
  for (const position of await screen.findAllByLabelText("Position", { selector: "select" }))
    expect(position).toHaveClass("w-full");
  fireEvent.change(await screen.findByLabelText("Heading text"), {
    target: { value: "STUDIO TEST" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save defaults" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Saved as version 1.");
  expect(body).toMatchObject({ version: 0, settings: { heading: { text: "STUDIO TEST" } } });
});

it("shows the backend message while Studio is switched off", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string) => {
      if (path === "/api/session") return Response.json(session);
      return Response.json({ error: "Studio is disabled." }, { status: 503 });
    }),
  );
  renderAdmin("/v2/studio");
  expect(await screen.findByText("Studio is disabled.")).toBeVisible();
});

const media = (n: number, extra: Partial<StudioMedia> = {}): StudioMedia => ({
  id: `20000000-0000-4000-8000-00000000000${n}`,
  kind: "image",
  position: n,
  origin: "upload",
  sourceUrl: null,
  name: `picture-${n}.jpg`,
  attribution: null,
  licenceNote: null,
  bytes: 1048576,
  mime: "image/jpeg",
  width: 800,
  height: 600,
  durationMs: null,
  hasAudio: null,
  fit: "blur-pad",
  focus: null,
  timing: { mode: "fixed", seconds: 4 },
  clip: null,
  hasThumb: true,
  ...extra,
});

it("lists media in order with a total, uploads raw files with the CSRF token, and reorders", async () => {
  let items = [media(1), media(2)];
  let upload: { path: string; request: RequestInit } | undefined;
  let order: unknown;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string, request?: RequestInit) => {
      if (path === "/api/session") return Response.json(session);
      if (path === base + "/config") return Response.json({ data: config });
      if (path === base + "/defaults")
        return Response.json({ data: { settings, version: 0, updatedAt: null, updatedBy: null } });
      if (path.startsWith(`${base}/projects/${id}/media?`) && request?.method === "POST") {
        upload = { path, request };
        items = [...items, media(3, { name: "new.jpg" })];
        return Response.json({ data: items[2] }, { status: 201 });
      }
      if (path === `${base}/projects/${id}/media/order` && request?.method === "PUT") {
        order = JSON.parse(String(request.body));
        items = (order as { ids: string[] }).ids.map((i) => items.find((m) => m.id === i)!);
        return Response.json({ data: items });
      }
      if (path === `${base}/projects/${id}/media`) return Response.json({ data: items });
      if (path === `${base}/projects/${id}/renders`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}/tags`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}/script`) return Response.json({ data: noScript });
      if (path === `${base}/projects/${id}`) return Response.json({ data: project });
      throw new Error("Unexpected API path " + path);
    }),
  );
  renderAdmin("/v2/studio/" + id);
  expect(await screen.findByText("1. picture-1.jpg")).toBeVisible();
  expect(screen.getByText(/2 of 40 items · 8\.0 s of 180 s/)).toBeVisible();

  const file = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "new.jpg", {
    type: "image/jpeg",
  });
  fireEvent.change(screen.getByLabelText("Choose pictures"), { target: { files: [file] } });
  expect(await screen.findByText("3. new.jpg")).toBeVisible();
  expect(upload?.path).toBe(`${base}/projects/${id}/media?kind=image&name=new.jpg`);
  expect(upload?.request.headers).toMatchObject({
    "x-csrf-token": "admin-csrf",
    "content-type": "application/octet-stream",
  });
  expect(upload?.request.body).toBe(file);

  fireEvent.click(screen.getByRole("button", { name: "Move 2 up" }));
  await waitFor(() => expect(screen.getByText("1. picture-2.jpg")).toBeVisible());
  expect((order as { ids: string[] }).ids[0]).toBe(items[0].id);
});

it("says pictures are timed to the narration instead of showing a total of 0.0 s", async () => {
  const timed = { mode: "narration", segmentIds: [0] } as const;
  const items = [media(1, { timing: timed }), media(2, { timing: timed })];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string) => {
      if (path === "/api/session") return Response.json(session);
      if (path === base + "/config") return Response.json({ data: config });
      if (path === base + "/defaults")
        return Response.json({ data: { settings, version: 0, updatedAt: null, updatedBy: null } });
      if (path === `${base}/projects/${id}/media`) return Response.json({ data: items });
      if (path === `${base}/projects/${id}/renders`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}/tags`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}/script`) return Response.json({ data: noScript });
      if (path === `${base}/projects/${id}`) return Response.json({ data: project });
      throw new Error("Unexpected API path " + path);
    }),
  );
  renderAdmin("/v2/studio/" + id);
  expect(await screen.findByText(/2 of 40 items · timed to the narration/)).toBeVisible();
  expect(screen.queryByText(/arrive in the next Studio phases/)).toBeNull();
  expect(screen.getByRole("main")).toHaveClass("px-4"); // same page padding as every other admin page
  expect(screen.queryByText(/0\.0 s/)).toBeNull();
  expect(screen.getAllByText("Timed to the narration")).toHaveLength(2);
});

it("refuses an oversize clip before sending it and shows the plain reason from the server", async () => {
  const send = vi.fn();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string, request?: RequestInit) => {
      if (path === "/api/session") return Response.json(session);
      if (path === base + "/config") return Response.json({ data: config });
      if (path === base + "/defaults")
        return Response.json({ data: { settings, version: 0, updatedAt: null, updatedBy: null } });
      if (request?.method === "POST") {
        send(path);
        return Response.json(
          { error: "That clip is 130 seconds. The limit is 120." },
          { status: 400 },
        );
      }
      if (path === `${base}/projects/${id}/media`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}/renders`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}/tags`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}/script`) return Response.json({ data: noScript });
      if (path === `${base}/projects/${id}`) return Response.json({ data: project });
      throw new Error("Unexpected API path " + path);
    }),
  );
  renderAdmin("/v2/studio/" + id);
  await screen.findByText("No pictures or clips yet.");
  const big = new File([new Uint8Array(4)], "big.mp4", { type: "video/mp4" });
  Object.defineProperty(big, "size", { value: 200 * 1024 * 1024 });
  fireEvent.change(screen.getByLabelText("Choose clips"), { target: { files: [big] } });
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "big.mp4 is 200.0 MB. The limit is 150.0 MB.",
  );
  expect(send).not.toHaveBeenCalled();

  const long = new File([new Uint8Array(4)], "long.mp4", { type: "video/mp4" });
  fireEvent.change(screen.getByLabelText("Choose clips"), { target: { files: [long] } });
  expect(await screen.findByText("That clip is 130 seconds. The limit is 120.")).toBeVisible();
});

it("labels the voice as audio only instead of a 0×0 video", async () => {
  const voice: StudioRender = {
    id: "30000000-0000-4000-8000-000000000001",
    projectId: id,
    kind: "narration",
    preset: null,
    status: "completed",
    stage: "archive",
    lastError: null,
    artifact: { width: 0, height: 0, duration: 12.2, bytes: 600000 } as StudioRender["artifact"],
    timings: null,
    archiveStatus: "pending",
    videoId: null,
    videoPath: null,
    createdBy: "admin",
    createdAt: "2026-12-18T09:00:00Z",
    finishedAt: "2026-12-18T09:00:10Z",
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string) => {
      if (path === "/api/session") return Response.json(session);
      if (path === base + "/config") return Response.json({ data: config });
      if (path === base + "/defaults")
        return Response.json({ data: { settings, version: 0, updatedAt: null, updatedBy: null } });
      if (path === `${base}/projects/${id}/renders`) return Response.json({ data: [voice] });
      if (path === `${base}/projects/${id}/media`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}/tags`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}/script`) return Response.json({ data: noScript });
      if (path === `${base}/projects/${id}`) return Response.json({ data: project });
      throw new Error("Unexpected API path " + path);
    }),
  );
  renderAdmin("/v2/studio/" + id);
  expect(await screen.findByText("Voice · 12.2 s · audio only")).toBeVisible();
  expect(screen.queryByText(/0×0/)).toBeNull();
});

it("starts a master render, shows its progress, then plays the verified video", async () => {
  let renders: StudioRender[] = [];
  let started: Record<string, unknown> | undefined;
  const render = (extra: Partial<StudioRender>): StudioRender => ({
    id: String((started as { requestId?: string })?.requestId ?? "x"),
    projectId: id,
    kind: "master",
    preset: null,
    status: "queued",
    stage: "compose",
    lastError: null,
    artifact: null,
    timings: null,
    archiveStatus: "pending",
    videoId: null,
    videoPath: null,
    createdBy: "admin",
    createdAt: "2026-12-18T09:00:00Z",
    finishedAt: null,
    ...extra,
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string, request?: RequestInit) => {
      if (path === "/api/session") return Response.json(session);
      if (path === base + "/config") return Response.json({ data: config });
      if (path === base + "/defaults")
        return Response.json({ data: { settings, version: 0, updatedAt: null, updatedBy: null } });
      if (path === `${base}/projects/${id}/renders` && request?.method === "POST") {
        started = JSON.parse(String(request.body));
        renders = [render({})];
        return Response.json({ data: renders[0] }, { status: 202 });
      }
      if (path === `${base}/projects/${id}/renders`) return Response.json({ data: renders });
      if (path === `${base}/projects/${id}/tags`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}/script`) return Response.json({ data: noScript });
      if (path === `${base}/projects/${id}/media`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}`) return Response.json({ data: project });
      throw new Error("Unexpected API path " + path);
    }),
  );
  renderAdmin("/v2/studio/" + id);
  expect(await screen.findByText("No videos yet.")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /Render the 1920×1080 master/ }));
  expect(await screen.findByText(/Waiting for the renderer/)).toBeVisible();
  expect(started).toMatchObject({ kind: "master" });
  expect(screen.getByRole("button", { name: /Render the 1920×1080 master/ })).toBeDisabled();

  renders = [
    render({
      status: "completed",
      stage: "archive",
      archiveStatus: "verified",
      videoPath: "ReelCast/Studio/Videos/p/r/video.mp4",
      artifact: {
        duration: 17,
        width: 1920,
        height: 1080,
        bytes: 4_900_000,
        sha256: "a".repeat(64),
      },
    }),
  ];
  await waitFor(() => expect(screen.getByRole("button", { name: "Play" })).toBeVisible(), {
    timeout: 4000,
  });
  expect(screen.getByText(/1920×1080 · 17\.0 s · 4\.7 MB/)).toBeVisible();
  expect(
    screen.getByText(/Saved in Nextcloud: ReelCast\/Studio\/Videos\/p\/r\/video\.mp4/),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Play" }));
  expect(document.querySelector("video")?.getAttribute("src")).toBe(
    `/api/v2/studio/projects/${id}/renders/${renders[0].id}/video`,
  );
});

it("shows why a render failed in plain words and lets the admin start again", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string) => {
      if (path === "/api/session") return Response.json(session);
      if (path === base + "/config") return Response.json({ data: config });
      if (path === base + "/defaults")
        return Response.json({ data: { settings, version: 0, updatedAt: null, updatedBy: null } });
      if (path === `${base}/projects/${id}/tags`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}/script`) return Response.json({ data: noScript });
      if (path === `${base}/projects/${id}/renders`)
        return Response.json({
          data: [
            {
              id: "30000000-0000-4000-8000-000000000001",
              projectId: id,
              kind: "master",
              preset: null,
              status: "failed",
              stage: "validation",
              lastError: "The finished video did not pass validation, so it was not saved.",
              artifact: null,
              timings: null,
              archiveStatus: "failed",
              videoId: null,
              videoPath: null,
              createdBy: "admin",
              createdAt: "2026-12-18T09:00:00Z",
              finishedAt: "2026-12-18T09:01:00Z",
            },
          ],
        });
      if (path === `${base}/projects/${id}/media`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}`) return Response.json({ data: project });
      throw new Error("Unexpected API path " + path);
    }),
  );
  renderAdmin("/v2/studio/" + id);
  expect(await screen.findByText(/did not pass validation, so it was not saved/)).toBeVisible();
  expect(screen.getByRole("button", { name: /Render the 1920×1080 master/ })).toBeEnabled();
});

it("drafts a script, lets the admin edit it, and makes the voice once it is saved", async () => {
  let script: StudioScript = { ...noScript };
  const calls: string[] = [];
  const drafted = {
    source: "claude" as const,
    segments: [
      {
        text: "First part of the story.",
        pause_after: "short" as const,
        pace: "normal" as const,
        emphasis: [],
      },
      {
        text: "Second part follows.",
        pause_after: "none" as const,
        pace: "normal" as const,
        emphasis: [],
      },
    ],
    wordCount: 7,
    estimatedSeconds: 3,
    tooLong: false,
    styleWarnings: ["Avoid the word masterpiece."],
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string, request?: RequestInit) => {
      if (path === "/api/session") return Response.json(session);
      if (path === base + "/config") return Response.json({ data: config });
      if (path === base + "/defaults")
        return Response.json({ data: { settings, version: 0, updatedAt: null, updatedBy: null } });
      if (path === `${base}/projects/${id}/script/draft`) {
        calls.push("draft");
        script = { ...script, script: drafted, model: "claude-test", revision: 2 };
        return Response.json({ data: script });
      }
      if (path === `${base}/projects/${id}/script` && request?.method === "PUT") {
        calls.push("save:" + (JSON.parse(String(request.body)).segments[0].text as string));
        script = {
          ...script,
          script: {
            ...drafted,
            source: "admin",
            segments: JSON.parse(String(request.body)).segments,
          },
          revision: 3,
        };
        return Response.json({ data: script });
      }
      if (path === `${base}/projects/${id}/narration`) {
        calls.push("narrate");
        script = { ...script, narration: { hash: "h", ready: false, state: "queued" } };
        return Response.json({ data: { cached: false } }, { status: 202 });
      }
      if (path === `${base}/projects/${id}/tags`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}/script`) return Response.json({ data: script });
      if (path === `${base}/projects/${id}/renders`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}/media`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}`) return Response.json({ data: project });
      throw new Error("Unexpected API path " + path);
    }),
  );
  renderAdmin("/v2/studio/" + id);
  fireEvent.click(await screen.findByRole("button", { name: "Draft with Claude" }));
  expect(await screen.findByDisplayValue("First part of the story.")).toBeVisible();
  expect(screen.getByText(/House style notes/)).toBeVisible();
  expect(screen.getByText(/drafted by claude-test/)).toBeVisible();
  expect(screen.getByRole("button", { name: "Draft again with Claude" })).toBeEnabled();

  const first = screen.getByDisplayValue("First part of the story.");
  fireEvent.change(first, { target: { value: "My own first part." } });
  expect(screen.getByRole("button", { name: "Draft again with Claude" })).toBeDisabled();
  expect(screen.queryByRole("button", { name: "Make the voice" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Save script" }));
  await waitFor(() => expect(calls).toContain("save:My own first part."));
  fireEvent.click(await screen.findByRole("button", { name: "Make the voice" }));
  await waitFor(() => expect(calls).toContain("narrate"));
  expect(await screen.findByText("Making the voice…")).toBeVisible();
});

it("explains why drafting failed and keeps the admin's words", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string, request?: RequestInit) => {
      if (path === "/api/session") return Response.json(session);
      if (path === base + "/config") return Response.json({ data: config });
      if (path === base + "/defaults")
        return Response.json({ data: { settings, version: 0, updatedAt: null, updatedBy: null } });
      if (path === `${base}/projects/${id}/script/draft`)
        return Response.json(
          { error: "The Claude allowance for video scripts is used up. Retry after midnight UTC." },
          { status: 409 },
        );
      if (path === `${base}/projects/${id}/tags`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}/script`) return Response.json({ data: noScript });
      if (path === `${base}/projects/${id}/renders`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}/media`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}`) return Response.json({ data: project });
      throw new Error("Unexpected API path " + path + (request?.method ?? ""));
    }),
  );
  renderAdmin("/v2/studio/" + id);
  fireEvent.click(await screen.findByRole("button", { name: "Draft with Claude" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    /allowance for video scripts is used up/,
  );
});

it("offers other formats on a verified master and asks for the chosen one", async () => {
  let asked: Record<string, unknown> | undefined;
  const master = {
    id: "30000000-0000-4000-8000-0000000000aa",
    projectId: id,
    kind: "master",
    preset: null,
    status: "completed",
    stage: "archive",
    lastError: null,
    artifact: { duration: 17, width: 1920, height: 1080, bytes: 4_000_000, sha256: "a".repeat(64) },
    timings: null,
    archiveStatus: "verified",
    videoId: "v",
    videoPath: "p/video.mp4",
    createdBy: "admin",
    createdAt: "2026-12-18T09:00:00Z",
    finishedAt: "2026-12-18T09:01:00Z",
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string, request?: RequestInit) => {
      if (path === "/api/session") return Response.json(session);
      if (path === base + "/config")
        return Response.json({
          data: {
            ...config,
            presets: [
              { key: "youtube-shorts", label: "YouTube Shorts", width: 1080, height: 1920 },
            ],
          },
        });
      if (path === base + "/defaults")
        return Response.json({ data: { settings, version: 0, updatedAt: null, updatedBy: null } });
      if (path === `${base}/projects/${id}/renders/${master.id}/derivatives`) {
        asked = JSON.parse(String(request?.body));
        return Response.json({ data: { id: "x" } }, { status: 202 });
      }
      if (path === `${base}/projects/${id}/renders`)
        return Response.json({
          data: [
            {
              ...master,
              id: "30000000-0000-4000-8000-0000000000ab",
              kind: "derivative",
              preset: "youtube-shorts",
              artifact: { ...master.artifact, width: 1080, height: 1920 },
            },
            master,
          ],
        });
      if (path === `${base}/projects/${id}/tags`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}/script`) return Response.json({ data: noScript });
      if (path === `${base}/projects/${id}/media`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}`) return Response.json({ data: project });
      throw new Error("Unexpected API path " + path);
    }),
  );
  renderAdmin("/v2/studio/" + id);
  expect(await screen.findByText(/YouTube Shorts · 1080×1920/)).toBeVisible();
  fireEvent.click(await screen.findByRole("button", { name: "YouTube Shorts" }));
  await waitFor(() => expect(asked).toMatchObject({ preset: "youtube-shorts" }));
});

it("searches TMDB for names only and adds the confirmed match as a tag", async () => {
  let added: Record<string, unknown> | undefined;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string, request?: RequestInit) => {
      if (path === "/api/session") return Response.json(session);
      if (path === base + "/config") return Response.json({ data: config });
      if (path === base + "/defaults")
        return Response.json({ data: { settings, version: 0, updatedAt: null, updatedBy: null } });
      if (path.startsWith(base + "/tmdb/search"))
        return Response.json({
          data: [{ kind: "movie", tmdbId: 7, label: "Doomsday", year: "2026", note: "hi" }],
        });
      if (path === `${base}/projects/${id}/tags` && request?.method === "POST") {
        added = JSON.parse(String(request.body));
        return Response.json({
          data: [{ kind: "movie", label: "Doomsday", tmdbId: 7, source: "tmdb" }],
        });
      }
      if (path === `${base}/projects/${id}/tags`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}/script`) return Response.json({ data: noScript });
      if (path === `${base}/projects/${id}/renders`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}/media`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}`) return Response.json({ data: project });
      throw new Error("Unexpected API path " + path);
    }),
  );
  renderAdmin("/v2/studio/" + id);
  fireEvent.change(await screen.findByPlaceholderText(/Search TMDB/), {
    target: { value: "Doomsday" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  fireEvent.click(await screen.findByRole("button", { name: "Add tag" }));
  await waitFor(() => expect(added).toEqual({ kind: "movie", label: "Doomsday", tmdbId: 7 }));
  expect(await screen.findByLabelText("Remove tag Doomsday")).toBeVisible();
});

it("adds a typed tag when the admin presses Enter", async () => {
  let added: Record<string, unknown> | undefined;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string, request?: RequestInit) => {
      if (path === "/api/session") return Response.json(session);
      if (path === base + "/config") return Response.json({ data: config });
      if (path === base + "/defaults")
        return Response.json({ data: { settings, version: 0, updatedAt: null, updatedBy: null } });
      if (path === `${base}/projects/${id}/tags` && request?.method === "POST") {
        added = JSON.parse(String(request.body));
        return Response.json({ data: [{ kind: "keyword", label: "Doomsday", source: "admin" }] });
      }
      if (path === `${base}/projects/${id}/tags`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}/script`) return Response.json({ data: noScript });
      if (path === `${base}/projects/${id}/renders`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}/media`) return Response.json({ data: [] });
      if (path === `${base}/projects/${id}`) return Response.json({ data: project });
      throw new Error("Unexpected API path " + path);
    }),
  );
  renderAdmin("/v2/studio/" + id);
  const box = await screen.findByLabelText("Your own tag");
  fireEvent.change(box, { target: { value: "Doomsday" } });
  fireEvent.submit(box.closest("form")!);
  await waitFor(() => expect(added).toEqual({ kind: "keyword", label: "Doomsday" }));
  expect((box as HTMLInputElement).value).toBe("");
});

it("lists the saved videos with their platform, size and link to the project", async () => {
  const video = {
    id: "40000000-0000-4000-8000-000000000001",
    renderId: "30000000-0000-4000-8000-0000000000aa",
    projectId: id,
    title: "Doomsday pre-sales",
    role: "derivative",
    preset: "youtube-shorts",
    orientation: "vertical",
    width: 1080,
    height: 1920,
    durationMs: 15200,
    bytes: 3_145_728,
    path: "ReelCast/Studio/Videos/p/r/variants/youtube-shorts-abcd1234/video.mp4",
    verifiedAt: "2026-12-18T09:00:00Z",
    articles: [{ articleId: "50000000-0000-4000-8000-000000000001", source: "admin" }],
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string) => {
      if (path === "/api/session") return Response.json(session);
      if (path === base + "/config")
        return Response.json({
          data: {
            ...config,
            presets: [
              { key: "youtube-shorts", label: "YouTube Shorts", width: 1080, height: 1920 },
            ],
          },
        });
      if (path === base + "/videos") return Response.json({ data: [video] });
      throw new Error("Unexpected API path " + path);
    }),
  );
  renderAdmin("/v2/studio/videos");
  expect(await screen.findByRole("heading", { name: "Studio videos" })).toBeVisible();
  expect(await screen.findByText("Doomsday pre-sales")).toBeVisible();
  expect(screen.getByText(/YouTube Shorts · 1080×1920 · 15\.2 s · 3\.0 MB/)).toBeVisible();
  expect(screen.getByText(/linked to 1 article$/)).toBeVisible();
  expect(screen.getByRole("link", { name: "Open video" })).toHaveAttribute(
    "href",
    `/api/v2/studio/projects/${id}/renders/${video.renderId}/video`,
  );
  expect(screen.getByRole("button", { name: "Open project" })).toBeVisible();
});

it("explains the empty list of saved videos", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string) => {
      if (path === "/api/session") return Response.json(session);
      if (path === base + "/config") return Response.json({ data: config });
      if (path === base + "/videos") return Response.json({ data: [] });
      throw new Error("Unexpected API path " + path);
    }),
  );
  renderAdmin("/v2/studio/videos");
  expect(await screen.findByText(/No saved videos yet/)).toBeVisible();
});
