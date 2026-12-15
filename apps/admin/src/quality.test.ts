import { expect, test } from "vitest";
import { coverage, percent, summary } from "./quality";

test("coverage weights source counts and treats missing metrics as unknown", () => {
  const files = [
    { file: "a", lines: [2, 2], functions: [0, 0], branches: [0, 0] },
    { file: "b", lines: [3, 8], functions: [0, 0], branches: [0, 0] },
  ];
  expect(coverage(files, "lines")).toBe("50.0%");
  expect(coverage(files, "branches")).toBe("—");
  expect(percent(0, 1)).toBe("0.0%");
});
test("success rates separate reruns and weight by daily run volume", () => {
  const base = { day: "2026-12-01", duration: 20, p95: 50 };
  expect(
    summary([
      { ...base, total: 3, passed: 2, first: 2, first_pass: 1 },
      { ...base, day: "2026-12-02", total: 1, passed: 1, first: 1, first_pass: 1 },
    ]),
  ).toEqual({ success: "75.0%", first: "66.7%" });
  expect(summary([]).success).toBe("—");
});
