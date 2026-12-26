import assert from "node:assert/strict";
import test from "node:test";
import { dockPanel, trackPanelDrag } from "../lib/vers/panel-drag.ts";

test("panels reorder before and after a target and can dock in an empty rail", () => {
  const layouts = {
    rolls: { mode: "floating", order: 0 },
    initiative: { mode: "right", order: 1 },
    token: { mode: "right", order: 0 },
    scene: { mode: "right", order: 2 },
  };
  const middle = dockPanel(layouts, "rolls", { mode: "right", target: "initiative", position: "before" });
  assert.deepEqual(middle.rolls, { mode: "right", order: 1 });
  assert.equal(middle.initiative.order, 2);
  assert.equal(middle.scene.order, 3);
  assert.equal(layouts.rolls.mode, "floating");
  const end = dockPanel(middle, "rolls", { mode: "right", target: "scene", position: "after" });
  assert.equal(end.rolls.order, 3);
  assert.equal(end.scene.order, 2);
  const left = dockPanel(end, "rolls", { mode: "left" });
  assert.deepEqual(left.rolls, { mode: "left", order: 0 });
  assert.deepEqual(left.token, layouts.token);
  assert.equal(dockPanel(left, "rolls", { mode: "left", target: "rolls" }), left);
});

function gesture(t, docked = false) {
  const frames = new Map();
  const drops = [];
  let hit = null;
  let slot;
  let capture;
  let starts = 0;
  const panel = {
    dataset: { vPanel: "rolls" },
    style: { order: "2", removeProperty(key) { delete this[key]; } },
    parentElement: { hasAttribute: () => docked },
    getBoundingClientRect: () => ({ left: 80, top: 100, width: 340, height: 360 }),
    before(node) { slot = node; },
  };
  const header = Object.assign(new EventTarget(), {
    closest: () => panel,
    setPointerCapture(id) { capture = id; },
    hasPointerCapture(id) { return capture === id; },
    releasePointerCapture() { capture = undefined; },
  });
  const globals = {
    window: Object.assign(new EventTarget(), { innerWidth: 1200, innerHeight: 800 }),
    document: {
      elementFromPoint: () => hit,
      createElement: () => ({ dataset: {}, style: {}, remove() { slot = null; } }),
    },
    requestAnimationFrame(fn) { frames.set(1, fn); return 1; },
    cancelAnimationFrame(id) { frames.delete(id); },
  };
  for (const [name, value] of Object.entries(globals)) {
    const original = globalThis[name];
    globalThis[name] = value;
    t.after(() => {
      if (original === undefined) delete globalThis[name];
      else globalThis[name] = original;
    });
  }
  const pointer = (kind, clientX, clientY, pointerId = 7) =>
    header.dispatchEvent(Object.assign(new Event(kind), { clientX, clientY, pointerId }));
  const cancel = trackPanelDrag(
    header, { clientX: 115, clientY: 117, pointerId: 7 }, (point) => point,
    () => { starts++; }, (drop) => drops.push(drop),
  );
  t.after(cancel);
  return {
    panel, pointer, drops, frames, cancel,
    get slot() { return slot; },
    get starts() { return starts; },
    hover(element) { hit = element; },
    done() {
      assert.equal(capture, undefined);
      assert.equal(frames.size, 0);
      assert.equal(panel.dataset.panelMoving, undefined);
      assert.equal(panel.style.transform, undefined);
      assert.ok(!slot);
    },
  };
}

test("a click or jitter never starts a drag, nor does moving a different pointer", (t) => {
  const drag = gesture(t);
  drag.pointer("pointermove", 450, 470, 8);
  drag.pointer("pointermove", 117, 118);
  drag.pointer("pointerup", 117, 118);
  assert.equal(drag.starts, 0);
  assert.deepEqual(drag.drops, []);
  drag.done();
});

test("a docked window moves intact, preserving the grab point even on a fast release", (t) => {
  const drag = gesture(t, true);
  drag.pointer("pointermove", 300, 240);
  assert.equal(drag.panel.style.transform, "translate3d(265px, 223px, 0)");
  assert.equal(drag.slot.dataset.panelSlot, "rolls");
  assert.equal(drag.slot.style.order, "2");
  assert.equal(drag.slot.style.flex, "0 0 360px");
  drag.pointer("pointermove", 340, 310);
  assert.equal(drag.starts, 1);
  assert.equal(drag.frames.size, 1);
  assert.deepEqual(drag.drops, []);
  drag.pointer("pointerup", 360, 312);
  assert.deepEqual(drag.drops, [{ mode: "floating", x: 325, y: 295 }]);
  assert.equal(drag.panel.style.width, undefined);
  drag.done();
});

test("a floating window docks relative to the hovered panel, clearing the hint", (t) => {
  const drag = gesture(t);
  const rail = { dataset: { panelRail: "left" } };
  const target = {
    dataset: { vPanel: "initiative" },
    closest: (selector) => selector === "[data-panel-rail]" ? rail : target,
    getBoundingClientRect: () => ({ top: 130, height: 160 }),
  };
  drag.hover(target);
  drag.pointer("pointermove", 90, 150);
  assert.equal(drag.panel.style.transform, "translate3d(-25px, 33px, 0)");
  assert.equal(target.dataset.panelDrop, "before");
  drag.pointer("pointerup", 90, 247);
  assert.deepEqual(drag.drops, [{ mode: "left", target: "initiative", position: "after" }]);
  assert.equal(target.dataset.panelDrop, undefined);
  drag.done();
});

for (const reason of ["Escape", "pointercancel", "lostpointercapture", "blur", "resize", "outside"]) {
  test(`${reason} cancels panel movement without persisting or leaving a placeholder`, (t) => {
    const drag = gesture(t, true);
    drag.pointer("pointermove", 420, 312);
    if (reason === "Escape") {
      const key = Object.assign(new Event("keydown", { cancelable: true }), { key: reason });
      window.dispatchEvent(key);
      assert.ok(key.defaultPrevented);
    } else if (reason === "outside") drag.pointer("pointerup", -20, 200);
    else if (reason === "blur" || reason === "resize") window.dispatchEvent(new Event(reason));
    else drag.pointer(reason, 420, 312);
    drag.pointer("pointerup", 420, 312);
    assert.deepEqual(drag.drops, []);
    drag.done();
  });
}
