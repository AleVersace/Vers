import { useSyncExternalStore, type ReactNode } from "react";
import { t } from "@/lib/i18n/store";
import { DEFAULT_HUD_THEME, HUD_THEMES, readLoginTheme, type HudThemeId } from "@/lib/vers/hud-themes";
import { LanguageToggle } from "./LanguageToggle";
import { SourceLink } from "./SourceLink";
import { HudMetal, hudPaint } from "./table/HudThemes";

function watchLoginTheme(refresh: () => void) {
  window.addEventListener("storage", refresh);
  return () => window.removeEventListener("storage", refresh);
}

export function GateShell({
  theme: profile,
  children,
}: {
  theme: HudThemeId | null;
  children: ReactNode;
}) {
  const remembered = useSyncExternalStore(watchLoginTheme, readLoginTheme, () => null);
  const theme = profile ?? remembered ?? DEFAULT_HUD_THEME;
  return (
    <main
      className="gate-shell cattedrale"
      data-starting={profile === null && remembered === null ? "" : undefined}
      data-hud-theme={theme === DEFAULT_HUD_THEME ? undefined : theme}
      data-finish={HUD_THEMES[theme].finish}
      style={hudPaint(theme)}
    >
      <HudMetal theme={theme} />
      <header className="gate-heading">
        <div className="gate-brand">
          <strong>Vers</strong>
          <small>{t("Il tavolo delle tue avventure")}</small>
        </div>
        <LanguageToggle />
      </header>
      <section className="gate-panel">{children}</section>
      <footer className="gate-utilities">
        <SourceLink />
      </footer>
    </main>
  );
}

// The same dial surrounds the sign-in seal and marks the loading states.
export function GateSeal() {
  return (
    <div className="gate-seal" aria-hidden="true">
      <svg viewBox="-100 -100 200 200" fill="none" stroke="currentColor">
        <circle r="77" opacity=".52" />
        <circle r="73" pathLength="80" strokeDasharray=".17 .83" strokeWidth="4" />
        <circle r="69" opacity=".7" />
        <circle r="61" strokeWidth=".55" />
        {[0, 90, 180, 270].map((angle) => (
          <g key={angle} transform={`rotate(${angle})`}>
            <path d="M-14 -73 0 -89 14 -73M-12 -69Q-5 -73 0 -84Q5 -73 12 -69" />
            <path d="M0 -97 4 -78 0 -65 -4 -78Z" fill="currentColor" />
            <path d="M29 -51 52 -52 51 -29Q43 -43 29 -51Z" strokeWidth=".75" />
            <circle cx="55" cy="-55" r="2" fill="currentColor" />
          </g>
        ))}
      </svg>
    </div>
  );
}

export function GateProgress({ title }: { title: string }) {
  return (
    <div className="gate-state gate-progress" role="status">
      <GateSeal />
      <h1>{title}</h1>
      <p>{t("Sincronizzazione sicura in corso.")}</p>
    </div>
  );
}
