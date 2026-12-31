import assert from "node:assert/strict";
import test from "node:test";
import {
  parseSheetFormula,
  rollSheetFormula,
  rollSheetParts,
  secureRollDie,
  sheetDamageType,
  sheetFormulaText,
  sheetRollSystem,
} from "../lib/vers/sheet-roll.ts";
import { damageRollBreakdownLines, PF2E_DAMAGE_TYPES, rollDamageTypeLabel } from "../lib/vers/damage-types.ts";
import { catalogs } from "../lib/i18n/translate.ts";

const sequence = (values) => {
  let index = 0;
  const draws = [];
  return {
    draws,
    rollDie(sides) {
      const value = values[index++];
      assert.ok(value >= 1 && value <= sides, `unexpected d${sides} draw`);
      draws.push(sides);
      return value;
    },
  };
};

test("sheet formulas accept dice that add and flat numbers that add or subtract", () => {
  assert.deepEqual(parseSheetFormula("1d20+13"), { dice: [20], bonuses: [13] });
  assert.deepEqual(parseSheetFormula(" 2d8 + 1d6 + 4 "), { dice: [8, 8, 6], bonuses: [4] });
  assert.deepEqual(parseSheetFormula("d20-2"), { dice: [20], bonuses: [-2] });
  assert.deepEqual(parseSheetFormula("1d20 − 1"), { dice: [20], bonuses: [-1] });
  assert.deepEqual(parseSheetFormula("1D20+0"), { dice: [20], bonuses: [] });
  assert.deepEqual(parseSheetFormula("4d6"), { dice: [6, 6, 6, 6], bonuses: [] });
});

test("sheet formulas reject anything the log cannot show as an honest roll", () => {
  for (const input of [
    "", "20", "-1d20", "1d20-1d4", "1d1", "0d6", "51d6", "30d6+21d6", "1d10001", "1d20+10001",
    "abc", "1d20++2", "1d20+", "2d", "1d20*2", "1d20 Strike", undefined, null, 20, {}, `1d20${"+1".repeat(100)}`,
  ]) {
    assert.equal(parseSheetFormula(input), null, String(input));
  }
});

test("a sheet roll draws every die once and writes the macro breakdown", () => {
  const dice = sequence([3, 5, 2]);
  const result = rollSheetFormula(parseSheetFormula("2d8+1d6+4"), "slashing", dice.rollDie);
  assert.deepEqual(dice.draws, [8, 8, 6]);
  assert.equal(result.total, 14);
  assert.equal(result.formula, "2d8 + d6 + 4");
  assert.equal(
    result.breakdown,
    "d8: 3 [Tagliente] + d8: 5 [Tagliente] + d6: 2 [Tagliente] + 4 [Tagliente]",
  );
  assert.deepEqual(result.details, {
    system: "dnd5e",
    dice: [
      { sides: 8, result: 3, temporary: false, damage_type: "slashing" },
      { sides: 8, result: 5, temporary: false, damage_type: "slashing" },
      { sides: 6, result: 2, temporary: false, damage_type: "slashing" },
    ],
    bonuses: [{ value: 4, temporary: false, damage_type: "slashing" }],
  });
});

test("checks without a damage type match a d20 macro", () => {
  const result = rollSheetFormula(parseSheetFormula("1d20-2"), "", sequence([14]).rollDie);
  assert.equal(result.total, 12);
  assert.equal(result.formula, "d20 − 2");
  assert.equal(result.breakdown, "d20: 14 − 2");
  assert.deepEqual(result.details.bonuses, [{ value: -2, temporary: false, damage_type: "" }]);
  assert.equal(sheetFormulaText({ dice: [20, 6, 20], bonuses: [3, -1] }), "2d20 + d6 + 3 − 1");
});

test("damage types are optional but must be a value the table knows", () => {
  assert.equal(sheetDamageType(undefined), "");
  assert.equal(sheetDamageType(null), "");
  assert.equal(sheetDamageType(""), "");
  assert.equal(sheetDamageType("fire"), "fire");
  assert.equal(sheetDamageType("electricity"), null);
  assert.equal(sheetDamageType("Fire"), null);
  assert.equal(sheetDamageType(7), null);
});

test("a roll's damage types are its system's: D&D 5e unless the sheet says Pathfinder", () => {
  assert.equal(sheetRollSystem(undefined), "dnd5e");
  assert.equal(sheetRollSystem(""), "dnd5e");
  assert.equal(sheetRollSystem("dnd5e"), "dnd5e");
  assert.equal(sheetRollSystem("pf2e"), "pf2e");
  assert.equal(sheetRollSystem("PF2E"), null);
  assert.equal(sheetRollSystem(2), null);
  const pf2e = [
    "acid", "bleed", "bludgeoning", "cold", "electricity", "fire", "force", "mental",
    "piercing", "poison", "precision", "slashing", "sonic", "spirit", "vitality", "void",
  ];
  assert.deepEqual(PF2E_DAMAGE_TYPES.map((type) => type.value), pf2e);
  for (const type of pf2e) assert.equal(sheetDamageType(type, "pf2e"), type);
  for (const type of ["lightning", "thunder", "psychic", "necrotic", "radiant", "positive", "good", "untyped"]) {
    assert.equal(sheetDamageType(type, "pf2e"), null, type);
  }
  assert.equal(sheetDamageType("vitality", "dnd5e"), null);
  // Same word, each system's label; nothing is converted to the other system.
  assert.equal(rollDamageTypeLabel("fire", "pf2e"), "Fuoco");
  assert.equal(rollDamageTypeLabel("electricity", "pf2e"), "Elettricità");
  assert.equal(rollDamageTypeLabel("electricity", undefined), "");
  assert.equal(rollDamageTypeLabel("lightning", undefined), "Fulmine");
  assert.equal(rollDamageTypeLabel("lightning", "pf2e"), "");
});

test("every Pathfinder damage label is translated", () => {
  for (const { label } of PF2E_DAMAGE_TYPES) {
    for (const [language, entries] of Object.entries(catalogs)) {
      assert.ok(entries[label]?.trim(), `${language}: ${label}`);
    }
  }
});

test("damage in parts: each part's dice and flat numbers keep their own type", () => {
  const dice = sequence([6, 2, 4]);
  const result = rollSheetParts(
    [
      { formula: parseSheetFormula("2d8+4"), damageType: "slashing" },
      { formula: parseSheetFormula("1d6", { part: true }), damageType: "fire" },
      { formula: parseSheetFormula("1", { part: true }), damageType: "" },
    ],
    "pf2e",
    dice.rollDie,
  );
  assert.deepEqual(dice.draws, [8, 8, 6]);
  assert.equal(result.total, 17);
  assert.equal(result.formula, "2d8 + d6 + 4 + 1");
  assert.equal(result.breakdown, "d8: 6 [Tagliente] + d8: 2 [Tagliente] + d6: 4 [Fuoco] + 4 [Tagliente] + 1");
  assert.equal(result.details.system, "pf2e");
  assert.deepEqual(result.details.bonuses, [
    { value: 4, temporary: false, damage_type: "slashing" },
    { value: 1, temporary: false, damage_type: "" },
  ]);
  // A part can be a flat number; a whole roll can't.
  assert.deepEqual(parseSheetFormula("2", { part: true }), { dice: [], bonuses: [2] });
  assert.equal(parseSheetFormula("2"), null);
  assert.equal(parseSheetFormula("0", { part: true }), null);
});

test("critical damage can mix doubled dice and signed modifiers with normal dice of the same type", () => {
  const dice = sequence([6, 5]);
  const result = rollSheetParts([
    { formula: parseSheetFormula("d6"), damageType: "fire" },
    { formula: parseSheetFormula("-2", { part: true }), damageType: "fire", multiplier: 2 },
    { formula: parseSheetFormula("d6+1"), damageType: "fire", multiplier: 2 },
    { formula: parseSheetFormula("3", { part: true }), damageType: "spirit", multiplier: 2 },
    { formula: parseSheetFormula("-1", { part: true }), damageType: "" },
  ], "pf2e", dice.rollDie);
  assert.deepEqual(dice.draws, [6, 6]);
  assert.equal(result.formula, "d6 + (− 2) × 2 + (d6 + 1) × 2 + (3) × 2 − 1");
  assert.equal(result.breakdown, "d6: 6 + d6: 5 × 2 − 2 × 2 + 1 × 2 = 14 [Fuoco] · (3) × 2 = 6 [Spirituale] · −1");
  assert.equal(result.total, 19);
  const rows = damageRollBreakdownLines(result.details, label => label, "it");
  assert.deepEqual(rows.map(({ type, subtotal }) => [type, subtotal]), [["fire", 14], ["spirit", 6], ["", -1]]);
  assert.equal(rows.reduce((sum, row) => sum + row.subtotal, 0), result.total);
});

test("the server die is fair-shaped and within range", () => {
  const seen = new Set();
  for (let index = 0; index < 2000; index += 1) {
    const value = secureRollDie(6);
    assert.ok(Number.isInteger(value) && value >= 1 && value <= 6);
    seen.add(value);
  }
  assert.equal(seen.size, 6);
  for (let index = 0; index < 200; index += 1) {
    const value = secureRollDie(10_000);
    assert.ok(value >= 1 && value <= 10_000);
  }
});
