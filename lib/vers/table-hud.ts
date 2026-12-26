export type TablePanelId =
  | "token"
  | "initiative"
  | "rolls"
  | "scene"
  | "scenes-list"
  | "characters-list"
  | "campaign-assets"
  | "asset-library";

export const LIBRARY_PANELS = [
  "asset-library",
  "scene",
  "campaign-assets",
  "characters-list",
] as const;

export function isLibraryPanel(panel: TablePanelId | null) {
  return LIBRARY_PANELS.some((id) => id === panel);
}

// Keep the editor preview, the token inspector and the table shortcuts identical.
export const macroAbbreviation = (name: string) =>
  name.trim().slice(0, 3).toLocaleUpperCase("it");

// The keyboard shortcut belongs to the table, never to an editor or browser command.
export function isHudShortcut(event: KeyboardEvent) {
  if (
    event.defaultPrevented ||
    event.repeat ||
    event.isComposing ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    (event.key !== "h" && event.key !== "H")
  )
    return false;
  const target = event.target;
  return !(
    target instanceof Element &&
    target.closest(
      'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"], [role="dialog"]',
    )
  );
}

// A shortcut can expose a single panel without changing the saved rail layout.
export function visibleRails(
  leftCollapsed: boolean,
  rightCollapsed: boolean,
  focusedSide: "left" | "right" | "floating" | null,
  compact = false,
) {
  if (focusedSide === "left" || focusedSide === "right") {
    return { left: focusedSide === "left", right: focusedSide === "right" };
  }
  // A desktop profile can have both rails open. Never stack two close controls
  // on a narrow screen or persist a layout change just because of a resize.
  if (compact && !leftCollapsed && !rightCollapsed) {
    return { left: true, right: false };
  }
  return { left: !leftCollapsed, right: !rightCollapsed };
}

const HEADER_IDLE_MS = 3000;

/** Observe the top edge even when hidden controls let clicks pass through to the map. */
export function watchHeaderIdle(bar: HTMLElement) {
  const view = bar.ownerDocument.defaultView;
  if (!view) return;
  const mouse = view.matchMedia("(any-hover: hover) and (any-pointer: fine)");
  let timer: number | undefined;
  let nearEdge = false;
  let usingMouse = mouse.matches;
  let edge = 0;
  const measure = () => {
    // On narrow layouts the turn order sits below the other controls.
    edge = 12 + Math.max(
      bar.getBoundingClientRect().bottom,
      bar.querySelector(".v-turns")?.getBoundingClientRect().bottom ?? 0,
    );
  };
  const reveal = () => {
    view.clearTimeout(timer);
    timer = undefined;
    bar.removeAttribute("data-idle");
  };
  const schedule = () => {
    if (!usingMouse || timer !== undefined || bar.hasAttribute("data-idle")) return;
    timer = view.setTimeout(() => {
      timer = undefined;
      bar.setAttribute("data-idle", "");
    }, HEADER_IDLE_MS);
  };
  const pointer = (event: PointerEvent) => {
    const isMouse = event.pointerType === "mouse";
    const inside = isMouse && event.clientY <= edge;
    if (usingMouse === isMouse && nearEdge === inside) return;
    usingMouse = isMouse;
    nearEdge = inside;
    if (!isMouse || inside) reveal();
    else schedule();
  };
  const leave = () => {
    nearEdge = false;
    schedule();
  };
  const devices = () => {
    usingMouse = mouse.matches;
    if (!usingMouse) reveal();
    else if (!nearEdge) schedule();
  };
  measure();
  nearEdge = bar.matches(":hover");
  if (!nearEdge) schedule();
  const capture = { capture: true, passive: true };
  view.addEventListener("resize", measure);
  view.addEventListener("pointermove", pointer, capture);
  view.addEventListener("pointerdown", pointer, capture);
  bar.ownerDocument.documentElement.addEventListener("pointerleave", leave);
  mouse.addEventListener("change", devices);
  return () => {
    reveal();
    view.removeEventListener("resize", measure);
    view.removeEventListener("pointermove", pointer, capture);
    view.removeEventListener("pointerdown", pointer, capture);
    bar.ownerDocument.documentElement.removeEventListener("pointerleave", leave);
    mouse.removeEventListener("change", devices);
  };
}
