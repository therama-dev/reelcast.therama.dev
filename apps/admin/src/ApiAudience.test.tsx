import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeAll, expect, it, vi } from "vitest";
import {
  AudienceTrend,
  PeopleVsApi,
  type AudienceLegendItem,
  type TrafficDay,
} from "./ApiAudience";

beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

const legend: AudienceLegendItem[] = [
  {
    key: "people",
    label: "People → API",
    description: "Calls made while a real person uses the site.",
  },
  { key: "admin", label: "Admin → API", description: "Calls from the admin app." },
  {
    key: "health",
    label: "Health checks",
    description: "Docker and our monitor checking the backend is alive.",
  },
];

const day = (d: string, people: number, apiCalls: number, peopleCalls: number): TrafficDay => ({
  day: d,
  apiCalls,
  people,
  heavyVisitors: 1,
  pageViews: people * 3,
  audience: { people: peopleCalls, admin: 50, health: 100 },
  callsPerPerson: people ? Math.round((peopleCalls / people) * 10) / 10 : null,
  crawlerShare: 80,
  peopleAndAdminShare: 5,
});

it("shows the last full day's people and API numbers with the change from the day before", () => {
  render(
    <PeopleVsApi
      trend={[
        day("2026-12-15", 100, 10000, 400),
        day("2026-12-16", 200, 20000, 900),
        day("2026-12-17", 5, 300, 20),
      ]}
    />,
  );
  expect(screen.getByText(/Figures for 2026-12-16/)).toBeVisible();
  const tile = screen.getByText("Unique people", { selector: "p" }).parentElement!;
  expect(within(tile).getByText("200")).toBeVisible();
  expect(within(tile).getByText("+100% vs day before")).toBeVisible();
  expect(screen.getByText("4.5")).toBeVisible();
  expect(screen.getByText("80%")).toBeVisible();
});

it("explains every legend item and totals each one for the window", () => {
  render(
    <AudienceTrend
      days={[{ day: "2026-12-16", audience: { people: 900, admin: 50, health: 100 } }]}
      legend={legend}
      breakdown={[
        { key: "people", label: "People → API", requests: 900, errors: 0, routes: 9 },
        { key: "admin", label: "Admin → API", requests: 50, errors: 0, routes: 3 },
        { key: "health", label: "Health checks", requests: 50, errors: 0, routes: 1 },
      ]}
    />,
  );
  const rows = within(screen.getByRole("table")).getAllByRole("row");
  expect(rows).toHaveLength(4);
  expect(within(rows[1]!).getByText("90%")).toBeVisible();
  expect(screen.getByText("Docker and our monitor checking the backend is alive.")).toBeVisible();
  const everything = screen.getByRole("button", { name: "Everything" });
  fireEvent.click(everything);
  expect(everything).toHaveAttribute("aria-pressed", "true");
});
