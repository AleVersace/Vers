import { t } from "@/lib/i18n/store";
import { LIBRARY_PANELS, type TablePanelId } from "@/lib/vers/table-hud";
import { CloseMark, TableIcon } from "./Ornaments";

const tabs = {
  "asset-library": ["Asset", "chest", "Asset della campagna"],
  scene: ["Mappe", "map", "Mappa e griglia"],
  "campaign-assets": ["NPC", "helm", "NPC della campagna"],
  "characters-list": ["Personaggi", "people", "I tuoi personaggi"],
} as const;

export function LibraryTabs({
  active,
  onSelect,
}: {
  active: TablePanelId;
  onSelect: (id: TablePanelId) => void;
}) {
  return (
    <nav className="v-pages" aria-label={t("Libreria")}>
      {LIBRARY_PANELS.map((id) => {
        const [label, icon, title] = tabs[id];
        return (
          <button
            key={id}
            type="button"
            data-open={id}
            aria-pressed={active === id}
            onClick={() => onSelect(id)}
            title={t(title)}
          >
            <TableIcon name={icon} size={16} />
            {t(label)}
          </button>
        );
      })}
    </nav>
  );
}

export function RailHeading({
  side,
  single,
  onClose,
}: {
  side: "left" | "right";
  single: boolean;
  onClose: () => void;
}) {
  const title =
    side === "left"
      ? t("Chiudi pannello laterale")
      : t("Chiudi pannello dettagli");
  return (
    <div className={single ? "v-rail-close" : "v-rail-strip"}>
      {!single && (
        <span>{side === "left" ? t("Libreria") : t("Dettagli")}</span>
      )}
      <button
        type="button"
        className={`${side}-collapse rail-dismiss`}
        aria-label={title}
        title={title}
        onClick={onClose}
      >
        <CloseMark />
      </button>
    </div>
  );
}
