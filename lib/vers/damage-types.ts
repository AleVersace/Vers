import type {
  DamageType,
  DiceRollLogEntry,
  Pf2eDamageType,
  RollDamageTypeValue,
  RollSystem,
} from "./types";

// Canonical damage types. The value is stored in macros and roll details; the
// Italian label is the canonical display text that the UI translates.
// Vers's own types are D&D 5e's: macros and the table's dice use these.
export const DAMAGE_TYPES: ReadonlyArray<{
  value: DamageType;
  label: string;
  aliases: string;
}> = [
  { value: "acid", label: "Acido", aliases: "acid" },
  {
    value: "bludgeoning",
    label: "Contundente",
    aliases: "bludgeoning contundenti",
  },
  { value: "cold", label: "Freddo", aliases: "cold gelo" },
  { value: "fire", label: "Fuoco", aliases: "fire" },
  { value: "force", label: "Forza", aliases: "force" },
  {
    value: "lightning",
    label: "Fulmine",
    aliases: "lightning elettrico elettricita elettricità",
  },
  { value: "necrotic", label: "Necrotico", aliases: "necrotic" },
  {
    value: "piercing",
    label: "Perforante",
    aliases: "piercing perforanti",
  },
  { value: "poison", label: "Veleno", aliases: "poison velenoso" },
  { value: "psychic", label: "Psichico", aliases: "psychic" },
  { value: "radiant", label: "Radiante", aliases: "radiant" },
  {
    value: "slashing",
    label: "Tagliente",
    aliases: "slashing taglienti",
  },
  { value: "thunder", label: "Tuono", aliases: "thunder sonoro" },
];

// Pathfinder 2e's damage types (remaster names), for rolls that a connected
// Pathfinder sheet sends. They stay Pathfinder's in the log: Vers doesn't turn
// electricity into lightning or mental into psychic.
export const PF2E_DAMAGE_TYPES: ReadonlyArray<{
  value: Pf2eDamageType;
  label: string;
}> = [
  { value: "acid", label: "Acido" },
  { value: "bleed", label: "Sanguinamento" },
  { value: "bludgeoning", label: "Contundente" },
  { value: "cold", label: "Freddo" },
  { value: "electricity", label: "Elettricità" },
  { value: "fire", label: "Fuoco" },
  { value: "force", label: "Forza" },
  { value: "mental", label: "Mentale" },
  { value: "piercing", label: "Perforante" },
  { value: "poison", label: "Veleno" },
  { value: "precision", label: "Precisione" },
  { value: "slashing", label: "Tagliente" },
  { value: "sonic", label: "Sonoro" },
  { value: "spirit", label: "Spirituale" },
  { value: "vitality", label: "Vitale" },
  { value: "void", label: "Vuoto" },
];

/** The damage types of a roll's system; anything but "pf2e" is Vers's own. */
export const damageTypesOf = (
  system: RollSystem | undefined,
): ReadonlyArray<{ value: RollDamageTypeValue; label: string }> =>
  system === "pf2e" ? PF2E_DAMAGE_TYPES : DAMAGE_TYPES;

/** The canonical label of a damage type in a roll of that system; "" if none. */
export const rollDamageTypeLabel = (
  value: string,
  system: RollSystem | undefined,
) => damageTypesOf(system).find((type) => type.value === value)?.label ?? "";

/** The log and sheet API share the same arithmetic, including mixed
 * normal and doubled contributions to a single damage type. */
export function damageRollGroups(details: DiceRollLogEntry["details"]) {
  const items = [
    ...(details.dice ?? []).map((die, index) => ({
      key: `die-${index}`, type: die.damage_type, temporary: die.temporary,
      value: die.result, sides: die.sides, multiplier: die.multiplier,
    })),
    ...(details.bonuses ?? []).map((bonus, index) => ({
      key: `bonus-${index}`, type: bonus.damage_type, temporary: bonus.temporary,
      value: bonus.value, sides: null, multiplier: bonus.multiplier,
    })),
  ];
  const groups = new Map<string, typeof items>();
  for (const item of items) {
    const type = item.type || "";
    const group = groups.get(type);
    if (group) group.push(item);
    else groups.set(type, [item]);
  }
  return Array.from(groups, ([type, parts]) => ({
    type,
    parts,
    doubled: parts.every((item) => item.multiplier === 2),
    subtotal: parts.reduce((sum, item) => sum + item.value * (item.multiplier === 2 ? 2 : 1), 0),
  }));
}

/** Preserve every die, signed modifier and temporary source in a single row per type. */
export function damageRollBreakdownLines(
  details: DiceRollLogEntry["details"],
  translate: (label: string) => string,
  locale: string,
) {
  return damageRollGroups(details).map((group) => ({
    ...group,
    label: translate(rollDamageTypeLabel(group.type, details.system) || "Nessun tipo"),
  })).sort((a, b) => {
    if (!a.type || !b.type) return Number(!!b.type) - Number(!!a.type);
    return a.label.localeCompare(b.label, locale);
  });
}
