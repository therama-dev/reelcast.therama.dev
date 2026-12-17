import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createAdminRouter } from "../router";
import type { StudioConfig, StudioProject, StudioSettings } from "./studio-types";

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
