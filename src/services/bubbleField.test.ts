import assert from "node:assert/strict";
import test from "node:test";
import { bubbleAimDirection, bubbleCellKey, bubbleCenter, bubbleColumns, bubbleDangerRow, bubbleFieldWidth, bubbleNeighbors, bubbleShooter, connectedBubbles, traceBubbleShot, type BubbleCell, type BubblePhase } from "./bubbleField.ts";

const rows = (count: number): BubbleCell[] => Array.from({ length: count * bubbleColumns }, (_, index) => ({ col: index % bubbleColumns, row: Math.floor(index / bubbleColumns) }));
const phases: BubblePhase[] = [0, 1];

test("neighbours touch each other and never overlap", () => {
  for (const phase of phases) for (const cell of [{ col: 3, row: 2 }, { col: 3, row: 3 }]) {
    const center = bubbleCenter(cell, phase);
    for (const neighbor of bubbleNeighbors(cell, phase)) {
      const other = bubbleCenter(neighbor, phase);
      assert.ok(Math.abs(Math.hypot(center.x - other.x, center.y - other.y) - 1) < 0.01);
    }
  }
});

test("a shot never passes through a bubble and lands on a free spot", () => {
  for (const phase of phases) {
    const board = rows(5).filter((cell) => !(cell.row === 4 && cell.col > 2 && cell.col < 5));
    const taken = new Set(board.map(bubbleCellKey));
    for (let x = 0; x <= bubbleFieldWidth; x += 0.25) for (const y of [0, 5, 10]) {
      const { cell, path } = traceBubbleShot(board, bubbleAimDirection({ x, y }), phase);
      assert.ok(!taken.has(bubbleCellKey(cell)));
      assert.ok(cell.row >= 4, "stays below the full rows");
      assert.ok(bubbleNeighbors(cell, phase).some((neighbor) => taken.has(bubbleCellKey(neighbor))));
      for (const point of path) assert.ok(point.x >= 0.49 && point.x <= bubbleFieldWidth - 0.49);
    }
  }
});

test("an empty field catches the shot at the ceiling", () => {
  const { cell } = traceBubbleShot([], { x: 0, y: -1 }, 0);
  assert.equal(cell.row, 0);
});

test("the aim never points down or flat", () => {
  assert.ok(bubbleAimDirection({ x: 0, y: 40 }).y <= -0.19);
  assert.ok(bubbleAimDirection({ x: bubbleShooter.x, y: 0 }).y < -0.99);
});

test("the danger row stays above the launcher", () => {
  assert.ok(bubbleCenter({ col: 0, row: bubbleDangerRow }, 0).y < bubbleShooter.y - 1.5);
});

test("loose bubbles are not connected to the ceiling", () => {
  const board = [{ col: 0, row: 0 }, { col: 0, row: 1 }, { col: 6, row: 4 }];
  assert.equal(connectedBubbles(board, board.filter((cell) => cell.row === 0), 0).length, 2);
});
