export const QUICK_DIE_DOCK_ID = "quick-die";

export const characterMacroDockId = (characterId: string) =>
  `character:${characterId}`;

export function readMacroDockOrder(layout: unknown): string[] {
  const stored =
    typeof layout === "object" && layout !== null && "macroDockOrder" in layout
      ? layout.macroDockOrder
      : null;
  const characters = Array.isArray(stored)
    ? stored.filter((id): id is string => typeof id === "string" && /^character:\S+$/.test(id))
    : [];
  return mergeMacroDockOrder([], characters);
}

// Older profiles could place the die among the characters. Keep their relative
// order (including closed trays), but always reserve the first slot for the die.
export function mergeMacroDockOrder(order: string[], visibleIds: string[]) {
  return [...new Set([QUICK_DIE_DOCK_ID, ...order, ...visibleIds])];
}

export function moveMacroDock(
  order: string[],
  sourceId: string,
  targetId: string,
  placement: "before" | "after",
): string[] {
  if (
    sourceId === QUICK_DIE_DOCK_ID ||
    targetId === QUICK_DIE_DOCK_ID ||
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
