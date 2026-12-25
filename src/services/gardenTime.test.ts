import assert from "node:assert/strict";
import test from "node:test";
import { dayPartFor, seasonFor } from "./gardenTime.ts";

test("every month belongs to its season", () => {
  const seasons = Array.from({ length: 12 }, (_, month) => seasonFor(new Date(2026, month, 15)));
  assert.deepEqual(seasons, ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "autumn", "autumn", "autumn", "winter"]);
});

test("day parts change on the hour and night wraps around midnight", () => {
  const part = (hour: number) => dayPartFor(new Date(2026, 5, 1, hour));
  assert.deepEqual([5, 6, 10, 18, 22, 0].map(part), ["night", "morning", "day", "evening", "night", "night"]);
});
