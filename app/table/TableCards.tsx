import type { CSSProperties } from "react";
import { t, getLanguage, uiLocale } from "@/lib/i18n/store";
import { localizeRollBreakdown } from "@/lib/i18n/rolls";
import { damageRollBreakdownLines } from "@/lib/vers/damage-types";
import { macroRollComparisonSummary } from "@/lib/vers/macro-roll";
import type { DiceRollLogEntry, SheetVitals, Token } from "@/lib/vers/types";
import { Portrait, TableIcon } from "./Ornaments";

function healthPercent(hp: number, max: number) {
  return Math.min(100, Math.max(0, (100 * hp) / max));
}

export function TokenHealthRing({
  token,
  showStats,
}: {
  token: Token;
  showStats: boolean;
}) {
  if (!showStats || token.hp_current == null || token.hp_max == null || token.hp_max <= 0) return null;
  return (
    <svg viewBox="0 0 100 100" className="v-token-hp" aria-hidden="true">
      <circle
        cx="50"
        cy="50"
        r="46.8"
        pathLength="100"
        strokeDasharray={`${healthPercent(token.hp_current, token.hp_max)} 100`}
      />
    </svg>
  );
}

interface CharacterCardProps {
  token: Token | null;
  showStats: boolean;
  sheetVitals?: SheetVitals | null;
  onOpen: () => void;
  macros?: { name: string; open: () => void };
}

export function CharacterCard({
  token,
  showStats,
  sheetVitals,
  onOpen,
  macros,
}: CharacterCardProps) {
  const title = token ? t("Token") : t("Personaggi");
  const stats = showStats && token ? token : null;
  const sheet = stats ? sheetVitals : null;
  // A local zero (especially at 0 HP) is a real override, never a missing value.
  const hp = stats?.hp_current ?? sheet?.hp_current;
  const max = stats?.hp_max ?? sheet?.hp_max;
  const temp = stats?.temp_hp ?? sheet?.temp_hp;
  const armor = stats?.armor_class ?? sheet?.armor_class;
  const hasHealth = hp != null || max != null || !!temp;
  return (
    <div className="v-party">
      <button
        type="button"
        className="v-hero"
        data-name-only={(!hasHealth && armor == null) || undefined}
        onClick={onOpen}
        title={token ? `${title} · ${token.name}` : title}
      >
        <Portrait
          large
          active={!!token}
          src={token?.imageUrl}
          initials={token?.initials || token?.name.slice(0, 1) || "V"}
        />
        <span className="v-stat">
          <strong>{token?.name || title}</strong>
          {hasHealth && (
            <span className="v-life">
              <span>
                <TableIcon name="heart" size={15} />
                {hp != null && <b>{hp}</b>}
                {max != null && (hp != null ? ` / ${max}` : `${t("HP MAX")} ${max}`)}
                {!!temp && <i> +{temp}</i>}
              </span>
              {hp != null && max != null && max > 0 && (
                <span className="v-gauge">
                  <i style={{ width: `${healthPercent(hp, max)}%` }} />
                </span>
              )}
            </span>
          )}
        </span>
        {armor != null && (
          <span className="v-armor" title={t("Classe armatura")}>
            <svg viewBox="0 0 38 40" fill="none" aria-hidden="true">
              <path
                d="M19 1 Q26 6 36 6C36 22 33 32 19 39C5 32 2 22 2 6Q11 6 19 1Z"
                fill="#14111b"
                stroke="#c6aebe"
                strokeWidth="1.1"
              />
              <path
                d="M19 4 Q26 8 33 8C33 20 30 30 19 36C8 30 5 20 5 8Q12 8 19 4Z"
                stroke="#c6aebe"
                strokeWidth=".7"
              />
            </svg>
            {armor}
          </span>
        )}
      </button>
      {macros && (
        <button
          type="button"
          className="v-summon"
          aria-label={t("Macro di {p0}", { p0: macros.name })}
          onClick={macros.open}
          title={t("Macro di {p0}", { p0: macros.name })}
        >
          <TableIcon name="dice" size={17} />
          <span>{t("Macro")}</span>
        </button>
      )}
    </div>
  );
}

function hasDamage(entry: DiceRollLogEntry) {
  return entry.roll_kind === "macro" && (
    entry.details?.dice?.some((die) => die.damage_type) ||
    entry.details?.bonuses?.some((bonus) => bonus.damage_type)
  );
}

function RollBreakdown({ entry }: { entry: DiceRollLogEntry }) {
  if (!hasDamage(entry)) {
    return <code>{localizeRollBreakdown(entry.breakdown, getLanguage())}</code>;
  }
  return (
    <code className="dice-roll-log-breakdown-lines">
      {entry.details.comparison && (
        <span className="dice-roll-comparison">
          {localizeRollBreakdown(macroRollComparisonSummary(entry.details.comparison), getLanguage())}
        </span>
      )}
      {damageRollBreakdownLines(entry.details, t, uiLocale()).map((line) => (
        <span key={line.type} className="v-damage-row">
          <span className="v-damage-type">{line.label}</span>
          <span className="v-damage-parts">
            {line.parts.map((part) => (
              <span key={part.key}>
                {part.sides != null ? (
                  <><small>{t("d")}{part.sides}→</small>{part.value}</>
                ) : part.value >= 0 ? `+${part.value}` : `−${Math.abs(part.value)}`}
                {!line.doubled && part.multiplier === 2 && "×2"}
                {part.temporary && <sup>{t("BT")}</sup>}
              </span>
            ))}
          </span>
          <b className="subtotal">
            {line.doubled && `${line.subtotal / 2} × 2 `}= {line.subtotal}
          </b>
        </span>
      ))}
    </code>
  );
}

export function RollLogEntry({
  entry,
  showMacroName,
  color,
}: {
  entry: DiceRollLogEntry;
  showMacroName: boolean;
  color: string;
}) {
  const title =
    entry.roll_kind === "quick_die"
      ? entry.roller_name
      : showMacroName
        ? entry.roll_name
        : entry.actor_name;
  const subtitle =
    entry.roll_kind === "macro" && showMacroName ? entry.actor_name : null;

  return (
    <article
      className={`dice-roll-log-entry ${subtitle ? "" : "without-actor"}`}
      style={{ "--roller-color": color } as CSSProperties}
    >
      <strong className="dice-roll-log-name" title={title}>
        {entry.details?.comparison
          ? `${entry.details.comparison.mode.toUpperCase()} · ${title}`
          : title}
      </strong>
      {subtitle && <span className="dice-roll-log-actor">{subtitle}</span>}
      <output>{entry.total}</output>
      <RollBreakdown entry={entry} />
    </article>
  );
}
