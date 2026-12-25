// Geometry of Bubble Swarm in units of one bubble width, so a circle is a circle on every phone.
export type BubblePoint = { x: number; y: number };
export type BubbleCell = { col: number; row: number };
export type BubblePhase = 0 | 1;

export const bubbleColumns = 8;
export const bubbleFieldWidth = bubbleColumns + 0.5;
export const bubbleRowHeight = 0.866;
export const bubbleDangerRow = 10;
export const bubbleShooter: BubblePoint = { x: bubbleFieldWidth / 2, y: 12.2 };
export const bubbleFieldHeight = bubbleShooter.y + 0.85;

const radius = 0.5;
// Slightly smaller than a full bubble, so a shot can squeeze through an honest gap.
const contactDistance = 0.86;
const stepLength = 0.08;
const flattestShot = 0.2;
const maxSteps = 900;

export function bubbleCellKey(cell: BubbleCell): string {
  return `${cell.row}:${cell.col}`;
}

export function bubbleCenter(cell: BubbleCell, phase: BubblePhase): BubblePoint {
  return { x: radius + cell.col + ((cell.row + phase) % 2 ? 0.5 : 0), y: radius + cell.row * bubbleRowHeight };
}

export function bubbleNeighbors({ col, row }: BubbleCell, phase: BubblePhase): BubbleCell[] {
  const diagonal = (row + phase) % 2 ? 1 : -1;
  return [
    { col: col - 1, row }, { col: col + 1, row },
    { col, row: row - 1 }, { col, row: row + 1 },
    { col: col + diagonal, row: row - 1 }, { col: col + diagonal, row: row + 1 }
  ];
}

function insideGrid(cell: BubbleCell): boolean {
  return cell.row >= 0 && cell.col >= 0 && cell.col < bubbleColumns;
}

/** Direction from the launcher to the finger. Never flat or downwards. */
export function bubbleAimDirection(target: BubblePoint): BubblePoint {
  const dx = target.x - bubbleShooter.x;
  const dy = Math.min(-0.01, target.y - bubbleShooter.y);
  const length = Math.hypot(dx, dy) || 1;
  const up = Math.max(flattestShot, -dy / length);
  return { x: Math.sign(dx) * Math.sqrt(1 - up * up), y: -up };
}

/**
 * Follows the shot until it touches the ceiling or a bubble. The dotted line and the flying bubble
 * both use this, so a shot always lands where the player was shown.
 */
export function traceBubbleShot(board: BubbleCell[], direction: BubblePoint, phase: BubblePhase): { cell: BubbleCell; path: BubblePoint[] } {
  const centers = board.map((cell) => bubbleCenter(cell, phase));
  const path = [{ ...bubbleShooter }];
  const point = { ...bubbleShooter };
  let dx = direction.x;
  for (let step = 0; step < maxSteps; step += 1) {
    point.x += dx * stepLength;
    point.y += direction.y * stepLength;
    const wall = point.x < radius ? radius : point.x > bubbleFieldWidth - radius ? bubbleFieldWidth - radius : null;
    if (wall !== null) {
      point.x = wall;
      dx *= -1;
      path.push({ ...point });
    }
    if (point.y <= radius || centers.some((center) => Math.hypot(center.x - point.x, center.y - point.y) < contactDistance)) break;
  }
  const cell = landingCell(board, point, phase);
  path.push(bubbleCenter(cell, phase));
  return { cell, path };
}

function landingCell(board: BubbleCell[], point: BubblePoint, phase: BubblePhase): BubbleCell {
  const occupied = new Set(board.map(bubbleCellKey));
  const open = new Map<string, BubbleCell>();
  for (let col = 0; col < bubbleColumns; col += 1) open.set(bubbleCellKey({ col, row: 0 }), { col, row: 0 });
  for (const bubble of board) {
    for (const cell of bubbleNeighbors(bubble, phase)) if (insideGrid(cell)) open.set(bubbleCellKey(cell), cell);
  }
  let best: BubbleCell = { col: 0, row: 0 };
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const [key, cell] of open) {
    if (occupied.has(key)) continue;
    const center = bubbleCenter(cell, phase);
    const away = Math.hypot(center.x - point.x, center.y - point.y);
    if (away < bestDistance) {
      best = cell;
      bestDistance = away;
    }
  }
  return best;
}

/** Everything connected to `start` for which `include` holds. */
export function connectedBubbles<T extends BubbleCell>(board: T[], start: T[], phase: BubblePhase, include: (bubble: T) => boolean = () => true): T[] {
  const byCell = new Map(board.map((bubble) => [bubbleCellKey(bubble), bubble]));
  const found = new Set<T>();
  const queue = [...start];
  while (queue.length) {
    const bubble = queue.shift()!;
    if (found.has(bubble) || !include(bubble)) continue;
    found.add(bubble);
    for (const cell of bubbleNeighbors(bubble, phase)) {
      const next = byCell.get(bubbleCellKey(cell));
      if (next) queue.push(next);
    }
  }
  return [...found];
}

export function bubblePathLength(path: BubblePoint[]): number {
  return path.slice(1).reduce((total, point, index) => total + Math.hypot(point.x - path[index].x, point.y - path[index].y), 0);
}

/** Evenly spaced points for the aiming line. */
export function sampleBubblePath(path: BubblePoint[], spacing: number): BubblePoint[] {
  const points: BubblePoint[] = [];
  let left = spacing;
  for (let index = 1; index < path.length; index += 1) {
    const from = path[index - 1];
    const to = path[index];
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    let at = left;
    while (at < length) {
      points.push({ x: from.x + ((to.x - from.x) * at) / length, y: from.y + ((to.y - from.y) * at) / length });
      at += spacing;
    }
    left = at - length;
  }
  return points;
}
