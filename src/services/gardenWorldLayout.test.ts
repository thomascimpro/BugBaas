import assert from "node:assert/strict";
import test from "node:test";
import { coverWorld, pointInWorld } from "./gardenWorldLayout.ts";

test("the garden always covers the whole screen without distortion", () => {
  for (const size of [{ height: 640, width: 360 }, { height: 915, width: 412 }, { height: 1000, width: 400 }, { height: 860, width: 460 }]) {
    const frame = coverWorld(size);
    assert.ok(frame.left <= 0.01 && frame.top <= 0.01);
    assert.ok(frame.left + frame.width >= size.width - 0.01 && frame.top + frame.height >= size.height - 0.01);
    assert.ok(Math.abs(frame.height / frame.width - 1948 / 900) < 0.001);
  }
});

test("a sign stays on its building when the picture is cropped", () => {
  const frame = coverWorld({ height: 640, width: 360 });
  const point = pointInWorld(frame, 0.5, 0.5);
  assert.equal(point.x, 180);
  assert.ok(point.y > 0 && point.y < 640);
});
