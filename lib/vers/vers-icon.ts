import { DEFAULT_HUD_THEME, HUD_THEMES, type HudThemeId } from "./hud-themes.ts";

// Keep the four compass points and the wide, asymmetric V of the table seal.
// The fine engraving on the full-size seal would disappear at 16 pixels.
export function versIcon(theme: HudThemeId = DEFAULT_HUD_THEME) {
  const [ink, base, raised, enamel, , edge, metal, light, pearl] = HUD_THEMES[theme].palette;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <linearGradient id="velvet" x2="0" y2="1">
      <stop stop-color="${enamel}"/>
      <stop offset=".48" stop-color="${raised}"/>
      <stop offset="1" stop-color="${base}"/>
    </linearGradient>
    <linearGradient id="rim" x2=".28" y2="1">
      <stop stop-color="${pearl}"/>
      <stop offset=".35" stop-color="${metal}"/>
      <stop offset=".62" stop-color="${light}"/>
      <stop offset="1" stop-color="${edge}"/>
    </linearGradient>
    <linearGradient id="letter" x2="0" y2="1">
      <stop stop-color="${pearl}"/>
      <stop offset=".55" stop-color="${light}"/>
      <stop offset="1" stop-color="${metal}"/>
    </linearGradient>
  </defs>
  <rect x="1" y="1" width="62" height="62" rx="14" fill="url(#velvet)"/>
  <path d="M32 6Q53 15 58 32Q53 49 32 58Q11 49 6 32Q11 15 32 6Z" fill="${ink}" stroke="url(#rim)" stroke-width="3"/>
  <path fill="url(#rim)" d="M32 1 36 8 32 12 28 8ZM63 32 56 36 52 32 56 28ZM32 63 28 56 32 52 36 56ZM1 32 8 28 12 32 8 36Z"/>
  <path fill="url(#letter)" d="M16 20H30L26 23 33 39 39 23 35 20H48L44 24 33 48H30L20 24Z"/>
  <path fill="${metal}" d="M32 17 35 22 32 27 29 22Z"/>
</svg>
`;
}
