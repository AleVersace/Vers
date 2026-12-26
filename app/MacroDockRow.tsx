"use client";

import { t } from "@/lib/i18n/store";
import {
  Children,
  cloneElement,
  isValidElement,
  useLayoutEffect,
  useRef,
  useState,
  type DragEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
} from "react";
import {
  macroDockSlots,
  mergeMacroDockOrder,
  moveMacroDock,
  QUICK_DIE_DOCK_ID,
} from "@/lib/vers/macro-dock-order";
import { TableIcon } from "./table/Ornaments";

const DOCK_DRAG_MIME = "application/x-vers-macro-dock";

interface DockProps {
  "data-macro-dock-id": string;
  className?: string;
}

// Clamp menus against the visible trigger, not its position before a horizontal scroll.
function positionMacroOverlay(event: SyntheticEvent) {
  const source = (event.target as Element).closest<HTMLElement>(
    ".macro-diamond-wrap, .macro-category-divider",
  );
  if (!source) return;
  const bounds = source.getBoundingClientRect();
  source.style.setProperty("--macro-center", `${bounds.left + bounds.width / 2}px`);
}

function revealTray(track: HTMLElement, tray: Element) {
  // Avoid scrollIntoView: only this strip should move, never the map.
  const bounds = track.getBoundingClientRect();
  const target = tray.getBoundingClientRect();
  if (target.left < bounds.left - 1) {
    track.scrollLeft += target.left - bounds.left;
  } else if (target.right > bounds.right + 1) {
    // A small delta for a collapsed tray can snap straight back. Pick the
    // first actual snap point that exposes the right edge of the target.
    const first = Array.from(track.children).find(
      (item) => item.getBoundingClientRect().left >= target.right - bounds.width - 1,
    );
    track.scrollLeft += (first ?? tray).getBoundingClientRect().left - bounds.left;
  }
}

function MacroDockTrack({ children }: { children: ReactElement<DockProps>[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  const layout = JSON.stringify(children.map(({ props }) => [
    props["data-macro-dock-id"], props.className?.includes("collapsed"),
  ]));

  useLayoutEffect(() => {
    const track = ref.current;
    const lane = track?.parentElement;
    if (!lane || !track) return;
    if (!track.childElementCount) {
      lane.removeAttribute("data-overflow");
      return;
    }

    const syncEdges = () => {
      const start = track.scrollLeft <= 1;
      const end = track.scrollLeft + track.clientWidth >= track.scrollWidth - 1;
      setEdges((current) =>
        current.start === start && current.end === end ? current : { start, end },
      );
    };
    const collapsed = Array.from(track.querySelectorAll<HTMLElement>(":scope > .collapsed"));
    const measure = () => {
      const width = lane.clientWidth;
      if (!width) return;
      const slots = macroDockSlots(
        width,
        parseFloat(getComputedStyle(track).columnGap),
        track.childElementCount - collapsed.length,
        collapsed.map((tray) => tray.getBoundingClientRect().width),
      );
      lane.toggleAttribute("data-overflow", slots > 0);
      track.style.setProperty("--slots", String(slots || 1));
      syncEdges();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(lane);
    for (const tray of collapsed) observer.observe(tray);
    track.addEventListener("scroll", syncEdges);
    return () => {
      observer.disconnect();
      track.removeEventListener("scroll", syncEdges);
    };
  }, [layout]);

  function step(back: boolean) {
    const track = ref.current;
    if (!track) return;
    const bounds = track.getBoundingClientRect();
    const trays = Array.from(track.children);
    const tray = back
      ? trays.reverse().find((item) => item.getBoundingClientRect().left < bounds.left - 1)
      : trays.find((item) => item.getBoundingClientRect().right > bounds.right + 1);
    if (tray) revealTray(track, tray);
  }

  return (
    <div className="macro-dock-lane">
      <button
        type="button"
        className="macro-step"
        disabled={edges.start}
        aria-label={t("Barre macro precedenti")}
        onClick={() => step(true)}
      >
        <TableIcon name="right" />
      </button>
      <div
        className="macro-dock-track"
        ref={ref}
        onPointerOver={positionMacroOverlay}
        onFocusCapture={positionMacroOverlay}
        onContextMenuCapture={positionMacroOverlay}
      >
        {children}
      </div>
      <button
        type="button"
        className="macro-step"
        disabled={edges.end}
        aria-label={t("Barre macro successive")}
        onClick={() => step(false)}
      >
        <TableIcon name="right" />
      </button>
    </div>
  );
}

interface MacroDockRowProps {
  children: ReactNode;
  dockRef: RefObject<HTMLDivElement | null>;
  compact: boolean;
  order: string[];
  onOrderChange: (order: string[]) => void;
  onReorderStart: () => void;
}

export function MacroDockRow({
  children,
  dockRef,
  compact,
  order,
  onOrderChange,
  onReorderStart,
}: MacroDockRowProps) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    id: string;
    placement: "before" | "after";
  } | null>(null);
  const suppressClickRef = useRef(false);
  const docks = Children.toArray(children).filter(isValidElement<DockProps>);
  const byId = new Map(docks.map((dock) => [dock.props["data-macro-dock-id"], dock]));
  const fullOrder = mergeMacroDockOrder(order, [...byId.keys()]);
  const visibleIds = fullOrder.filter((id) => byId.has(id));
  const orderedDocks = visibleIds.map((id) => byId.get(id)!);

  const targetAt = (event: DragEvent<HTMLElement>) => {
    const dock = (event.target as Element).closest<HTMLElement>("[data-macro-dock-id]");
    const id = dock?.dataset.macroDockId;
    if (!dock || !id) return null;
    const rect = dock.getBoundingClientRect();
    const placement = event.clientX < rect.left + rect.width / 2 ? "before" : "after";
    return { id, placement } as const;
  };

  const isDockDrag = (event: DragEvent<HTMLElement>) =>
    draggedId !== null && event.dataTransfer.types.includes(DOCK_DRAG_MIME);

  const finishDrag = () => {
    setDraggedId(null);
    setDropTarget(null);
    window.setTimeout(() => { suppressClickRef.current = false; }, 0);
  };

  const previousTrays = useRef(new Set<string>());
  const moved = useRef<{ id: string; keyboard: boolean } | null>(null);
  const expanded = orderedDocks
    .filter((dock) => !dock.props.className?.includes("collapsed"))
    .map((dock) => dock.props["data-macro-dock-id"])
    .filter((id) => id !== QUICK_DIE_DOCK_ID);

  useLayoutEffect(() => {
    const move = moved.current;
    moved.current = null;
    const show = move?.id ?? expanded.find((id) => !previousTrays.current.has(id));
    previousTrays.current = new Set(expanded);
    if (!show || !dockRef.current) return;
    const dock = Array.from(dockRef.current.querySelectorAll<HTMLElement>("[data-macro-dock-id]"))
      .find((element) => element.dataset.macroDockId === show);
    if (!dock) return;
    if (move?.keyboard) {
      dock.querySelector<HTMLElement>(".macro-dock-heading")?.focus({ preventScroll: true });
    }
    const track = dock.closest<HTMLElement>(".macro-dock-track");
    if (track) revealTray(track, dock);
  });

  const markDropTarget = (event: DragEvent<HTMLElement>) => {
    if (!isDockDrag(event)) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "move";
    const target = targetAt(event);
    setDropTarget((current) => {
      if (!target || target.id === draggedId) return null;
      return current?.id === target.id && current.placement === target.placement
        ? current : target;
    });
  };

  const panels = orderedDocks.map((dock) => {
    const id = dock.props["data-macro-dock-id"];
    return cloneElement(dock, {
      className: `${dock.props.className ?? ""}${
        draggedId === id ? " macro-dock-dragging" : ""
      }${dropTarget?.id === id ? ` dock-drop-${dropTarget.placement}` : ""}`,
    });
  });

  // Reserve the die's slot even when all characters on one side are closed.
  // Narrow viewports use one scrollable strip for all characters.
  const dieIndex = visibleIds.indexOf(QUICK_DIE_DOCK_ID);
  const trays = panels.filter((_, index) => index !== dieIndex);
  const dieFirst = fullOrder.length > 1 && fullOrder[0] === QUICK_DIE_DOCK_ID;
  const split = !compact && !dieFirst && fullOrder.at(-1) !== QUICK_DIE_DOCK_ID;

  return (
    <div
      ref={dockRef}
      className="macro-docks"
      aria-label={t("Dado rapido e macro aperte")}
      onPointerDown={(event) => {
        if (event.button === 2) event.stopPropagation();
      }}
      onContextMenu={(event) => event.preventDefault()}
      onClickCapture={(event) => {
        if (!suppressClickRef.current) return;
        event.preventDefault();
        event.stopPropagation();
      }}
      onDragStart={(event) => {
        const heading = (event.target as Element).closest(".macro-dock-heading");
        const id = heading?.closest("[data-macro-dock-id]")
          ?.getAttribute("data-macro-dock-id");
        if (!id || !byId.has(id)) return;
        event.stopPropagation();
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData(DOCK_DRAG_MIME, id);
        suppressClickRef.current = true;
        setDraggedId(id);
        onReorderStart();
      }}
      onDragEnter={markDropTarget}
      onDragOver={markDropTarget}
      onDragLeave={(event) => {
        if (!isDockDrag(event)) return;
        if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
        setDropTarget(null);
      }}
      onDrop={(event) => {
        if (!isDockDrag(event)) return;
        event.preventDefault();
        event.stopPropagation();
        const target = targetAt(event);
        const sourceId = event.dataTransfer.getData(DOCK_DRAG_MIME);
        if (target && sourceId === draggedId && sourceId !== target.id) {
          moved.current = { id: sourceId, keyboard: false };
          onOrderChange(moveMacroDock(fullOrder, sourceId, target.id, target.placement));
        }
        // Moving across the die can unmount the source before dragend fires.
        finishDrag();
      }}
      onDragEnd={(event) => {
        if (!isDockDrag(event)) return;
        event.stopPropagation();
        finishDrag();
      }}
      onKeyDown={(event) => {
        if (!event.altKey || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        const heading = (event.target as Element).closest(".macro-dock-heading");
        const id = heading?.closest("[data-macro-dock-id]")
          ?.getAttribute("data-macro-dock-id");
        if (!id) return;
        const direction = event.key === "ArrowLeft" ? -1 : 1;
        const targetId = visibleIds[visibleIds.indexOf(id) + direction];
        event.preventDefault();
        event.stopPropagation();
        if (!targetId) return;
        onReorderStart();
        moved.current = { id, keyboard: true };
        onOrderChange(moveMacroDock(fullOrder, id, targetId, direction < 0 ? "before" : "after"));
      }}
    >
      {!dieFirst && (
        <MacroDockTrack>{split ? panels.slice(0, dieIndex) : trays}</MacroDockTrack>
      )}
      {panels[dieIndex]}
      {(dieFirst || split) && (
        <MacroDockTrack>{split ? panels.slice(dieIndex + 1) : trays}</MacroDockTrack>
      )}
    </div>
  );
}
