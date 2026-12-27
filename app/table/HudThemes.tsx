"use client";

import { memo, useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import { t } from "@/lib/i18n/store";
import { versIcon } from "@/lib/vers/vers-icon";
import {
  DEFAULT_HUD_THEME,
  HUD_THEME_IDS,
  HUD_THEMES,
  paletteChannels,
  type HudThemeId,
} from "@/lib/vers/hud-themes";
import { CloseMark, TableIcon } from "./Ornaments";

export function hudPaint(theme: HudThemeId) {
  const [ink, base, raised, enamel, accent, edge, metal, light, pearl] = HUD_THEMES[theme].palette;
  return {
    "--hud-ink": ink,
    "--hud-base": base,
    "--hud-raised": raised,
    "--hud-enamel": enamel,
    "--hud-accent": accent,
    "--hud-edge": edge,
    "--hud-metal": metal,
    "--hud-light": light,
    "--hud-pearl": pearl,
    "--hud-finish": theme === DEFAULT_HUD_THEME ? "none" : `url("#vers-metal-${theme}")`,
  } as CSSProperties;
}

// Re-light just the decorative artwork. A filter on the table itself would
// also recolor portraits, fog, damage types and player-supplied maps.
export const HudMetal = memo(function HudMetal({ theme }: { theme: HudThemeId }) {
  useEffect(() => {
    // Keep Next's static icons for first paint, bookmarks and unsupported browsers.
    if (theme === DEFAULT_HUD_THEME) return;
    const icon = document.createElement("link");
    icon.rel = "icon";
    icon.type = "image/svg+xml";
    icon.sizes.add("any");
    icon.href = `data:image/svg+xml,${encodeURIComponent(versIcon(theme))}`;
    document.head.append(icon);
    return () => icon.remove();
  }, [theme]);

  if (theme === DEFAULT_HUD_THEME) return null;
  const [red, green, blue] = paletteChannels(HUD_THEMES[theme].palette);
  return (
    <svg className="v-hud-paint" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <filter id={`vers-metal-${theme}`} colorInterpolationFilters="sRGB">
          <feColorMatrix
            type="matrix"
            values=".299 .587 .114 0 0
                    .299 .587 .114 0 0
                    .299 .587 .114 0 0
                    0 0 0 1 0"
          />
          <feComponentTransfer>
            <feFuncR type="table" tableValues={red} />
            <feFuncG type="table" tableValues={green} />
            <feFuncB type="table" tableValues={blue} />
          </feComponentTransfer>
        </filter>
      </defs>
    </svg>
  );
});

function Emblem({ theme }: { theme: HudThemeId }) {
  return (
    <svg className="v-emblem" viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
      <path d={HUD_THEMES[theme].emblem} />
    </svg>
  );
}

export function HudThemeButton({ theme, onOpen }: { theme: HudThemeId | null; onOpen: () => void }) {
  return (
    <button
      className="v-theme-open"
      type="button"
      disabled={!theme}
      onClick={onOpen}
      aria-haspopup="dialog"
    >
      <Emblem theme={theme ?? DEFAULT_HUD_THEME} />
      <span>{t("Aspetto HUD")}</span>
      <small>{theme ? t(HUD_THEMES[theme].name) : "…"}</small>
      <TableIcon name="right" size={15} />
    </button>
  );
}

interface HudThemePickerProps {
  saved: HudThemeId;
  preview: HudThemeId;
  onPreview: (theme: HudThemeId) => void;
  onCancel: () => void;
  onApply: () => void;
}

export function HudThemePicker({ saved, preview, onPreview, onCancel, onApply }: HudThemePickerProps) {
  const panel = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const table = panel.current?.closest(".vers-shell");
    panel.current?.querySelector<HTMLInputElement>("input:checked")?.focus();
    return () => {
      // The settings menu closes when the dialog receives focus. Return to its
      // trigger, unless focus has already moved to another control.
      requestAnimationFrame(() => {
        if (!table?.isConnected || document.activeElement !== document.body) return;
        const trigger =
          table.querySelector<HTMLButtonElement>(".profile-page .v-theme-open") ??
          table.querySelector<HTMLButtonElement>(".v-role");
        trigger?.focus({ preventScroll: true });
      });
    };
  }, []);

  useEffect(() => {
    const outside = (event: Event) => {
      if (event.target instanceof Node && !panel.current?.contains(event.target)) onCancel();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      onCancel();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [onCancel]);

  return (
    <section
      className="v-theme-picker"
      ref={panel}
      role="dialog"
      aria-labelledby="hud-appearance-title"
      aria-describedby="hud-appearance-hint"
    >
      <div className="v-theme-heading">
        <h2 id="hud-appearance-title">{t("Aspetto HUD")}</h2>
        <button type="button" aria-label={t("Chiudi")} onClick={onCancel}>
          <CloseMark />
        </button>
        <p id="hud-appearance-hint">{t("Solo per il tuo profilo")}</p>
      </div>
      <div className="v-theme-options" role="radiogroup" aria-labelledby="hud-appearance-title">
        {HUD_THEME_IDS.map((id) => (
          <label key={id} style={hudPaint(id)} data-finish={HUD_THEMES[id].finish}>
            <input
              type="radio"
              name="hud-theme"
              value={id}
              checked={id === preview}
              onChange={() => onPreview(id)}
            />
            <Emblem theme={id} />
            <span>{t(HUD_THEMES[id].name)}</span>
            <svg
              className="v-theme-check"
              width="15"
              height="15"
              viewBox="0 0 16 16"
              aria-hidden="true"
            >
              <path d="M2.5 8.5 6 12 13.5 4" fill="none" stroke="currentColor" strokeWidth="1.8" />
            </svg>
          </label>
        ))}
      </div>
      <div className="v-theme-actions">
        <button type="button" onClick={onCancel}>
          {t("Annulla")}
        </button>
        <button type="button" disabled={saved === preview} onClick={onApply}>
          {t("Salva aspetto")}
        </button>
      </div>
    </section>
  );
}
