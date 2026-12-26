import assert from "node:assert/strict";
import test from "node:test";
import { zoomBoardAt } from "../lib/vers/board-zoom.ts";

const anchor = { x: 748.5, y: 324 };
const view = { zoom: 0.78, pan: { x: 80, y: 48 } };
const close = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≈ ${expected}`);

test("board zoom keeps the old speed below 200% and doubles every ten clicks above it", () => {
  close(zoomBoardAt(view, anchor, 0.1).zoom, 0.88);
  let current = zoomBoardAt(view, anchor, 1.22);
  for (const target of [4, 8, 4, 2, 1]) {
    const delta = current.zoom < target ? 0.1 : -0.1;
    for (let i = 0; i < 10; i++) current = zoomBoardAt(current, anchor, delta);
    close(current.zoom, target);
  }
});

test("zoom is reversible at the 200% transition and stable at both extremes", () => {
  const high = zoomBoardAt(view, anchor, 2.71);
  const original = zoomBoardAt(high, anchor, -2.71);
  close(original.zoom, view.zoom);
  close(original.pan.x, view.pan.x);
  close(original.pan.y, view.pan.y);
  assert.equal(zoomBoardAt(view, anchor, 0), view);
  for (const [direction, limit] of [[1, 8], [-1, 0.25]]) {
    const end = zoomBoardAt(view, anchor, direction * 5000);
    assert.equal(end.zoom, limit);
    assert.equal(zoomBoardAt(end, anchor, direction * 0.1), end);
  }
});

test("trackpad, wheel and button increments keep the same board point at each new anchor", () => {
  let current = view;
  for (let i = 0; i < 150; i++) {
    const point = { x: 5 + (i * 13) % 1200, y: 11 + (i * 17) % 800 };
    const delta = [0.1, 0.00032, 0.08, 0.95, -0.11, -0.78, -0.005][i % 7];
    const next = zoomBoardAt(current, point, delta);
    for (const axis of ["x", "y"]) {
      close((point[axis] - next.pan[axis]) / next.zoom, (point[axis] - current.pan[axis]) / current.zoom);
    }
    current = next;
  }
});
