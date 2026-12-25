export type CatchMove = "walk" | "run" | "jump" | "zigzag" | "spin";
export type CatchPoint = { x: number; y: number };
export type CatchBounds = { maxX: number; maxY: number; minX: number; minY: number };
export type CatchLeg = { durationMs: number; to: CatchPoint };

export const jumpMs = 620;
export const spinMs = 720;

const reactions = ["run", "jump", "zigzag", "spin"] as const;
// Fast enough to feel like an escape, slow enough to stay catchable for everyone.
const speeds = { run: 340, zigzag: 420 };

/** First tap: it runs. Second: it jumps away. Then a zigzag, a dizzy spin, and round again. */
export function reactionToHit(hit: number): Exclude<CatchMove, "walk"> {
  return reactions[(Math.max(1, hit) - 1) % reactions.length];
}

export function clampToBounds(point: CatchPoint, bounds: CatchBounds): CatchPoint {
  return {
    x: Math.min(bounds.maxX, Math.max(bounds.minX, point.x)),
    y: Math.min(bounds.maxY, Math.max(bounds.minY, point.y))
  };
}

function between(min: number, max: number, share: number): number {
  return min + (max - min) * share;
}

function leg(from: CatchPoint, to: CatchPoint, pixelsPerSecond: number): CatchLeg {
  return { durationMs: Math.max(120, Math.round((Math.hypot(to.x - from.x, to.y - from.y) / pixelsPerSecond) * 1000)), to };
}

/** The steps of one move. `random` gives 0..1, so tests can decide where the bug goes. */
export function planMove(move: CatchMove, start: CatchPoint, bounds: CatchBounds, walkSpeed: number, random: () => number = Math.random): CatchLeg[] {
  const from = clampToBounds(start, bounds);
  const leftHalf = from.x < (bounds.minX + bounds.maxX) / 2;
  const farSide = (depth: number) => leftHalf ? between(bounds.maxX, bounds.minX, depth) : between(bounds.minX, bounds.maxX, depth);

  if (move === "walk") {
    return [leg(from, { x: between(bounds.minX, bounds.maxX, random()), y: between(bounds.minY, bounds.maxY, random()) }, walkSpeed)];
  }
  if (move === "run") {
    return [leg(from, { x: farSide(random() * 0.25), y: between(bounds.minY, bounds.maxY, random()) }, speeds.run)];
  }
  if (move === "jump") {
    // Always to the other half of the height as well, so a jump never lands under the same finger.
    const topHalf = from.y < (bounds.minY + bounds.maxY) / 2;
    const y = topHalf ? between(bounds.maxY, bounds.minY, random() * 0.4) : between(bounds.minY, bounds.maxY, random() * 0.4);
    return [{ durationMs: jumpMs, to: { x: farSide(random() * 0.5), y } }];
  }
  if (move === "spin") return [{ durationMs: spinMs, to: from }];

  const climb = (random() - 0.5) * (bounds.maxY - bounds.minY) * 0.6;
  let previous = from;
  return [0.3, 0.75, 0.15].map((depth, index) => {
    const to = clampToBounds({ x: index % 2 ? between(bounds.minX, bounds.maxX, leftHalf ? 0.2 : 0.8) : farSide(depth), y: from.y + (climb * (index + 1)) / 3 }, bounds);
    const step = leg(previous, to, speeds.zigzag);
    previous = to;
    return step;
  });
}
