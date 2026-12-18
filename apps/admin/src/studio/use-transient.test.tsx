import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useTransient } from "./use-transient";

afterEach(() => vi.useRealTimers());

it("clears a message after the delay so old errors do not linger", () => {
  vi.useFakeTimers();
  const { result } = renderHook(() => useTransient(5000));
  act(() => result.current[1]("That did not work."));
  expect(result.current[0]).toBe("That did not work.");
  act(() => void vi.advanceTimersByTime(4999));
  expect(result.current[0]).toBe("That did not work.");
  act(() => void vi.advanceTimersByTime(2));
  expect(result.current[0]).toBeUndefined();
});
