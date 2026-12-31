import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { createElement as element } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import {
  DEFAULT_HUD_THEME, HUD_THEMES, HUD_THEME_IDS, paletteChannels,
  readHudTheme, readLoginTheme, rememberLoginTheme,
} from "../lib/vers/hud-themes.ts";
import { versIcon } from "../lib/vers/vers-icon.ts";
import { parseSheetFormula, rollSheetParts } from "../lib/vers/sheet-roll.ts";
import { catalogs } from "../lib/i18n/translate.ts";
import { isHudShortcut, isLibraryPanel, macroAbbreviation, visibleRails, watchHeaderIdle } from "../lib/vers/table-hud.ts";

test("the tab icon uses the current finish without changing the seal", () => {
  const withoutColor = svg => svg.replace(/#[0-9a-f]{6}/gi, "");
  const icons = new Set();
  for (const id of HUD_THEME_IDS) {
    const svg = versIcon(id);
    for (const index of [0, 6, 7, 8]) assert.ok(svg.includes(HUD_THEMES[id].palette[index]), id);
    assert.equal(withoutColor(svg), withoutColor(versIcon()));
    icons.add(svg);
  }
  assert.equal(icons.size, HUD_THEME_IDS.length);
});

test("the header fades away from the top edge, ignores mouse motion on the map and stays on for touch", () => {
  const media = Object.assign(new EventTarget(), { matches: true });
  const timers = new Map();
  let next = 0;
  const view = Object.assign(new EventTarget(), {
    matchMedia: () => media,
    setTimeout(run, delay) {
      assert.equal(delay, 3000);
      timers.set(++next, run);
      return next;
    },
    clearTimeout(id) { timers.delete(id); },
  });
  const advance = () => {
    for (const [id, run] of timers) {
      timers.delete(id);
      run();
    }
  };
  const pointer = (clientY, pointerType = "mouse") =>
    view.dispatchEvent(Object.assign(new Event("pointermove"), { clientY, pointerType }));
  const attrs = new Set();
  const bar = {
    ownerDocument: { defaultView: view, documentElement: new EventTarget() },
    getBoundingClientRect: () => ({ bottom: 82 }),
    querySelector: () => ({ getBoundingClientRect: () => ({ bottom: 134 }) }),
    matches: () => false,
    setAttribute: (name) => attrs.add(name),
    removeAttribute: (name) => attrs.delete(name),
    hasAttribute: (name) => attrs.has(name),
  };
  const stop = watchHeaderIdle(bar);
  pointer(200);
  pointer(360);
  assert.equal(next, 1);
  assert.equal(attrs.has("data-idle"), false);
  advance();
  assert.ok(attrs.has("data-idle"));
  pointer(140); // Just below the second row of controls.
  advance();
  assert.equal(attrs.has("data-idle"), false);
  pointer(290);
  pointer(5);
  advance();
  assert.equal(attrs.has("data-idle"), false);
  pointer(300);
  advance();
  assert.ok(attrs.has("data-idle"));
  pointer(270, "touch");
  advance();
  assert.equal(attrs.has("data-idle"), false);
  pointer(300);
  stop();
  pointer(1);
  pointer(350);
  assert.equal(timers.size, 0);
  assert.equal(attrs.has("data-idle"), false);
});

test("H toggles the table only outside editors and browser shortcuts", (context) => {
  const original = globalThis.Element;
  globalThis.Element = class {
    constructor(container) {
      this.container = container;
    }
    closest(selector) {
      return selector.includes(this.container) ? this : null;
    }
  };
  context.after(() => {
    if (original === undefined) delete globalThis.Element;
    else globalThis.Element = original;
  });
  const key = { key: "h", target: new Element("canvas") };
  assert.ok(isHudShortcut(key));
  assert.ok(isHudShortcut({ key: "H", shiftKey: true }));
  assert.equal(isHudShortcut({ ...key, key: "Home" }), false);
  for (const flag of ["repeat", "isComposing", "defaultPrevented", "metaKey", "altKey", "ctrlKey"]) {
    assert.equal(isHudShortcut({ ...key, [flag]: true }), false, flag);
  }
  for (const parent of [
    "textarea",
    "input",
    "select",
    "[contenteditable]",
    '[role="dialog"]',
    '[role="textbox"]',
    '[role="combobox"]',
  ]) {
    assert.equal(isHudShortcut({ ...key, target: new Element(parent) }), false, parent);
  }
});

test("temporary panel shortcuts respect floating placements and the saved rail layout", () => {
  for (const left of [true, false]) {
    for (const right of [true, false]) {
      const original = { left: !left, right: !right };
      assert.deepEqual(visibleRails(left, right, "right"), { left: false, right: true });
      assert.deepEqual(visibleRails(left, right, "left"), { left: true, right: false });
      assert.deepEqual(visibleRails(left, right, "floating"), original);
      assert.deepEqual(visibleRails(left, right, null), original);
    }
  }
  for (const id of ["asset-library", "campaign-assets", "scene", "characters-list"]) {
    assert.ok(isLibraryPanel(id));
  }
  for (const id of ["initiative", "token", "rolls", "scenes-list", null]) {
    assert.equal(isLibraryPanel(id), false);
  }
  assert.deepEqual(visibleRails(false, false, null, true), { left: true, right: false });
  assert.deepEqual(visibleRails(false, false, "right", true), { left: false, right: true });
  assert.deepEqual(visibleRails(false, false, null, false), { left: true, right: true });
});

// Render the real TSX so these tests exercise the production section, card and
// permissions branches without starting a server or connecting to a campaign.
const require = createRequire(import.meta.url);
function component(name) {
  const file = new URL(`../app/table/${name}.tsx`, import.meta.url);
  const compiled = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const exports = {};
  new Function("require", "exports", compiled)((id) => {
    if (id === "./Ornaments" || id === "./table/Ornaments") return ornaments;
    if (id === "./table/HudThemes") return themes;
    if (id === "./LanguageToggle" || id === "./SourceLink") return component(`../${id.slice(2)}`);
    if (id.startsWith("@/lib/")) return require(`../${id.slice(2)}.ts`);
    return require(id);
  }, exports);
  return exports;
}
const ornaments = component("Ornaments");
const { MacroTray } = component("MacroTray");
const { TokenHealthRing, CharacterCard, RollLogEntry } = component("TableCards");
const { QuickDieCount } = component("QuickDieCount");
const { TurnOrder, TableHeader } = component("TableHeader");
const { MacroDockRow } = component("../MacroDockRow");
const themes = component("HudThemes");
const { HudMetal, HudThemeButton, HudThemePicker, hudPaint } = themes;
const { GateShell, GateProgress } = component("../Gate");

test("legacy layouts and unrecognized HUD finishes keep the unfiltered original", () => {
  for (const layout of [undefined, null, [], {}, { version: 4, panels: {} }, "grove",
    ...["constructor", "__proto__", "url(#other)", "obsolete", 1, {}, ["blood"]].map(hudTheme => ({ hudTheme }))]) {
    assert.equal(readHudTheme(layout), "cathedral");
  }
  assert.equal(renderToStaticMarkup(element(HudMetal, { theme: DEFAULT_HUD_THEME })), "");
  const pending = renderToStaticMarkup(element(HudThemeButton, { theme: null }));
  assert.match(pending, /disabled=""/);
});

test("the login screen remembers only a recognized finish and works without storage", (context) => {
  const original = globalThis.window;
  context.after(() => {
    if (original === undefined) delete globalThis.window;
    else globalThis.window = original;
  });
  const saved = new Map();
  globalThis.window = {
    localStorage: {
      getItem: key => saved.get(key) ?? null,
      setItem: (key, value) => saved.set(key, value),
    },
  };
  assert.equal(readLoginTheme(), DEFAULT_HUD_THEME);
  for (const id of HUD_THEME_IDS) {
    rememberLoginTheme(id);
    assert.deepEqual([...saved], [["vers:login-theme", id]]);
    assert.equal(readLoginTheme(), id);
  }
  for (const value of ["", "constructor", "url(#other)", '{"hudTheme":"grove"}']) {
    saved.set("vers:login-theme", value);
    assert.equal(readLoginTheme(), DEFAULT_HUD_THEME);
  }
  globalThis.window = { get localStorage() { throw new Error("storage blocked"); } };
  assert.doesNotThrow(() => rememberLoginTheme("grove"));
  assert.equal(readLoginTheme(), DEFAULT_HUD_THEME);
});

test("the entrance renders a neutral first load and the table's exact palette on every themed gate", () => {
  const render = theme => renderToStaticMarkup(
    element(GateShell, { theme }, element(GateProgress, { title: "Preparo la scena…" })),
  );
  const initial = render(null);
  assert.match(initial, /data-starting=""/);
  assert.match(initial, /role="status"/);
  assert.match(initial, /class="gate-seal"/);
  assert.match(initial, /class="language-toggle"/);
  assert.doesNotMatch(initial, /data-hud-theme|vers-metal-/);
  for (const id of HUD_THEME_IDS) {
    const markup = render(id);
    assert.doesNotMatch(markup, /data-starting/);
    assert.ok(markup.includes(`data-finish="${HUD_THEMES[id].finish}"`));
    for (const color of HUD_THEMES[id].palette) assert.ok(markup.includes(color), id);
    if (id === DEFAULT_HUD_THEME) {
      assert.doesNotMatch(markup, /data-hud-theme|vers-metal-/);
    } else {
      assert.ok(markup.includes(`data-hud-theme="${id}"`));
      assert.ok(markup.includes(renderToStaticMarkup(element(HudMetal, { theme: id }))));
      assert.equal(markup.match(/<filter /g)?.length, 1);
    }
  }
});

test("each HUD finish has a localized name, a unique emblem and legible enamel and metal colors", () => {
  const luminance = hex => {
    const [r, g, b] = hex.slice(1).match(/../g).map(pair => {
      const channel = parseInt(pair, 16) / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  assert.ok(HUD_THEME_IDS.length >= 12);
  assert.equal(new Set(HUD_THEME_IDS.map(id => HUD_THEMES[id].emblem)).size, HUD_THEME_IDS.length);
  for (const id of HUD_THEME_IDS) {
    const { name, palette } = HUD_THEMES[id];
    for (const entries of Object.values(catalogs)) assert.ok(entries[name]?.trim(), name);
    assert.equal(readHudTheme({ version: 4, hudTheme: id }), id);
    const paint = hudPaint(id);
    for (const color of palette) assert.match(color, /^#[0-9a-f]{6}$/i);
    for (const [light, dark] of [["metal", "base"], ["light", "raised"], ["pearl", "raised"]]) {
      const contrast = (luminance(paint["--hud-" + light]) + 0.05) / (luminance(paint["--hud-" + dark]) + 0.05);
      assert.ok(contrast >= 4.5, `${name} ${light} on ${dark} (${contrast})`);
    }
    const channels = paletteChannels(palette);
    assert.equal(channels.length, 3);
    for (const table of channels) {
      const curve = table.split(" ").map(Number);
      assert.equal(curve.length, 9);
      assert.ok(curve.every(value => value >= 0 && value <= 1));
    }
    if (id === DEFAULT_HUD_THEME) continue;
    const markup = renderToStaticMarkup(element(HudMetal, { theme: id }));
    assert.ok(markup.includes(`<filter id="vers-metal-${id}"`));
    assert.equal(paint["--hud-finish"], `url("#vers-metal-${id}")`);
    assert.equal(markup.match(/tableValues=/g)?.length, 3);
  }
});

test("the HUD picker selects exactly the preview, and only enables saving when it changes", () => {
  const render = preview => renderToStaticMarkup(element(HudThemePicker, { saved: "abyss", preview }));
  const original = render("abyss");
  assert.match(original, /role="dialog" aria-labelledby="hud-appearance-title"/);
  assert.match(original, /role="radiogroup"/);
  assert.equal(original.match(/type="radio"/g)?.length, HUD_THEME_IDS.length);
  assert.match(original, /disabled="">Salva aspetto/);
  for (const preview of ["cathedral", "obsidian", "grove"]) {
    const changed = render(preview);
    assert.doesNotMatch(changed, /disabled=""/);
    assert.equal(changed.match(/checked=""/g)?.length, 1);
    assert.ok(changed.match(/<input [^>]+checked=""[^>]*>/)?.[0].includes(`value="${preview}"`));
  }
});

test("the quick die always precedes one scrolling lane, even with legacy positions", () => {
  const die = "quick-die";
  const a = "character:a";
  const b = "character:b";
  const row = (order, visible) => {
    const markup = renderToStaticMarkup(element(MacroDockRow, {
      order, dockRef: { current: null },
    }, [die, ...visible].map((id) =>
      element("aside", { key: id, "data-macro-dock-id": id }, id === die ? "D" : id.slice(-1)),
    )));
    return markup
      .replace(/<div class="macro-dock-track">(.*?)<\/div>/g, "[$1]")
      .replace(/<[^>]+>/g, "");
  };
  assert.equal(row([die], []), "D[]");
  assert.equal(row([die], [a, b]), "D[ab]");
  assert.equal(row([die, b, a], [a, b]), "D[ba]");
  assert.equal(row([a, die, b], [a, b]), "D[ab]");
  assert.equal(row([a, die, b], [b]), "D[b]");
  assert.equal(row([a, b, die], [b, a]), "D[ab]");
});

test("the number of dice is directly editable between bounded step buttons", () => {
  for (const count of [1, 13, 50]) {
    const html = renderToStaticMarkup(element(QuickDieCount, { count, onChange() {} }));
    assert.doesNotMatch(html, /<select|<option/);
    assert.match(html, /<label for="quick-die-count"/);
    assert.match(html, /<input id="quick-die-count" type="number" inputMode="numeric" min="1" max="50" step="1"/);
    assert.match(html, new RegExp(`value="${count}"`));
    const buttons = html.match(/<button[^>]+>/g);
    assert.equal(buttons.length, 2);
    assert.equal(buttons[0].includes("disabled"), count === 1);
    assert.equal(buttons[1].includes("disabled"), count === 50);
  }
});

test("players can open the initiative panel without being given the master advance control", () => {
  const idle = renderToStaticMarkup(element(TableHeader, { campaign: "Test", master: true }));
  assert.doesNotMatch(idle, /v-turns|v-round/);
  assert.match(idle, /data-open="initiative"/);
  for (const master of [false, true]) {
    const turns = renderToStaticMarkup(element(TurnOrder, {
      state: { is_running: true, current_entry_id: "a", round: 2 },
      entries: [{ id: "a", group_name: "Archers", initiative: 18 }],
      tokens: [], dead: new Set(), canAdvance: master, onAdvance: master ? () => {} : undefined,
    }));
    assert.match(turns, /v-round/);
    assert.match(turns, /aria-current="true"/);
    assert.equal(turns.includes("v-advance"), master);
  }
});

test("the name plate preserves the large portrait, hides missing fields and respects token overrides", () => {
  const sheet = { hp_current: 23, hp_max: 40, temp_hp: 5, armor_class: 21 };
  const render = (values, sheetVitals, showStats = true) => renderToStaticMarkup(element(CharacterCard, {
    token: { name: "Ash", hp_current: null, hp_max: null, temp_hp: null, armor_class: null, ...values },
    sheetVitals, showStats,
  }));
  for (const card of [render({}), render({}, sheet, false), render({ temp_hp: 0 })]) {
    assert.match(card, /v-frame large/);
    assert.match(card, /data-name-only="true"/);
    assert.match(card, /<strong>Ash<\/strong>/);
    assert.doesNotMatch(card, /v-life|v-gauge|v-armor/);
  }
  assert.doesNotMatch(render({ armor_class: 10 }), /v-life|v-gauge|data-name-only/);
  assert.match(render({ armor_class: 10 }), /v-armor/);
  assert.match(render({ hp_current: 0 }), /<b>0<\/b>/);
  assert.doesNotMatch(render({ hp_current: 0 }), /v-gauge|v-armor/);
  assert.doesNotMatch(render({ hp_max: 40 }), /v-gauge|v-armor/);
  assert.match(render({}, sheet), /<b>23<\/b> \/ 40<i> \+5<\/i>/);
  const mixed = render({ hp_current: 0, temp_hp: 0, armor_class: 17 }, sheet);
  assert.match(mixed, /<b>0<\/b> \/ 40/);
  assert.match(mixed, /width:0%/);
  assert.match(mixed, /<\/svg>17<\/span>/);
  assert.doesNotMatch(mixed, /\+5|<b>23|<\/svg>21/);
});

function renderTray(uncategorized, sections, expanded) {
  return renderToStaticMarkup(
    element(MacroTray, {
      character: "Character",
      uncategorized,
      sections,
      expanded,
      reveal: null,
      renderHeading: (category) => element("button", null, category.name),
      renderMacro: ({ id, name }) => element("button", { key: id, title: name }, macroAbbreviation(name)),
      createButton: element("button", null, "Create"),
    }),
  );
}

test("all assigned and unassigned macros remain available beyond two rows", () => {
  const macros = Array.from({ length: 41 }, (_, i) => ({ id: i, name: `Prova ${i}` }));
  const sections = [
    { category: { id: "a", name: "Armi" }, macros },
    { category: { id: "b", name: "Magie" }, macros: [{ id: 42, name: "Gelo" }] },
  ];
  const free = [{ id: 43, name: "Lama ardente" }];
  const open = renderTray(free, sections, ["a", "b"]);
  assert.match(open, /Senza sezione/);
  assert.match(open, /title="Lama ardente">LAM</);
  assert.equal(open.match(/>PRO</g).length, 41);
  assert.match(open, /title="Gelo">GEL</);
  const closed = renderTray(free, sections, ["b"]);
  assert.match(closed, /Armi/);
  assert.doesNotMatch(closed, />PRO</);
  assert.match(closed, />LAM</);
  assert.match(closed, />GEL</);
  assert.doesNotMatch(renderTray([], sections, []), /Senza sezione/);
  assert.match(renderTray([], [], []), />Create</);
  assert.equal(macroAbbreviation("  àncora "), "ÀNC");
  assert.equal(macroAbbreviation("CA"), "CA");
});

test("both roles can reach the rolls panel through the table menu", () => {
  for (const master of [false, true]) {
    const header = renderToStaticMarkup(element(TableHeader, { campaign: "Test", master }));
    assert.match(header, /data-open="rolls".*Tiri/);
  }
});

test("board tokens never display their name and only draw a usable, authorized HP ring", () => {
  const render = (hp_current, hp_max, showStats = true) => renderToStaticMarkup(element(TokenHealthRing, {
    token: { name: "Scout", hp_current, hp_max }, showStats,
  }));
  for (const empty of [render(8, 12, false), render(null, 12), render(8, null), render(8, 0)]) {
    assert.equal(empty, "");
  }
  for (const hp of [0, 5, 10, 11]) {
    const ring = render(hp, 10);
    assert.doesNotMatch(ring, /Scout/);
    assert.ok(ring.includes(`stroke-dasharray="${Math.min(100, hp * 10)} 100"`));
  }
});

test("the HUD respects hidden token stats and private macro names", () => {
  const token = { name: "Scout", hp_current: 41, hp_max: 53, armor_class: 19, temp_hp: 7 };
  for (const showStats of [false, true]) {
    const card = renderToStaticMarkup(element(CharacterCard, { token, showStats }));
    assert.match(card, /Scout/);
    assert.equal(card.includes("v-life"), showStats);
    assert.equal(card.includes("v-armor"), showStats);
    const ring = renderToStaticMarkup(element(TokenHealthRing, { token, showStats }));
    assert.doesNotMatch(ring, /Scout/);
    assert.equal(ring.includes("stroke-dasharray"), showStats);
    const entry = {
      id: "roll",
      roll_kind: "macro",
      actor_name: token.name,
      roll_name: "Secret",
      formula: "2d6 + d10",
      total: 14,
      breakdown: "4 + 4 + 6",
    };
    const log = renderToStaticMarkup(element(RollLogEntry, { entry, showMacroName: showStats }));
    assert.equal(log.includes("Secret"), showStats);
    assert.match(log, /Scout/);
  }
});

test("the rolls panel shows the complete breakdown without revealing a private name", () => {
  const entry = {
    id: "latest",
    roll_kind: "macro",
    actor_name: "Scout",
    roll_name: "Private macro",
    formula: "d10 + d6 − 2 + BT (d4 + 3)",
    breakdown: "original roll",
    total: 14,
    details: {
      system: "pf2e",
      comparison: {
        mode: "adv",
        rolls: [{ dice: [2, 1], total: 3 }, { dice: [7, 4], total: 11 }],
        selected: 1,
      },
      dice: [
        { sides: 10, result: 7, damage_type: "electricity" },
        { sides: 6, result: 4, damage_type: "fire" },
        { sides: 4, result: 2, damage_type: "fire", temporary: true },
      ],
      bonuses: [
        { value: -2, damage_type: "electricity" },
        { value: 3, damage_type: "bleed", temporary: true },
      ],
    },
  };
  const card = renderToStaticMarkup(element(RollLogEntry, { entry, showMacroName: false }));
  assert.doesNotMatch(card, /Private macro/);
  assert.match(card, /Scout/);
  assert.match(card, /ADV · dadi 3 \/ 11 → tiro 2: 11/);
  assert.match(card, /Elettricità.*−2.*= 5.*Fuoco.*= 6.*Sanguinamento.*= 3/);
  assert.equal(card.match(/<sup>BT<\/sup>/g).length, 2);
  assert.match(card, /<output>14<\/output>/);
});

test("the rolls panel marks only doubled damage, even within one type and with the roll name hidden", () => {
  const faces = [6, 4, 8];
  const rolled = rollSheetParts([
    { formula: parseSheetFormula("d8-1"), damageType: "slashing", multiplier: 2 },
    { formula: parseSheetFormula("d6+2"), damageType: "fire", multiplier: 2 },
    { formula: parseSheetFormula("d10"), damageType: "slashing" },
    { formula: parseSheetFormula("3", { part: true }), damageType: "" },
  ], "pf2e", () => faces.shift());
  const entry = { ...rolled, roll_kind: "macro", actor_name: "Scout", roll_name: "Secret critical" };
  const html = renderToStaticMarkup(element(RollLogEntry, { entry, showMacroName: false }));
  assert.doesNotMatch(html, /Secret critical/);
  assert.match(html, /<output>33<\/output>/);
  assert.match(html, /Fuoco.*d6→<\/small>4<\/span>.*\+2<\/span>.*6 × 2 = 12/);
  assert.match(html, /Tagliente.*d8→<\/small>6×2.*d10→<\/small>8<\/span>.*−1×2.*= 18/);
  assert.match(html, /Nessun tipo.*\+3<\/span>.*= 3/);
});

test("the rolls panel includes every quick die even at the 50-dice limit", () => {
  const results = Array.from({ length: 50 }, (_, index) => index % 20 + 1);
  const total = results.reduce((sum, value) => sum + value, 0);
  const entry = {
    id: "pool",
    roll_kind: "quick_die",
    roller_name: "Player",
    formula: "50d20",
    breakdown: `50d20: ${results.join(" + ")} = ${total}`,
    total,
    details: { dice: results.map((result) => ({ sides: 20, result })), bonuses: [] },
  };
  const html = renderToStaticMarkup(element(RollLogEntry, { entry }));
  assert.ok(html.includes(`<code>${entry.breakdown}</code>`));
  assert.doesNotMatch(html, /v-damage-row/);
  assert.match(html, /Player/);
});
