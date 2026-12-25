import assert from "node:assert/strict";
import test from "node:test";
import { planMove, reactionToHit, type CatchMove } from "./catchMoves.ts";

const bounds = { maxX: 300, maxY: 700, minX: 10, minY: 50 };
const moves: CatchMove[] = ["walk", "run", "jump", "zigzag", "spin"];

test("every tap gets its own reaction and the cycle repeats", () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(reactionToHit), ["run", "jump", "zigzag", "spin", "run"]);
});

test("the bug never leaves the screen, wherever it is and whatever it does", () => {
  for (const move of moves) {
    for (const x of [-90, 10, 155, 300, 500]) {
      for (const y of [0, 375, 900]) {
        for (const share of [0, 0.5, 1]) {
          for (const { durationMs, to } of planMove(move, { x, y }, bounds, 34, () => share)) {
            assert.ok(to.x >= bounds.minX && to.x <= bounds.maxX && to.y >= bounds.minY && to.y <= bounds.maxY, `${move} to ${to.x},${to.y}`);
            assert.ok(durationMs > 0);
          }
        }
      }
    }
  }
});

test("running and jumping bring it to the other side", () => {
  for (const move of ["run", "jump"] as const) {
    assert.ok(planMove(move, { x: 20, y: 100 }, bounds, 34, () => 0.5)[0].to.x > 155);
    assert.ok(planMove(move, { x: 290, y: 600 }, bounds, 34, () => 0.5)[0].to.x < 155 + 1);
  }
  assert.ok(planMove("jump", { x: 20, y: 100 }, bounds, 34, () => 0.5)[0].to.y > 375);
});

test("running is faster than walking", () => {
  const pace = (move: CatchMove) => {
    const [{ durationMs, to }] = planMove(move, { x: 20, y: 100 }, bounds, 34, () => 0.2);
    return Math.hypot(to.x - 20, to.y - 100) / durationMs;
  };
  assert.ok(pace("run") > pace("walk") * 5);
});
