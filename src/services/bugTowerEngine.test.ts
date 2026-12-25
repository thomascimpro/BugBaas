import assert from "node:assert/strict";
import test from "node:test";
import { createTowerGame, movingPlatformChance, platformWidthForFloor, pressTower, releaseTower, stepTower, towerDurationMs, towerPlayerHalfHeight, towerStepMs, type TowerGame } from "./bugTowerEngine.ts";

function run(game: TowerGame, steps: number): void {
  for (let step = 0; step < steps; step += 1) stepTower(game);
}

function runAndJump(game: TowerGame, steps = 40): void {
  pressTower(game, 1);
  run(game, steps);
  releaseTower(game);
}

test("standing still keeps the player on the ground floor", () => {
  const game = createTowerGame("rust");
  run(game, 100);
  const ground = game.platforms.find((platform) => platform.floor === 0)!;
  assert.ok(game.player.grounded);
  assert.ok(Math.abs(game.player.y + towerPlayerHalfHeight - ground.y) < 0.01);
});

test("a full run ends in a spinning jump and the extra flip works after landing", () => {
  const game = createTowerGame("salto");
  runAndJump(game);
  assert.ok(game.player.spinning);
  let guard = 0;
  do stepTower(game); while (!game.player.grounded && (guard += 1) < 400);
  assert.ok(game.player.grounded, "lands again");
  run(game, 5);
  assert.ok(game.chainUntil > game.time, "the window stays open for a moment");
  pressTower(game, 1);
  assert.ok(game.player.vy < -2 && game.player.spinning);
  assert.ok(game.events.includes("chain"));
});

test("letting go just before landing still jumps", () => {
  const game = createTowerGame("buffer");
  pressTower(game, 1);
  run(game, 12);
  releaseTower(game);
  let guard = 0;
  while (game.player.vy < 0 && (guard += 1) < 200) stepTower(game);
  pressTower(game, -1);
  const jumps = () => game.events.filter((event) => event === "jump").length;
  const before = jumps();
  while ((guard += 1) < 400) {
    const feet = game.player.y + towerPlayerHalfHeight;
    if (game.platforms.some((platform) => platform.y > feet && platform.y - feet < game.player.vy * 4 && game.player.x > platform.x + 6 && game.player.x < platform.x + platform.width - 6)) break;
    stepTower(game);
  }
  releaseTower(game);
  run(game, 12);
  assert.ok(jumps() > before);
});

test("the world moves with the camera and always has steps above", () => {
  const game = createTowerGame("camera");
  for (let round = 0; round < 30 && !game.over; round += 1) {
    pressTower(game, round % 2 ? 1 : -1);
    run(game, 45);
    releaseTower(game);
    run(game, 25);
    assert.ok(game.player.y >= 36 - 0.01);
    assert.ok(game.over || Math.min(...game.platforms.map((platform) => platform.y)) <= -12);
  }
});

test("a run never lasts longer than two minutes", () => {
  const game = createTowerGame("tijd");
  run(game, towerDurationMs / towerStepMs + 5);
  assert.ok(game.over);
});

test("steps get smaller and move more often higher up", () => {
  assert.ok(platformWidthForFloor(10) > platformWidthForFloor(60));
  assert.ok(movingPlatformChance(200) > movingPlatformChance(20));
});
