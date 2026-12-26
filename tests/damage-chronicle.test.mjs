import assert from "node:assert/strict";
import test from "node:test";
import { damageRollBreakdownLines } from "../lib/vers/damage-types.ts";
import { rollMacroDice } from "../lib/vers/macro-roll.ts";

test("Eclissi dei sette sigilli keeps 11 dice, 5 modifiers and all 7 subtotals", () => {
  const macro = {
    is_damage_macro: true,
    dice_sides: [6, 6, 10, 6, 8, 12, 8, 4, 4],
    dice_damage_types: ["slashing", "slashing", "fire", "fire", "cold", "lightning", "radiant", "necrotic", "necrotic"],
    bonuses: [4, 2, -1, 1],
    bonus_damage_types: ["slashing", "fire", "lightning", "radiant"],
    temporary_dice_sides: [6, 4],
    temporary_dice_damage_types: ["thunder", "radiant"],
    temporary_bonuses: [2],
    temporary_bonus_damage_types: ["thunder"],
  };
  const { baseRolls, temporaryRolls, total } = rollMacroDice(macro, "normal", (sides) => sides);
  const details = {
    dice: [...baseRolls, ...temporaryRolls].map(({ sides, result, damageType }, index) => ({
      sides, result, damage_type: damageType, temporary: index >= baseRolls.length,
    })),
    bonuses: [...macro.bonuses, ...macro.temporary_bonuses].map((value, index) => ({
      value, damage_type: [...macro.bonus_damage_types, ...macro.temporary_bonus_damage_types][index],
      temporary: index >= macro.bonuses.length,
    })),
  };
  const rows = damageRollBreakdownLines(details, (label) => label, "it");
  assert.deepEqual(rows.map(({ label, subtotal }) => [label, subtotal]), [
    ["Freddo", 8], ["Fulmine", 11], ["Fuoco", 18], ["Necrotico", 8],
    ["Radiante", 13], ["Tagliente", 16], ["Tuono", 8],
  ]);
  assert.equal(rows.reduce((sum, row) => sum + row.subtotal, 0), total);
  const parts = rows.flatMap((row) => row.parts);
  assert.equal(parts.length, 16);
  assert.deepEqual(parts.filter((part) => part.temporary).map((part) => part.value), [4, 6, 2]);
  assert.deepEqual(rows[1].parts.map((part) => part.value), [12, -1]);
});

test("PF2e labels follow the sheet system, localized sort order and untyped modifiers go last", () => {
  const rows = damageRollBreakdownLines({
    system: "pf2e",
    dice: [{ sides: 8, result: 3, temporary: false, damage_type: "electricity" }],
    bonuses: [{ value: -2, damage_type: "" }, { value: 4, damage_type: "bleed" }],
  }, (label) => ({ Elettricità: "Electricity", Sanguinamento: "Bleed", "Nessun tipo": "No type" })[label], "en");
  assert.deepEqual(rows.map(({ label, subtotal }) => [label, subtotal]), [
    ["Bleed", 4], ["Electricity", 3], ["No type", -2],
  ]);
});
