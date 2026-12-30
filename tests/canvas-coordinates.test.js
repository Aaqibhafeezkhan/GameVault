import test from "node:test";
import assert from "node:assert/strict";
import { getCanvasPoint, isWithinHitRadius } from "../src/utils/canvasCoordinates.js";

test("keeps hit testing in intrinsic coordinates at desktop size", () => {
  const point = getCanvasPoint(
    { clientX: 240, clientY: 180 },
    { left: 0, top: 0, width: 480, height: 480 },
    480,
    480,
  );
  assert.deepEqual(point, { x: 240, y: 180 });
  assert.equal(isWithinHitRadius(point, { x: 240, y: 180 }, 22), true);
  assert.equal(isWithinHitRadius(point, { x: 270, y: 180 }, 22), false);
});

test("scales pointer coordinates from a narrow displayed canvas", () => {
  const point = getCanvasPoint(
    { clientX: 80, clientY: 90 },
    { left: 20, top: 30, width: 240, height: 240 },
    480,
    480,
  );
  assert.deepEqual(point, { x: 120, y: 120 });
  assert.equal(isWithinHitRadius(point, { x: 120, y: 120 }, 22), true);
});

test("scales touch coordinates from a narrow displayed canvas before hit testing", () => {
  const touch = { clientX: 140, clientY: 150 };
  const point = getCanvasPoint(
    touch,
    { left: 20, top: 30, width: 240, height: 240 },
    480,
    480,
  );
  assert.deepEqual(point, { x: 240, y: 240 });
  assert.equal(isWithinHitRadius(point, { x: 240, y: 240 }, 22), true);
});

test("ignores hit tests when the displayed canvas has no measurable size", () => {
  assert.equal(
    getCanvasPoint({ clientX: 20, clientY: 20 }, { left: 0, top: 0, width: 0, height: 0 }, 480, 480),
    null,
  );
});
