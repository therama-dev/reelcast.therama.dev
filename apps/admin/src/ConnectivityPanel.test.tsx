import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ConnectivityPanel } from "./ConnectivityPanel";

afterEach(() => vi.unstubAllGlobals());

it("isolates a failed link and allows inspecting and filtering the adjacent healthy link", async () => {
  const base = {
    group: "Article intake", kind: "Service check", checkedAt: "2026-12-10T09:00:00Z",
    lastSuccessAt: "2026-12-10T08:59:30Z", intervalSeconds: 30, latencyMs: 7,
  };
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
    updatedAt: base.checkedAt, refreshSeconds: 10, edges: [
      { ...base, id: "sender", from: "Huginn", to: "Private ingest gateway", status: "down", detail: "Check timed out" },
      { ...base, id: "gateway", from: "Private ingest gateway", to: "Ingest API", status: "healthy", detail: "Expected HTTP 401" },
    ],
  }))));
  const client = new QueryClient();
  render(<QueryClientProvider client={client}><ConnectivityPanel /></QueryClientProvider>);

  expect(await screen.findByText("Check timed out")).toBeVisible();
  expect(screen.getByText("Private ingest gateway → Ingest API is healthy")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Private ingest gateway to Ingest API, Healthy" }));
  expect(screen.getByText("Expected HTTP 401")).toBeVisible();

  fireEvent.change(screen.getByRole("combobox", { name: "Connection status" }), { target: { value: "issues" } });
  expect(screen.getByText("Check timed out")).toBeVisible();
  expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(2);

  fireEvent.change(screen.getByRole("searchbox", { name: "Search services" }), { target: { value: "Redis" } });
  expect(screen.getByText("No connections match these filters.")).toBeVisible();
});
