import type { SheetRollPart } from "./sheet-roll";

// Optional, PF2e-only context. The app supplies the difficulty, never a die
// or a result. Only the requesting sheet gets the context back.
const CHECK_KINDS = [
  "check", "skill", "save", "attack", "strike", "spell", "flat",
  "perception", "initiative",
] as const;
type CheckKind = (typeof CHECK_KINDS)[number];
const isCheck = (v: unknown): v is CheckKind =>
  CHECK_KINDS.some((kind) => kind === v);

export interface SheetCheck {
  kind: CheckKind | "damage" | "healing";
  dc?: number;
  keep?: "higher" | "lower";
}

/** Undefined keeps the original v1 contract. Null is an invalid request. */
export function sheetCheck(
  body: Record<string, unknown>,
  parts: SheetRollPart[],
): SheetCheck | null | undefined {
  const { kind, dc, keep } = body;
  if (kind === undefined && dc === undefined && keep === undefined) return;
  if (body.system !== "pf2e") return null;
  if (kind === "damage" || kind === "healing") {
    return dc === undefined && keep === undefined ? { kind } : null;
  }
  if (!isCheck(kind) || parts.length !== 1 || parts[0].damageType) return null;
  if (keep !== undefined && keep !== "higher" && keep !== "lower") return null;
  const { dice } = parts[0].formula;
  if (dice.length !== (keep ? 2 : 1) || dice.some((sides) => sides !== 20)) {
    return null;
  }
  if (dc !== undefined && (typeof dc !== "number" || !Number.isSafeInteger(dc) || dc < 0 || dc > 10000)) {
    return null;
  }
  return { kind, dc, keep };
}

export function sheetDegree(total: number, dc: number, natural: number) {
  const base = total >= dc + 10 ? 3 : total >= dc ? 2 : total <= dc - 10 ? 0 : 1;
  const shift = natural === 20 ? 1 : natural === 1 ? -1 : 0;
  return Math.min(3, Math.max(0, base + shift));
}
