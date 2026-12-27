// Nine evenly spaced luminance stops. The dark end maps the velvet, the
// middle tones color the enamel and the highlights pick out the metalwork.
type Palette = readonly [string, string, string, string, string, string, string, string, string];

interface HudTheme {
  name: string;
  palette: Palette;
  finish: "velvet" | "facets" | "grain" | "damask" | "rays" | "waves";
  emblem: string;
}

export const HUD_THEMES = {
  cathedral: {
    name: "Cattedrale",
    palette: [
      "#09070f",
      "#231927",
      "#392b41",
      "#58425f",
      "#826e86",
      "#ad949f",
      "#d7b592",
      "#ffe2ae",
      "#fff5e5",
    ],
    finish: "velvet",
    emblem:
      "M5 26V13Q5 8 16 3Q27 8 27 13V26ZM10 26V15Q10 10 16 7Q22 10 22 15V26M16 7V26M10 19L16 15L22 19M12 12L16 15L20 12",
  },
  obsidian: {
    name: "Ossidiana",
    palette: [
      "#020407",
      "#151920",
      "#252f3b",
      "#455264",
      "#616c7a",
      "#929eab",
      "#c3cdd5",
      "#e5ecf1",
      "#ffffff",
    ],
    finish: "facets",
    emblem:
      "M16 2L25 10L23 22L16 30L8 21L6 10ZM16 2L12 12L16 30L20 12ZM6 10L12 12L20 12L25 10M8 21L12 12M23 22L20 12",
  },
  grove: {
    name: "Selva",
    palette: [
      "#040a09",
      "#132620",
      "#224033",
      "#38654c",
      "#77916e",
      "#adab7a",
      "#dbc48d",
      "#f5dfb2",
      "#fff6db",
    ],
    finish: "damask",
    emblem:
      "M6 27L23 8M9 23Q2 12 13 8Q22 5 26 3Q26 26 10 23ZM13 19L12 11M17 15L18 8M14 18L22 17M10 23L6 23",
  },
  abyss: {
    name: "Abisso",
    palette: [
      "#030916",
      "#111f37",
      "#1b375b",
      "#2b537c",
      "#577fa2",
      "#88a6bf",
      "#bbd2e7",
      "#e0efff",
      "#f6faff",
    ],
    finish: "waves",
    emblem:
      "M3 19Q8 19 11 12C16 1 27 5 28 13C23 8 16 13 20 18Q24 22 29 18M4 23Q10 15 16 22Q22 28 28 22M8 26Q11 23 14 26M13 16Q12 11 18 9",
  },
  blood: {
    name: "Sangue",
    palette: [
      "#0e0309",
      "#32151c",
      "#571d2a",
      "#7b2f3c",
      "#a65450",
      "#c8816e",
      "#deac8b",
      "#f7d8b5",
      "#fff0dd",
    ],
    finish: "damask",
    emblem:
      "M16 2C15 9 7 13 7 19A9 9 0 0 0 25 19C25 13 17 9 16 2ZM16 11L13 19L16 24L19 19ZM4 8Q4 14 10 12M28 8Q28 14 22 12",
  },
  embers: {
    name: "Braci",
    palette: [
      "#100807",
      "#311d16",
      "#533023",
      "#85432a",
      "#b66740",
      "#d89460",
      "#e9b87e",
      "#ffdfaa",
      "#fff7df",
    ],
    finish: "grain",
    emblem:
      "M16 29C4 27 3 16 11 10L12 16Q17 11 15 2Q23 6 22 15L25 11Q31 25 16 29ZM16 29Q9 25 16 18Q18 15 18 13Q23 23 16 29Z",
  },
  amethyst: {
    name: "Ametista",
    palette: [
      "#0c0717",
      "#241837",
      "#402852",
      "#604279",
      "#9361a3",
      "#b78cca",
      "#d7bde3",
      "#f2dffc",
      "#fffaff",
    ],
    finish: "facets",
    emblem:
      "M16 2L23 11L21 23L16 29L11 23L9 11ZM9 11L16 15L23 11M16 15V29M10 17L4 13L4 21L13 27M22 17L28 13L28 21L19 27",
  },
  frost: {
    name: "Brina",
    palette: [
      "#030e16",
      "#172c35",
      "#26404f",
      "#406573",
      "#7498a4",
      "#9fbcc7",
      "#c3dce2",
      "#e3f7f7",
      "#ffffff",
    ],
    finish: "rays",
    emblem:
      "M16 2V30M4 9L28 23M4 23L28 9M12 6L16 10L20 6M12 26L16 22L20 26M5 14L10 12L9 7M27 18L22 20L23 25M9 25L10 20L5 18M23 7L22 12L27 14",
  },
  reliquary: {
    name: "Reliquiario",
    palette: [
      "#100d07",
      "#332a1f",
      "#594832",
      "#796141",
      "#99815e",
      "#bda27b",
      "#e2cb98",
      "#f7e7c2",
      "#fffcef",
    ],
    finish: "grain",
    emblem:
      "M16 2L19 9L27 13L20 16L16 30L12 16L5 13L13 9ZM16 8L13 13L16 20L19 13ZM9 6L12 9M23 6L20 9M6 23L12 19M26 23L20 19",
  },
  vesper: {
    name: "Vespro",
    palette: [
      "#100910",
      "#301829",
      "#53243d",
      "#78415d",
      "#9d5a77",
      "#bb8994",
      "#e2afb1",
      "#fddad2",
      "#fff3e7",
    ],
    finish: "velvet",
    emblem:
      "M22 4A13 13 0 1 0 29 20A11 11 0 0 1 22 4ZM23 7L24.5 11.5L29 13L24.5 14.5L23 19L21.5 14.5L17 13L21.5 11.5ZM8 12Q4 21 15 26",
  },
  verdigris: {
    name: "Verderame",
    palette: [
      "#020d10",
      "#0d282b",
      "#184643",
      "#31645e",
      "#749789",
      "#c38d74",
      "#e4ad85",
      "#ffdbb6",
      "#fff4e1",
    ],
    finish: "waves",
    emblem:
      "M16 3L28 10V22L16 29L4 22V10ZM16 7L24 12V20L16 25L8 20V12ZM16 11L20 14V18L16 21L12 18V14ZM4 10L12 14M20 14L28 10M16 21V29",
  },
  eclipse: {
    name: "Eclissi",
    palette: [
      "#020205",
      "#17151b",
      "#30292a",
      "#55422a",
      "#88642f",
      "#c0984b",
      "#e4bc6c",
      "#fce1a8",
      "#fff8df",
    ],
    finish: "rays",
    emblem:
      "M16 8A8 8 0 1 0 16 24A8 8 0 1 0 16 8ZM16 2V6M16 26V30M2 16H6M26 16H30M6 6L9 9M23 23L26 26M6 26L9 23M23 9L26 6M18 10A6 6 0 0 0 18 22",
  },
} as const satisfies Record<string, HudTheme>;

export type HudThemeId = keyof typeof HUD_THEMES;
export const DEFAULT_HUD_THEME: HudThemeId = "cathedral";
export const HUD_THEME_IDS = Object.keys(HUD_THEMES) as HudThemeId[];

export function readHudTheme(layout: unknown): HudThemeId {
  if (typeof layout !== "object" || layout === null || !("hudTheme" in layout)) {
    return DEFAULT_HUD_THEME;
  }
  return HUD_THEME_IDS.find((id) => id === layout.hudTheme) ?? DEFAULT_HUD_THEME;
}

// Before authentication we can remember a finish, never an identity or layout.
// The signed-in account always reads its preference from its own profile.
const LOGIN_THEME_KEY = "vers:login-theme";

export function readLoginTheme(): HudThemeId {
  try {
    return readHudTheme({ hudTheme: window.localStorage.getItem(LOGIN_THEME_KEY) });
  } catch {
    return DEFAULT_HUD_THEME;
  }
}

export function rememberLoginTheme(theme: HudThemeId) {
  try {
    window.localStorage.setItem(LOGIN_THEME_KEY, theme);
  } catch {
    // Private browsing may disable storage. The profile remains authoritative.
  }
}

// feComponentTransfer expects each RGB channel as a table of numbers in [0,1].
export function paletteChannels(palette: Palette) {
  return [1, 3, 5].map((offset) =>
    palette.map((color) => (parseInt(color.slice(offset, offset + 2), 16) / 255).toFixed(4)).join(" "),
  );
}
