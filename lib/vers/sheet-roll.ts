import type {
  DiceRollLogEntry,
  RollDamageTypeValue,
  RollSystem,
} from "./types";
import { damageRollGroups, damageTypesOf, rollDamageTypeLabel } from "./damage-types.ts";

// Rolls requested by a connected character sheet. The sheet sends only what
// to roll ("1d20+13", or damage in parts such as "2d8+4" slashing and "1d6"
// fire); the Vers server rolls the dice, so a sheet cannot pick its results,
// and the log entry matches a macro roll made at the table.

export const SHEET_ROLL_MAX_FORMULA_LENGTH = 200;
export const SHEET_ROLL_MAX_DICE = 50;
export const SHEET_ROLL_MAX_SIDES = 10_000;
export const SHEET_ROLL_MAX_MODIFIER = 10_000;
export const SHEET_ROLL_MAX_PARTS = 10;

export interface SheetFormula {
  /** One entry per die, by number of sides, in the order written. */
  dice: number[];
  /** Flat modifiers, signed, in the order written. Zero is left out. */
  bonuses: number[];
}

/** One damage type's share of a roll: "1d6" of fire in a flaming sword's hit. */
export interface SheetRollPart {
  formula: SheetFormula;
  damageType: RollDamageTypeValue;
  /** Double this part's damage after rolling, including signed modifiers. */
  multiplier?: 2;
}

/**
 * Parses "1d20+13", "2d8 + 1d6 + 4", "d20-2" or "4d6". Dice are only added;
 * flat numbers can be added or subtracted. Returns null for anything else,
 * including a formula beyond the size limits or without dice. A part of a
 * roll (`part`) can be a flat number alone, such as "+2 spirit", if the roll
 * has dice in another part.
 */
export function parseSheetFormula(
  input: unknown,
  { part = false }: { part?: boolean } = {},
): SheetFormula | null {
  if (typeof input !== "string") return null;
  const text = input
    .replace(/\s+/g, "")
    .replace(/[−–]/g, "-")
    .toLowerCase();
  if (!text || text.length > SHEET_ROLL_MAX_FORMULA_LENGTH) return null;
  if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(text)) return null;

  const dice: number[] = [];
  const bonuses: number[] = [];
  for (const match of text.matchAll(/([+-]?)(?:(\d*)d(\d+)|(\d+))/g)) {
    const [, sign, count, sides, constant] = match;
    if (sides !== undefined) {
      if (sign === "-") return null;
      const amount = count ? Number(count) : 1;
      const size = Number(sides);
      if (
        !Number.isInteger(amount) ||
        amount < 1 ||
        !Number.isInteger(size) ||
        size < 2 ||
        size > SHEET_ROLL_MAX_SIDES ||
        dice.length + amount > SHEET_ROLL_MAX_DICE
      ) {
        return null;
      }
      for (let index = 0; index < amount; index += 1) dice.push(size);
    } else {
      const value = Number(constant);
      if (!Number.isInteger(value) || value > SHEET_ROLL_MAX_MODIFIER) {
        return null;
      }
      if (value !== 0) bonuses.push(sign === "-" ? -value : value);
    }
  }
  if (dice.length > 0 || (part && bonuses.length > 0)) {
    return { dice, bonuses };
  }
  return null;
}

/** The rules of a roll: Vers's own when the sheet doesn't say; null if unknown. */
export function sheetRollSystem(value: unknown): RollSystem | null {
  if (value === undefined || value === null || value === "") return "dnd5e";
  return value === "dnd5e" || value === "pf2e" ? value : null;
}

/**
 * "" for no damage type, a value of the roll's system, or null when that
 * system has no such type ("electricity" is Pathfinder's, not D&D's).
 */
export function sheetDamageType(
  value: unknown,
  system: RollSystem = "dnd5e",
): RollDamageTypeValue | null {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value !== "string") return null;
  return (
    damageTypesOf(system).find((damageType) => damageType.value === value)
      ?.value ?? null
  );
}

const signedModifier = (value: number) =>
  value >= 0 ? `+ ${value}` : `− ${Math.abs(value)}`;

/** The formula as the roll log writes macros: "2d8 + 1d6 + 4". */
export function sheetFormulaText({ dice, bonuses }: SheetFormula): string {
  const counts = new Map<number, number>();
  for (const sides of dice) counts.set(sides, (counts.get(sides) ?? 0) + 1);
  const diceText = [...counts.entries()]
    .map(([sides, count]) => `${count > 1 ? count : ""}d${sides}`)
    .join(" + ");
  return [diceText, bonuses.map(signedModifier).join(" ")]
    .filter(Boolean)
    .join(" ");
}

export interface SheetRollResult {
  formula: string;
  breakdown: string;
  total: number;
  details: DiceRollLogEntry["details"];
}

function criticalDamage(
  parts: readonly SheetRollPart[],
  details: SheetRollResult["details"],
): SheetRollResult {
  const groups = damageRollGroups(details);
  // The formula follows the request. The breakdown combines repeated types
  // and shows ×2 once per row only when it applies to the whole row.
  const formula = parts.map((part) => {
    const text = sheetFormulaText(part.formula).replace(/^\+ /, "");
    return part.multiplier === 2 ? `(${text}) × 2` : text;
  }).join(" + ").replaceAll(" + − ", " − ");
  const breakdown = groups.map(({ type, parts: items, doubled, subtotal }) => {
    const terms = items.map(({ sides, value, multiplier }, index) => {
      const term = sides ? `${index ? "+ " : ""}d${sides}: ${value}` : signedModifier(value);
      return !doubled && multiplier === 2 ? `${term} × 2` : term;
    }).join(" ");
    const base = terms.replace(/^\+ /, "").replace(/^− /, "−");
    const amount = String(subtotal).replace("-", "−");
    const expression = doubled ? `(${base}) × 2` : base;
    const label = rollDamageTypeLabel(type, details.system);
    const text = expression === amount ? amount : `${expression} = ${amount}`;
    return label ? `${text} [${label}]` : text;
  }).join(" · ");
  return {
    formula, breakdown, details,
    total: groups.reduce((sum, group) => sum + group.subtotal, 0),
  };
}

/**
 * Rolls every die once and builds the same breakdown as a macro roll: the
 * dice part by part, then the flat numbers, each with its damage type.
 */
export function rollSheetParts(
  parts: readonly SheetRollPart[],
  system: RollSystem,
  rollDie: (sides: number) => number,
  keep?: "higher" | "lower",
): SheetRollResult {
  // Keep the original dice and modifiers so the sheet can replay the roll.
  const rolled = parts.map(({ formula, damageType, multiplier }) => {
    const source = {
      damage_type: damageType,
      temporary: false,
      ...(multiplier && { multiplier }),
    };
    return {
      dice: formula.dice.map((sides) => ({ sides, result: rollDie(sides), ...source })),
      bonuses: formula.bonuses.map((value) => ({ value, ...source })),
    };
  });
  const dice = rolled.flatMap((part) => part.dice);
  const bonuses = rolled.flatMap((part) => part.bonuses);
  const details = { system, dice, bonuses };
  if (parts.some((part) => part.multiplier === 2)) return criticalDamage(parts, details);

  // A validated PF2e fortune or misfortune check keeps one of two d20s.
  // Retain both rolls for review, applying the modifier only once.
  const selected = keep ? (keep === "higher" ? Math.max : Math.min)(...dice.map((die) => die.result)) : undefined;
  const total =
    (selected ?? dice.reduce((sum, die) => sum + die.result, 0)) +
    bonuses.reduce((sum, bonus) => sum + bonus.value, 0);
  const suffix = (damageType: RollDamageTypeValue) => {
    const label = rollDamageTypeLabel(damageType, system);
    return label ? ` [${label}]` : "";
  };
  const breakdown = [
    keep
      ? `2d20 (${dice.map((d) => d.result).join(", ")}), keep ${keep}: ${selected}`
      : dice.map((die) => `d${die.sides}: ${die.result}${suffix(die.damage_type)}`).join(" + "),
    bonuses
      .map((bonus) => `${signedModifier(bonus.value)}${suffix(bonus.damage_type)}`)
      .join(" "),
  ]
    .filter(Boolean)
    .join(" ");
  return {
    formula: sheetFormulaText({
      dice: dice.map((die) => die.sides),
      bonuses: bonuses.map((bonus) => bonus.value),
    }).replace(/^2d20\b/, keep ? `2d20k${keep === "higher" ? "h" : "l"}1` : "2d20"),
    breakdown,
    total,
    details,
  };
}

/** A roll of one formula with one damage type (or none). */
export const rollSheetFormula = (
  formula: SheetFormula,
  damageType: RollDamageTypeValue,
  rollDie: (sides: number) => number,
  system: RollSystem = "dnd5e",
) => rollSheetParts([{ formula, damageType }], system, rollDie);

/** A fair die from the platform's cryptographic random source. */
export function secureRollDie(sides: number): number {
  const range = 0x1_0000_0000;
  const limit = range - (range % sides);
  const buffer = new Uint32Array(1);
  do {
    globalThis.crypto.getRandomValues(buffer);
  } while (buffer[0] >= limit);
  return (buffer[0] % sides) + 1;
}
