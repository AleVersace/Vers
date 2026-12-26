export const QUICK_DIE_DOCK_ID = "quick-die";

export const characterMacroDockId = (characterId: string) =>
  `character:${characterId}`;

export function readMacroDockOrder(layout: unknown): string[] {
  const stored =
    typeof layout === "object" && layout !== null && "macroDockOrder" in layout
      ? layout.macroDockOrder
      : null;
  const order = Array.isArray(stored)
    ? [...new Set(stored.filter((id): id is string =>
        typeof id === "string" &&
        (id === QUICK_DIE_DOCK_ID || /^character:\S+$/.test(id)),
      ))]
    : [];
  return order.includes(QUICK_DIE_DOCK_ID)
    ? order
    : [QUICK_DIE_DOCK_ID, ...order];
}

// Keep closed panels in place. A trailing die is an anchor, so new trays
// join the row before it. A die deliberately placed first or between trays
// stays where the user put it.
export function mergeMacroDockOrder(order: string[], visibleIds: string[]) {
  const known = new Set(order);
  const added = [...new Set(visibleIds)].filter((id) => !known.has(id));
  if (!added.length) return order;
  if (order.at(-1) === QUICK_DIE_DOCK_ID) {
    return [...order.slice(0, -1), ...added, QUICK_DIE_DOCK_ID];
  }
  return [...order, ...added];
}

export function moveMacroDock(
  order: string[],
  sourceId: string,
  targetId: string,
  placement: "before" | "after",
): string[] {
  if (
    sourceId === targetId ||
    !order.includes(sourceId) ||
    !order.includes(targetId)
  ) return order;

  const next = order.filter((id) => id !== sourceId);
  const targetIndex = next.indexOf(targetId);
  next.splice(targetIndex + (placement === "after" ? 1 : 0), 0, sourceId);
  return next;
}

// Zero means the whole row fits without navigation. Otherwise share the
// viewport between whole trays, aiming for six 40px shortcuts plus trim.
export function macroDockSlots(
  width: number,
  gap: number,
  expanded: number,
  collapsedWidths: number[],
): number {
  const minimum = 280;
  const count = expanded + collapsedWidths.length;
  const closed = collapsedWidths.reduce((sum, size) => sum + size, 0);
  if (count < 2 || expanded * minimum + closed + (count - 1) * gap <= width) return 0;
  return Math.max(1, Math.floor((width + gap) / (minimum + gap)));
}
