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
  }), [die, characterA]);
  assert.deepEqual(readMacroDockOrder({ macroDockOrder: [characterA] }), [die, characterA]);
});

test("the pinned die cannot be dragged, targeted or crossed by a tray", () => {
  const order = [die, characterA, characterB];
  for (const placement of ["before", "after"]) {
    assert.equal(moveMacroDock(order, die, characterB, placement), order);
    assert.equal(moveMacroDock(order, characterA, die, placement), order);
  }
  const moved = moveMacroDock(order, characterB, characterA, "before");
  assert.deepEqual(moved, [die, characterB, characterA]);
  assert.deepEqual(moveMacroDock(moved, characterB, characterA, "after"), order);
  assert.deepEqual(order, [die, characterA, characterB]);
});

test("old die positions normalize without changing the order of the characters", () => {
  for (const order of [
    [characterB, characterA],
    [die, characterB, characterA],
    [characterB, die, characterA],
    [characterB, characterA, die],
  ]) {
    assert.deepEqual(readMacroDockOrder({ macroDockOrder: order }), [die, characterB, characterA]);
    assert.deepEqual(mergeMacroDockOrder(order, [die, characterA, characterC, characterC]),
      [die, characterB, characterA, characterC]);
  }
});

test("characters open to the right of the die and keep their slot when reopened", () => {
  const first = mergeMacroDockOrder(readMacroDockOrder(null), [characterB]);
  const next = mergeMacroDockOrder(first, [die, characterB, characterA, characterA]);
  assert.deepEqual(first, [die, characterB]);
  assert.deepEqual(next, [die, characterB, characterA]);
  const restored = readMacroDockOrder(JSON.parse(JSON.stringify({ version: 4, macroDockOrder: next })));
  const closed = mergeMacroDockOrder(restored, [die, characterA, characterC]);
  assert.deepEqual(mergeMacroDockOrder(closed, [die, characterA, characterB, characterC]),
    [die, characterB, characterA, characterC]);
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
  assert.equal(moveMacroDock(order, characterB, "missing", "after"), order);
});
