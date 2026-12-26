import { useEffect, useRef, type CSSProperties } from "react";
import { t, getLanguage, uiLocale } from "@/lib/i18n/store";
import { localizeRollBreakdown } from "@/lib/i18n/rolls";
import { damageRollBreakdownLines } from "@/lib/vers/damage-types";
import { macroRollComparisonSummary } from "@/lib/vers/macro-roll";
import type { DiceRollLogEntry, SheetVitals, Token } from "@/lib/vers/types";
import { Portrait, TableIcon } from "./Ornaments";

function healthPercent(hp: number, max: number) {
  return Math.min(100, Math.max(0, (100 * hp) / max));
}

export function TokenLabel({
  token,
  showStats,
}: {
  token: Token;
  showStats: boolean;
}) {
  return (
    <>
      <span className="v-token-name" aria-hidden="true">
        {token.name}
      </span>
      {showStats &&
        token.hp_current !== null &&
        token.hp_max !== null &&
        token.hp_max > 0 && (
          <svg viewBox="0 0 100 100" className="v-token-hp" aria-hidden="true">
            <circle
              cx="50"
              cy="50"
              r="46.8"
              pathLength="100"
              strokeDasharray={`${healthPercent(token.hp_current, token.hp_max)} 100`}
            />
          </svg>
        )}
    </>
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
          onClick={macros.open}
          title={t("Macro di {p0}", { p0: macros.name })}
        >
          <TableIcon name="dice" size={17} />
          {t("Macro")}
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

// The card and history must agree about the chosen dice, temporary bonuses and subtotals.
export function RollBreakdown({ entry }: { entry: DiceRollLogEntry }) {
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
                {part.temporary && <sup>{t("BT")}</sup>}
              </span>
            ))}
          </span>
          <b className="subtotal">= {line.subtotal}</b>
        </span>
      ))}
    </code>
  );
}

interface RollCardProps {
  entry?: DiceRollLogEntry;
  portrait?: string | null;
  showName: boolean;
  color?: string;
  expanded: boolean;
  onOpen: () => void;
}

export function RollCard({
  entry,
  portrait,
  showName,
  color,
  expanded,
  onOpen,
}: RollCardProps) {
  const actor =
    entry?.roll_kind === "quick_die" ? entry.roller_name : entry?.actor_name;
  const detailed = entry && (
    hasDamage(entry) ||
    entry.details?.comparison ||
    (entry.details?.dice?.length ?? 0) > 1 ||
    (entry.details?.bonuses?.length ?? 0) > 1
  );
  const card = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // Keep keyboard focus, but never inherit a previous, exceptionally long roll's scroll.
    if (card.current) card.current.scrollTop = 0;
  }, [entry?.id]);
  return (
    <aside
      className="v-history"
      data-detailed={!!detailed || undefined}
      style={{ "--who": color } as CSSProperties}
    >
      <button
        ref={card}
        type="button"
        data-open="rolls"
        className="v-latest"
        onClick={onOpen}
        aria-expanded={expanded}
        title={t("Apri la cronaca dei tiri")}
      >
        <span className="v-chronicle-head">
          <TableIcon name="scroll" size={17} />
          {t("Cronaca")}
          <TableIcon name="right" size={14} />
        </span>
        {entry ? (
          <span
            className="v-record"
            key={entry.id}
            title={localizeRollBreakdown(`${entry.formula} · ${entry.breakdown}`, getLanguage())}
          >
            <span className="v-head">
              {portrait ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={portrait} alt="" draggable={false} />
              ) : (
                actor?.slice(0, 1)
              )}
            </span>
            <span className="v-meta">
              <span>
                <em>{actor}</em>
                {showName && <> · {entry.roll_name}</>}
              </span>
              {!detailed && (
                <small>{localizeRollBreakdown(entry.breakdown || entry.formula, getLanguage())}</small>
              )}
            </span>
            <b>{entry.total}</b>
          </span>
        ) : (
          <span className="v-no-rolls">{t("Nessun tiro registrato")}</span>
        )}
        {detailed && <RollBreakdown entry={entry} />}
      </button>
    </aside>
  );
}
