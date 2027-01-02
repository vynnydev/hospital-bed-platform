import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { keepLast, READ_AGAIN_MS, useMap, useReadAgain } from "./use-map";

const read = { floor: null, tasks: [], readAt: new Date("2027-01-02T12:00:00Z") };

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("the first failure is a failure, and the next ones keep what was read", async () => {
  const source = vi.fn<() => Promise<typeof read>>();
  const ask = keepLast(source);

  source.mockRejectedValueOnce(new Error("down"));
  await expect(ask()).rejects.toThrow("down");
  source.mockResolvedValueOnce(read);
  expect(await ask()).toEqual({ ...read, isOld: false });
  source.mockRejectedValueOnce(new Error("down"));
  expect(await ask()).toEqual({ ...read, isOld: true });
});

test("the map is shown even when the cleanings cannot be read", async () => {
  const floor = { id: "f1", name: "1º andar", departments: [] };
  const findFloor = () => Promise.resolve(floor);
  const listTasks = () => Promise.reject(new Error("down"));
  const { result } = renderHook(() => useMap({ findFloor, listTasks }, "h1", "f1"));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });

  expect(result.current).toMatchObject({ status: "ready", data: { floor, tasks: null, isOld: false } });
});

test("it reads every 30 seconds, only when visible and not paused", () => {
  const onRead = vi.fn();
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  const { rerender, unmount } = renderHook(({ isPaused }) => useReadAgain(onRead, isPaused), {
    initialProps: { isPaused: false },
  });

  vi.advanceTimersByTime(READ_AGAIN_MS);
  expect(onRead).toHaveBeenCalledTimes(1);

  visibility.mockReturnValue("hidden");
  vi.advanceTimersByTime(READ_AGAIN_MS);
  expect(onRead).toHaveBeenCalledTimes(1);

  visibility.mockReturnValue("visible");
  document.dispatchEvent(new Event("visibilitychange"));
  expect(onRead).toHaveBeenCalledTimes(2);

  rerender({ isPaused: true });
  vi.advanceTimersByTime(READ_AGAIN_MS * 2);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(onRead).toHaveBeenCalledTimes(2);

  rerender({ isPaused: false });
  unmount();
  vi.advanceTimersByTime(READ_AGAIN_MS);
  expect(onRead).toHaveBeenCalledTimes(2);
});
