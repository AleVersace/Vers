import { isHudShortcut, type TablePanelId } from "./table-hud.ts";

type Rail = "left" | "right";
type Point = { x: number; y: number };
type Placement = { mode: Rail | "floating"; order: number };
export type PanelDockPlacements = Record<TablePanelId, Placement>;
type DockTarget = {
  mode: Rail;
  target?: TablePanelId;
  position?: "before" | "after";
};
export type PanelDrop = DockTarget | ({ mode: "floating" } & Point);

export function dockPanel(
  current: PanelDockPlacements,
  id: TablePanelId,
  drop: DockTarget,
): PanelDockPlacements {
  if (drop.target === id) return current;
  const ids = (Object.keys(current) as TablePanelId[])
    .filter((other) => other !== id && current[other].mode === drop.mode)
    .sort((a, b) => current[a].order - current[b].order);
  const target = drop.target ? ids.indexOf(drop.target) : -1;
  const insertAt = target < 0 ? ids.length : target + (drop.position === "after" ? 1 : 0);
  ids.splice(insertAt, 0, id);
  const next = { ...current };
  for (const [order, panel] of ids.entries()) next[panel] = { mode: drop.mode, order };
  return next;
}

// Move the real panel so its contents, scroll position and grab point stay put.
// Only the completed drop changes the saved layout.
export function trackPanelDrag(
  header: HTMLElement,
  down: PointerEvent,
  constrain: (point: Point) => Point,
  onStart: () => void,
  onDrop: (drop: PanelDrop) => void,
) {
  const panel = header.closest<HTMLElement>("[data-v-panel]")!;
  const docked = panel.parentElement?.hasAttribute("data-panel-rail");
  const rect = panel.getBoundingClientRect();
  const controller = new AbortController();
  const { signal } = controller;
  let moving = false;
  let slot: HTMLElement | null = null;
  let hint: HTMLElement | null = null;
  let frame = 0;
  let pointer = down;
  const originX = docked ? 0 : rect.left;
  const originY = docked ? 0 : rect.top;

  function lift() {
    moving = true;
    if (docked) {
      // Preserve the original insertion point, including in scrolled rails.
      slot = document.createElement("div");
      slot.dataset.panelSlot = panel.dataset.vPanel;
      slot.style.order = panel.style.order;
      slot.style.flex = `0 0 ${rect.height}px`;
      panel.before(slot);
      panel.style.width = `${rect.width}px`;
    }
    panel.dataset.panelMoving = "";
    onStart();
  }

  function position() {
    return constrain({
      x: rect.left + pointer.clientX - down.clientX,
      y: rect.top + pointer.clientY - down.clientY,
    });
  }

  function target(scroll: boolean): DockTarget | null {
    const { clientX, clientY } = pointer;
    const hit = document.elementFromPoint(clientX, clientY);
    const rail = hit?.closest<HTMLElement>("[data-panel-rail]");
    const mode = rail?.dataset.panelRail;
    if (!rail || (mode !== "left" && mode !== "right")) return null;

    // Native drag used to scroll long rails automatically at their edges.
    if (scroll && rail.scrollHeight > rail.clientHeight) {
      const bounds = rail.getBoundingClientRect();
      const direction = clientY < bounds.top + 28 ? -1 : clientY > bounds.bottom - 28 ? 1 : 0;
      const previous = rail.scrollTop;
      if (direction) rail.scrollTop += direction * 8;
      if (rail.scrollTop !== previous) frame = requestAnimationFrame(paint);
    }
    const sibling = hit?.closest<HTMLElement>("[data-v-panel], [data-panel-slot]");
    if (!sibling) return { mode };
    const id = (sibling.dataset.vPanel ?? sibling.dataset.panelSlot) as TablePanelId;
    const bounds = sibling.getBoundingClientRect();
    const placement = clientY < bounds.top + bounds.height / 2 ? "before" : "after";
    if (scroll && sibling !== slot) {
      hint = sibling;
      if (hint.dataset.panelDrop !== placement) hint.dataset.panelDrop = placement;
    }
    return { mode, target: id, position: placement };
  }

  function paint() {
    frame = 0;
    const previous = hint;
    hint = null;
    target(true);
    if (previous && previous !== hint) delete previous.dataset.panelDrop;
    const { x, y } = position();
    panel.style.transform = `translate3d(${x - originX}px, ${y - originY}px, 0)`;
  }

  function move(event: PointerEvent) {
    if (event.pointerId !== down.pointerId) return;
    pointer = event;
    if (!moving) {
      if (Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY) <= 4) return;
      lift();
      paint();
      return;
    }
    if (!frame) frame = requestAnimationFrame(paint);
  }

  function finish(drop: PanelDrop | null) {
    if (signal.aborted) return;
    controller.abort();
    cancelAnimationFrame(frame);
    if (header.hasPointerCapture(down.pointerId)) header.releasePointerCapture(down.pointerId);
    if (!moving) return;
    if (hint) delete hint.dataset.panelDrop;
    slot?.remove();
    if (docked) panel.style.removeProperty("width");
    panel.style.removeProperty("transform");
    delete panel.dataset.panelMoving;
    if (drop) onDrop(drop);
  }

  function release(event: PointerEvent) {
    if (event.pointerId !== down.pointerId) return;
    pointer = event;
    if (!moving || event.clientX < 0 || event.clientX >= window.innerWidth ||
        event.clientY < 0 || event.clientY >= window.innerHeight) {
      finish(null);
      return;
    }
    const dock = target(false);
    finish(dock?.target === panel.dataset.vPanel ? null : dock ?? { mode: "floating", ...position() });
  }

  const cancel = () => finish(null);
  const interrupt = (event: PointerEvent) => {
    if (event.pointerId === down.pointerId) cancel();
  };
  header.setPointerCapture(down.pointerId);
  header.addEventListener("pointermove", move, { signal });
  header.addEventListener("pointerup", release, { signal });
  header.addEventListener("pointercancel", interrupt, { signal });
  header.addEventListener("lostpointercapture", interrupt, { signal });
  window.addEventListener("blur", cancel, { signal });
  window.addEventListener("resize", cancel, { signal });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      cancel();
    } else if (isHudShortcut(event)) {
      cancel();
    }
  }, { signal, capture: true });
  return cancel;
}
