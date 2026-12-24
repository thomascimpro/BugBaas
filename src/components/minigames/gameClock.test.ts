import assert from "node:assert/strict";
import test from "node:test";
import { GameClock } from "./gameClock.ts";

test("game time stands still while the app is in the background", (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const clock = new GameClock();
  const startAt = clock.restart();
  for (let tick = 0; tick < 10; tick += 1) {
    context.mock.timers.setTime(Date.now() + 50);
    clock.tick(50);
  }
  assert.equal(clock.now() - startAt, 500);

  context.mock.timers.setTime(Date.now() + 60_000);
  assert.equal(clock.tick(50) - startAt, 550);

  context.mock.timers.setTime(Date.now() + 200);
  assert.equal(clock.tick(50) - startAt, 750);
  assert.equal(clock.restart(), Date.now());
  assert.equal(clock.now(), Date.now());
});
