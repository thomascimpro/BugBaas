import { towerJumpVelocity, towerPlatformGap, towerPlatformX, towerScrollSpeed } from "./bugTowerBalance.ts";
import { seededNumber } from "./seededNumber.ts";

// All rules of Bug Tower, without anything on screen. One step is always 20 ms of game time,
// so the climb is equally fast on every phone and stands still while the app is in the background.
export const towerStepMs = 20;
export const towerDurationMs = 120000;
export const towerPlayerHalfHeight = 5.2;
export const towerPlayerHalfWidth = 6.5;

const gravity = 0.13;
const horizontalAcceleration = 0.075;
const maxHorizontalSpeed = 0.92;
const landingChainWindowMs = 360;
const coyoteMs = 140;
const jumpBufferMs = 160;
const rocketDurationMs = 3000;
const rocketCooldownMs = 9000;
const rocketClimbSpeed = -0.76;
const fullRunDistance = 32;
const cameraLine = 36;

export type TowerDirection = -1 | 0 | 1;
export type TowerPlatform = { drift: number; floor: number; id: string; width: number; x: number; y: number };
export type TowerPickup = { id: string; kind: "coin" | "rocket" | "spring"; x: number; y: number };
export type TowerPlayer = { grounded: boolean; highJump: boolean; lastGroundAt: number; spinAngle: number; spinning: boolean; vx: number; vy: number; x: number; y: number };
export type TowerEvent = "chain" | "coin" | "jump" | "land" | "newFloor" | "over" | "rocket" | "skip" | "spring";
export type TowerGame = {
  /** How far the world has moved down, in percent of the field height. */
  camera: number;
  chainUntil: number;
  coins: number;
  combo: number;
  events: TowerEvent[];
  floor: number;
  input: TowerDirection;
  jumpQueuedAt: number;
  maxCombo: number;
  nextFloor: number;
  over: boolean;
  pickups: TowerPickup[];
  platforms: TowerPlatform[];
  player: TowerPlayer;
  rocketReadyAt: number;
  rocketUntil: number;
  runDistance: number;
  score: number;
  seed: string;
  springReady: boolean;
  time: number;
};

export function createTowerGame(seed: string): TowerGame {
  const platforms: TowerPlatform[] = [{ drift: 0, floor: 0, id: "floor-0", width: 76, x: 12, y: 88 }];
  for (let floor = 1; floor < 11; floor += 1) platforms.push(createPlatform(platforms[platforms.length - 1], floor, seed));
  return {
    camera: 0, chainUntil: 0, coins: 0, combo: 0, events: [], floor: 0, input: 0, jumpQueuedAt: -1, maxCombo: 0, nextFloor: platforms.length, over: false,
    pickups: platforms.map((platform) => createPickup(platform, seed)).filter((pickup): pickup is TowerPickup => Boolean(pickup)),
    platforms,
    player: { grounded: true, highJump: false, lastGroundAt: 0, spinAngle: 0, spinning: false, vx: 0, vy: 0, x: 50, y: 88 - towerPlayerHalfHeight },
    rocketReadyAt: 0, rocketUntil: 0, runDistance: 0, score: 0, seed, springReady: false, time: 0
  };
}

/** Finger down: run that way. Right after a spinning landing it gives an extra flip first. */
export function pressTower(game: TowerGame, direction: -1 | 1): void {
  if (game.over || game.input === direction) return;
  if (game.input === 0 && game.time < game.chainUntil) {
    game.player = { ...game.player, grounded: false, highJump: true, spinAngle: 0, spinning: true, vy: -2.35 };
    game.chainUntil = 0;
    game.events.push("chain");
  }
  game.runDistance = 0;
  game.input = direction;
}

/** Finger up: jump. Letting go just before landing still counts. */
export function releaseTower(game: TowerGame): void {
  if (game.over || game.input === 0) return;
  game.input = 0;
  if (game.player.grounded || (game.player.vy >= 0 && game.time - game.player.lastGroundAt <= coyoteMs)) jump(game);
  else game.jumpQueuedAt = game.time;
}

function jump(game: TowerGame): void {
  const speed = clamp(Math.abs(game.player.vx) / maxHorizontalSpeed, 0, 1);
  const charge = clamp(game.runDistance / fullRunDistance, 0, 1);
  const velocity = towerJumpVelocity(speed, charge, game.springReady);
  const spinning = game.springReady || (speed >= 0.72 && charge >= 0.58);
  game.springReady = false;
  game.player = { ...game.player, grounded: false, highJump: velocity < -2.15, spinAngle: 0, spinning, vy: velocity };
  game.chainUntil = 0;
  game.jumpQueuedAt = -1;
  game.runDistance = 0;
  game.events.push("jump");
}

export function towerCharge(game: TowerGame): number {
  return clamp(game.runDistance / fullRunDistance, 0, 1);
}

export function towerChainLeft(game: TowerGame): number {
  return clamp((game.chainUntil - game.time) / landingChainWindowMs, 0, 1);
}

export function towerFinalScore(game: TowerGame): number {
  return Math.min(50000, Math.max(1, Math.round(game.score + game.floor * 14 + game.maxCombo * 45)));
}

export function stepTower(game: TowerGame): void {
  if (game.over) return;
  game.time += towerStepMs;
  if (game.time >= towerDurationMs) {
    finish(game);
    return;
  }
  const previous = game.player;
  const rocket = game.rocketUntil > game.time;
  const vx = game.input
    ? clamp(previous.vx * 0.96 + game.input * horizontalAcceleration, -maxHorizontalSpeed, maxHorizontalSpeed)
    : previous.vx * (previous.grounded ? 0.84 : 0.995);
  if (previous.grounded && game.input) game.runDistance = Math.min(fullRunDistance, game.runDistance + Math.abs(vx));
  const vy = rocket ? rocketClimbSpeed : Math.min(2.25, previous.vy + gravity);
  const next: TowerPlayer = {
    ...previous,
    grounded: false,
    spinAngle: previous.spinning ? previous.spinAngle + Math.sign(previous.vx || game.input || 1) * 18 : 0,
    vx, vy, x: previous.x + vx, y: previous.y + vy
  };
  if (next.x <= towerPlayerHalfWidth) {
    next.x = towerPlayerHalfWidth;
    next.vx = Math.abs(next.vx) * 0.9;
  } else if (next.x >= 100 - towerPlayerHalfWidth) {
    next.x = 100 - towerPlayerHalfWidth;
    next.vx = -Math.abs(next.vx) * 0.9;
  }

  const scroll = towerScrollSpeed(game.floor, game.time);
  shiftWorld(game, scroll);
  game.platforms = game.platforms.map(driftPlatform);
  next.y += scroll;

  const oldBottom = previous.y + towerPlayerHalfHeight + scroll;
  const nextBottom = next.y + towerPlayerHalfHeight;
  if (next.vy >= 0) {
    const landing = game.platforms
      .filter((platform) => oldBottom <= platform.y + 0.8 && nextBottom >= platform.y - 0.5)
      .filter((platform) => next.x + towerPlayerHalfWidth * 0.8 >= platform.x && next.x - towerPlayerHalfWidth * 0.8 <= platform.x + platform.width)
      .sort((a, b) => a.y - b.y)[0];
    if (landing) land(game, next, previous, landing);
  }
  game.player = next;
  collect(game);
  if (game.player.y < cameraLine) {
    const lift = cameraLine - game.player.y;
    game.player = { ...game.player, y: cameraLine };
    shiftWorld(game, lift);
  }
  growTower(game);
  game.score += 0.08 + Math.max(0, game.combo - 1) * 0.012;
  if (next.grounded && game.jumpQueuedAt >= 0) {
    if (game.time - game.jumpQueuedAt <= jumpBufferMs) jump(game);
    else game.jumpQueuedAt = -1;
  }
  if (!rocket && game.player.y - towerPlayerHalfHeight > 105) finish(game);
}

function land(game: TowerGame, next: TowerPlayer, previous: TowerPlayer, platform: TowerPlatform): void {
  next.y = platform.y - towerPlayerHalfHeight;
  next.vy = 0;
  next.grounded = true;
  next.lastGroundAt = game.time;
  if (previous.grounded) return;
  // Only the moment of touching down opens the window for an extra flip.
  game.chainUntil = previous.highJump || previous.spinning ? game.time + landingChainWindowMs : 0;
  next.highJump = false;
  next.spinAngle = 0;
  next.spinning = false;
  game.events.push("land");
  if (platform.floor <= game.floor) return;
  const skipped = platform.floor - game.floor;
  game.floor = platform.floor;
  game.combo = skipped >= 2 ? game.combo + 1 : 0;
  game.maxCombo = Math.max(game.maxCombo, game.combo);
  game.score += platform.floor * 2 + Math.max(0, skipped - 1) * 35 + game.combo * 25;
  game.events.push(skipped >= 2 ? "skip" : "newFloor");
}

function collect(game: TowerGame): void {
  const { player } = game;
  game.pickups = game.pickups.filter((pickup) => {
    if (Math.abs(pickup.x - player.x) > 7.5 || Math.abs(pickup.y - player.y) > 7.5) return true;
    if (pickup.kind === "rocket") {
      if (game.rocketReadyAt > game.time) return true;
      game.rocketUntil = game.time + rocketDurationMs;
      game.rocketReadyAt = game.time + rocketCooldownMs;
      game.events.push("rocket");
    } else if (pickup.kind === "spring") {
      game.springReady = true;
      game.score += 100;
      game.events.push("spring");
    } else {
      game.coins += 1;
      game.score += 45;
      game.events.push("coin");
    }
    return false;
  });
}

function shiftWorld(game: TowerGame, amount: number): void {
  game.camera += amount;
  game.platforms = game.platforms.map((platform) => ({ ...platform, y: platform.y + amount }));
  game.pickups = game.pickups.map((pickup) => ({ ...pickup, y: pickup.y + amount }));
}

function growTower(game: TowerGame): void {
  if (game.platforms.some((platform) => platform.y >= 108)) game.platforms = game.platforms.filter((platform) => platform.y < 108);
  if (game.pickups.some((pickup) => pickup.y >= 108)) game.pickups = game.pickups.filter((pickup) => pickup.y < 108);
  let highest = game.platforms.reduce<TowerPlatform | null>((best, platform) => !best || platform.y < best.y ? platform : best, null);
  while (!highest || highest.y > -12) {
    highest = createPlatform(highest, game.nextFloor, game.seed);
    game.platforms.push(highest);
    const pickup = createPickup(highest, game.seed);
    if (pickup) game.pickups.push(pickup);
    game.nextFloor += 1;
  }
}

function finish(game: TowerGame): void {
  game.over = true;
  game.events.push("over");
}

export function platformWidthForFloor(floor: number, seed = "balance"): number {
  return clamp((56 + seededNumber(seed, 0) * 6) * platformWidthMultiplierForFloor(floor), 12, 62);
}

export function platformWidthMultiplierForFloor(floor: number): number {
  if (floor < 20) return 1;
  if (floor <= 50) return 1 - ((floor - 20) / 30) * 0.5;
  if (floor <= 100) return 0.5 - ((floor - 50) / 50) * (1 / 6);
  if (floor <= 200) return (1 / 3) - ((floor - 100) / 100) * (1 / 12);
  return Math.max(0.18, 0.25 - ((floor - 200) / 400) * 0.07);
}

export function movingPlatformChance(floor: number): number {
  if (floor < 8) return 0;
  if (floor <= 25) return 0.1 + ((floor - 8) / 17) * 0.15;
  if (floor <= 50) return 0.25 + ((floor - 25) / 25) * 0.2;
  if (floor <= 100) return 0.45 + ((floor - 50) / 50) * 0.2;
  if (floor <= 200) return 0.65 + ((floor - 100) / 100) * 0.17;
  return Math.min(0.9, 0.82 + ((floor - 200) / 100) * 0.08);
}

function createPlatform(previous: TowerPlatform | null, floor: number, seed: string): TowerPlatform {
  const width = platformWidthForFloor(floor, seed);
  const gap = towerPlatformGap(floor, seededNumber(seed, floor * 5 + 1), seededNumber(seed, floor * 5 + 7));
  const x = towerPlatformX(previous?.x ?? 12, previous?.width ?? 76, width, floor, seededNumber(seed, floor * 5 + 2));
  const moving = seededNumber(seed, floor * 5 + 3) < movingPlatformChance(floor);
  const drift = moving ? (seededNumber(seed, floor * 5 + 4) > 0.5 ? 1 : -1) * clamp(0.032 + floor * 0.0002, 0.032, 0.12) : 0;
  return { drift, floor, id: `floor-${floor}`, width, x, y: (previous?.y ?? 2) - gap };
}

function createPickup(platform: TowerPlatform, seed: string): TowerPickup | null {
  if (platform.floor <= 0) return null;
  const kind = boostForFloor(seed, platform.floor) ?? (platform.floor === 3 || seededNumber(seed, platform.floor * 5 + 6) > 0.82 ? "coin" : null);
  if (!kind) return null;
  return {
    id: `pickup-${platform.floor}-${kind}`,
    kind,
    x: 8 + seededNumber(seed, platform.floor * 17 + 91) * 84,
    y: platform.y - 4 - seededNumber(seed, platform.floor * 19 + 103) * 5
  };
}

function boostForFloor(seed: string, floor: number): "rocket" | "spring" | null {
  let boostFloor = 8 + Math.floor(seededNumber(seed, 701) * 3);
  let index = 0;
  while (boostFloor <= floor) {
    if (boostFloor === floor) return seededNumber(seed, 730 + index * 43) < 0.44 ? "rocket" : "spring";
    boostFloor += 8 + Math.floor(seededNumber(seed, 760 + index * 41) * 7);
    index += 1;
  }
  return null;
}

function driftPlatform(platform: TowerPlatform): TowerPlatform {
  if (!platform.drift) return platform;
  const x = platform.x + platform.drift;
  if (x > 3.5 && x + platform.width < 96.5) return { ...platform, x };
  return { ...platform, drift: -platform.drift, x: clamp(x, 3.5, 96.5 - platform.width) };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
