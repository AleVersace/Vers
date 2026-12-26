import type { SheetVitals } from "./types";

const isStat = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 1_000_000;

/** Never turn an absent/unshared snapshot into zero HP. */
export function isSheetVitals(value: unknown): value is SheetVitals {
  if (!value || typeof value !== "object") return false;
  const { hp_current, hp_max, temp_hp, armor_class } = value as Partial<SheetVitals>;
  return (
    isStat(hp_current) && isStat(hp_max) && hp_max > 0 && hp_current <= hp_max &&
    isStat(temp_hp) && isStat(armor_class)
  );
}
