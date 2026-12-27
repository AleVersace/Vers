import { useEffect, useRef, useState, type ReactNode } from "react";
import { t } from "@/lib/i18n/store";
import { watchHeaderIdle, type TablePanelId } from "@/lib/vers/table-hud";
import { animateTurn, isNewTurn, type TurnPosition } from "@/lib/vers/turn-transition";
import type { InitiativeEntry, InitiativeState, Token } from "@/lib/vers/types";
import { Portrait, TableIcon } from "./Ornaments";

interface TurnOrderProps {
  entries: InitiativeEntry[];
  tokens: Token[];
  state: InitiativeState;
  dead: Set<string>;
  canAdvance: boolean;
  hudHidden: boolean;
  onAdvance?: () => void;
  onSelect: (token: Token) => void;
  onOpen: () => void;
}

export function TurnOrder({
  entries,
  tokens,
  state,
  dead,
  canAdvance,
  hudHidden,
  onAdvance,
  onSelect,
  onOpen,
}: TurnOrderProps) {
  const lineup = useRef<HTMLDivElement>(null);
  const currentId = state.current_entry_id;
  const activeIndex = entries.findIndex((entry) => entry.id === currentId);
  useEffect(() => {
    const rail = lineup.current;
    const turn = rail?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!rail || !turn) return;
    const bounds = rail.getBoundingClientRect();
    const card = turn.getBoundingClientRect();
    if (card.left < bounds.left || card.right > bounds.right) {
      rail.scrollLeft +=
        card.left - bounds.left - (rail.clientWidth - card.width) / 2;
    }
  }, [activeIndex, currentId, entries.length]);

  const previous = useRef<TurnPosition | null>(null);
  const { scene_id: sceneId, round } = state;
  useEffect(() => {
    const from = previous.current;
    const next = { scene_id: sceneId, round, current_entry_id: currentId };
    previous.current = next;
    if (hudHidden || !lineup.current || !from || !isNewTurn(from, next)) return;
    return animateTurn(lineup.current, from, next);
  }, [currentId, sceneId, round, hudHidden]);

  return (
    <nav className="v-turns" aria-label={t("Iniziativa")}>
      <button
        type="button"
        className="v-round"
        data-open="initiative"
        onClick={onOpen}
        title={t("Iniziativa")}
      >
        <small>{t("Round")}</small>
        <strong>{state.round}</strong>
      </button>
      <div className="v-lineup" ref={lineup}>
        {entries.map((entry) => {
          const token = tokens.find(
            (candidate) => candidate.id === entry.token_id,
          );
          if (!token && entry.token_id) return null;
          const name = token?.name || entry.group_name || t("Gruppo");
          const active = entry.id === currentId;
          return (
            <button
              type="button"
              key={entry.id}
              className={`v-turn ${dead.has(entry.id) ? "fallen" : ""}`}
              data-turn-entry={entry.id}
              aria-current={active}
              onClick={() => (token ? onSelect(token) : onOpen())}
              title={`${name} · ${t("Iniziativa")} ${entry.initiative ?? "—"}`}
            >
              <Portrait
                src={token?.imageUrl}
                initials={token?.initials || name.slice(0, 1)}
                active={active}
              />
              <i>{entry.initiative ?? "–"}</i>
              <span className="v-turn-name">{name}</span>
            </button>
          );
        })}
        {entries.length === 0 && (
          <button type="button" className="v-turn-empty" onClick={onOpen}>
            {t("Iniziativa")}
          </button>
        )}
      </div>
      {onAdvance && (
        <button
          type="button"
          className="v-advance"
          title={t("Prossimo turno")}
          aria-label={t("Prossimo turno")}
          disabled={!canAdvance}
          onClick={onAdvance}
        >
          <small>{t("Avanti")}</small>
          <svg
            width="55"
            height="17"
            viewBox="0 0 55 17"
            fill="none"
            stroke="currentColor"
            aria-hidden="true"
          >
            <path d="M3 8.5H51L33 2l6 6.5-6 6.5 18-6.5M14 4l5 4.5-5 4.5m6-9 5 4.5-5 4.5" />
          </svg>
        </button>
      )}
      <canvas className="v-turn-thread" width={1} height={1} aria-hidden="true" />
    </nav>
  );
}

interface TableHeaderProps {
  appearanceOpen: boolean;
  campaign: string;
  scene?: string;
  master: boolean;
  connection: string;
  onBack: () => void;
  onOpen: (panel: TablePanelId) => void;
  libraryOpen: boolean;
  onLibrary: () => void;
  onPanels: () => void;
  panelsOpen: boolean;
  turns: ReactNode;
  turnKey?: string;
  hudHidden: boolean;
  zoomControls: ReactNode;
  floatingTabs?: ReactNode;
  children: ReactNode;
}

export function TableHeader({
  appearanceOpen,
  campaign,
  scene,
  master,
  connection,
  onBack,
  onOpen,
  libraryOpen,
  onLibrary,
  onPanels,
  panelsOpen,
  turns,
  turnKey,
  hudHidden,
  zoomControls,
  floatingTabs,
  children,
}: TableHeaderProps) {
  const [settings, setSettings] = useState(false);
  const header = useRef<HTMLElement>(null);
  const pinned = settings || appearanceOpen || !!floatingTabs || hudHidden;
  // A new turn or a restored HUD should be visible before the next fade.
  useEffect(() => {
    if (!pinned && header.current) return watchHeaderIdle(header.current);
  }, [pinned, turnKey]);
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!settings) return;
    const outside = (e: Event) => {
      if (e.target instanceof Node && !menu.current?.contains(e.target))
        setSettings(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (
        e.key !== "Escape" ||
        e.defaultPrevented ||
        menu.current?.querySelector(".account-dropdown")
      )
        return;
      e.preventDefault();
      setSettings(false);
      trigger.current?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [settings]);

  return (
    <header className="table-topbar" ref={header}>
      <div className="v-banner">
        <button
          type="button"
          className="v-logo"
          title={t("Le tue campagne")}
          aria-label={t("Le tue campagne")}
          onClick={onBack}
        />
        <button
          type="button"
          className="v-location"
          title={scene ?? campaign}
          onClick={() => onOpen(master ? "scenes-list" : "characters-list")}
        >
          <small>{campaign}</small>
          <strong>
            <span>{scene ?? t("Nessuna scena")}</span>
            {master && <TableIcon name="down" size={16} />}
          </strong>
        </button>
        <button
          type="button"
          className="v-library"
          onClick={onLibrary}
          aria-expanded={libraryOpen}
          title={
            master
              ? t("Asset, mappe, NPC e personaggi")
              : t("I tuoi personaggi")
          }
        >
          <TableIcon name={master ? "book" : "people"} size={20} />
          <span>{master ? t("Libreria") : t("Personaggi")}</span>
        </button>
      </div>
      {floatingTabs}
      {turns}
      {zoomControls}
      <div className="v-tools" ref={menu}>
        <button
          ref={trigger}
          type="button"
          className="v-role"
          aria-expanded={settings}
          onClick={() => setSettings(!settings)}
          title={t("Vista e impostazioni")}
        >
          <i className={connection} />
          {master ? t("Master") : t("Giocatore")}
          <TableIcon name="down" size={14} />
        </button>
        <div className="v-preferences" hidden={!settings}>
          <strong>{t("Tavolo")}</strong>
          {children}
          <div className="v-preference-links">
            <button
              type="button"
              className="v-detail"
              onClick={() => {
                setSettings(false);
                onOpen("token");
              }}
            >
              <TableIcon name="token" size={17} />
              {t("Token")}
            </button>
            <button
              type="button"
              data-open="initiative"
              onClick={() => {
                setSettings(false);
                onOpen("initiative");
              }}
            >
              <TableIcon name="helm" size={17} />
              {t("Iniziativa")}
            </button>
            <button
              type="button"
              data-open="rolls"
              onClick={() => {
                setSettings(false);
                onOpen("rolls");
              }}
            >
              <TableIcon name="scroll" size={17} />
              {t("Rolls")}
            </button>
            <button
              type="button"
              className="v-open-side"
              aria-expanded={panelsOpen}
              onClick={() => {
                setSettings(false);
                onPanels();
              }}
            >
              <TableIcon name="panel" size={17} />
              {t("Pannelli laterali")}
            </button>
          </div>
          <small className="v-shortcut">
            <kbd>H</kbd>
            {t("Mostra o nascondi l’HUD")}
          </small>
        </div>
      </div>
    </header>
  );
}
