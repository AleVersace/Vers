import assert from "node:assert/strict";
import test from "node:test";
import {
  characterMacroDockId,
  macroDockSlots,
  mergeMacroDockOrder,
  moveMacroDock,
  QUICK_DIE_DOCK_ID as die,
  readMacroDockOrder,
} from "../lib/vers/macro-dock-order.ts";

const characterA = characterMacroDockId("characterA");
const characterB = characterMacroDockId("characterB");
const characterC = characterMacroDockId("characterC");

test("old or malformed profiles retain a single quick die dock", () => {
  for (const layout of [null, {}, { version: 4 }, { macroDockOrder: "bad" }]) {
    assert.deepEqual(readMacroDockOrder(layout), [die]);
  }
  assert.deepEqual(readMacroDockOrder({
    macroDockOrder: [characterA, null, "unknown", "character:", characterA, die, die],
  }), [characterA, die]);
  assert.deepEqual(readMacroDockOrder({ macroDockOrder: [characterA] }), [die, characterA]);
});

test("the die and any character can move in both directions among several docks", () => {
  const original = [die, characterA, characterB, characterC];
  const movedDie = moveMacroDock(original, die, characterB, "after");
  assert.deepEqual(movedDie, [characterA, characterB, die, characterC]);
  assert.deepEqual(moveMacroDock(movedDie, characterC, characterA, "before"), [characterC, characterA, characterB, die]);
  assert.deepEqual(moveMacroDock(movedDie, die, characterA, "before"), original);
  assert.deepEqual(original, [die, characterA, characterB, characterC]);
});

test("the default die stays on the right as new trays join in opening order", () => {
  const first = mergeMacroDockOrder(readMacroDockOrder(null), [die, characterB]);
  assert.deepEqual(first, [characterB, die]);
  const next = mergeMacroDockOrder(first, [die, characterB, characterA, characterA]);
  assert.deepEqual(next, [characterB, characterA, die]);
  assert.deepEqual(first, [characterB, die]);
  const closed = mergeMacroDockOrder(next, [die, characterA]);
  assert.deepEqual(mergeMacroDockOrder(closed, [die, characterA, characterB]), next);
});

test("adding a tray keeps explicitly leading and intermediate die positions", () => {
  for (const order of [[die, characterB, characterA], [characterB, die, characterA]]) {
    assert.deepEqual(mergeMacroDockOrder(order, [die, characterA, characterC]),
      [...order, characterC]);
  }
});

test("closing and reopening a character preserves its place after saving and reloading", () => {
  const saved = JSON.parse(JSON.stringify({
    version: 4,
    macroDockOrder: [characterA, die, characterB],
  }));
  const restored = readMacroDockOrder(saved);
  const closed = mergeMacroDockOrder(restored, [die, characterB]);
  const reordered = moveMacroDock(closed, characterB, die, "before");
  assert.deepEqual(mergeMacroDockOrder(reordered, [die, characterA, characterB, characterC]),
    [characterA, characterB, characterC, die]);
});

test("only overflowing tracks need navigation, including compressed and mixed trays", () => {
  assert.equal(macroDockSlots(230, 9, 1, []), 0);
  assert.equal(macroDockSlots(372, 9, 2, []), 1);
  assert.equal(macroDockSlots(608, 12, 2, []), 0);
  assert.equal(macroDockSlots(608, 12, 3, []), 2);
  assert.equal(macroDockSlots(894, 15, 3, []), 0);
  assert.equal(macroDockSlots(943, 16, 3, []), 0);
  assert.equal(macroDockSlots(943, 16, 4, []), 3);
  assert.equal(macroDockSlots(414, 12, 1, [122]), 0);
  assert.equal(macroDockSlots(413, 12, 1, [122]), 1);
  assert.equal(macroDockSlots(320, 9, 0, [94, 103, 105]), 0);
  assert.equal(macroDockSlots(320, 9, 0, [94, 103, 106]), 1);
});

test("self drops and unknown sources or targets do not alter saved positions", () => {
  const order = [characterA, die, characterB];
  assert.equal(moveMacroDock(order, die, die, "after"), order);
  assert.equal(moveMacroDock(order, "missing", characterA, "before"), order);
  assert.equal(moveMacroDock(order, die, "missing", "after"), order);
});
