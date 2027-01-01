import assert from "node:assert/strict";
import test from "node:test";
import { sheetDatabaseError, sheetPreflight, sheetRequest } from "../lib/vers/sheet-api.ts";

const ORIGIN = "https://sheets.example.com";
const CAMPAIGN = "10000000-0000-4000-8000-000000000001";
const CHARACTER = "50000000-0000-4000-8000-000000000001";
const KEY = "sb_publishable_example_key_000000";
let authCounter = 0;

const googleUser = (email = "player@example.com") => ({
  email,
  email_confirmed_at: "2026-01-01T00:00:00Z",
  identities: [{ provider: "google", identity_data: { email, email_verified: true } }],
});

// A fake installation: one registered app, a fake Auth service and database.
function installation({
  user = googleUser(),
  userStatus = 200,
  settings = { mailer_autoconfirm: false },
  settingsStatus = 200,
  authDown = false,
  recordError = null,
  targetList = { scene_id: null, tokens: [] },
  registered = true,
} = {}) {
  const app = { id: "app-1", name: "Example sheets", auth_url: `https://auth-${++authCounter}.example.com`, publishable_key: KEY };
  const calls = { fetch: [], linkOptions: [], targets: [], recordRoll: [], writeVitals: [] };
  const dependencies = {
    async appForOrigin(origin) { return registered && origin === ORIGIN ? app : null; },
    async linkOptions(appId, email) {
      calls.linkOptions.push([appId, email]);
      return {
        account: { name: "Player" },
        campaigns: [{ id: CAMPAIGN, name: "Campaign", role: "player" }],
        characters: [{ id: CHARACTER, name: "Hero", kind: "player", campaign_id: null }],
      };
    },
    async targets(appId, email, input) {
      calls.targets.push({ appId, email, input });
      if (recordError) throw recordError;
      return targetList;
    },
    async writeVitals(appId, email, input) {
      calls.writeVitals.push({ appId, email, input });
      if (recordError) throw recordError;
    },
    async recordRoll(roll) {
      calls.recordRoll.push(roll);
      if (recordError) throw recordError;
      return {
        id: "roll-1", campaign_id: roll.campaignId, scene_id: null, roller_user_id: "player",
        character_id: roll.characterId, roll_kind: "macro", actor_name: "Hero", roller_name: "Player",
        roll_name: roll.name, formula: roll.formula, breakdown: roll.breakdown, total: roll.total,
        details: { ...roll.details, sheet_app: app.name }, created_at: "2026-12-06T20:00:00Z",
      };
    },
    async fetch(url, init) {
      calls.fetch.push({ url: String(url), headers: init?.headers ?? {} });
      if (authDown) throw new TypeError("fetch failed");
      if (String(url).endsWith("/auth/v1/user")) {
        return Response.json(userStatus === 200 ? user : { msg: "bad jwt" }, { status: userStatus });
      }
      if (String(url).endsWith("/auth/v1/settings")) {
        return Response.json(settings, { status: settingsStatus });
      }
      return new Response(null, { status: 404 });
    },
    rollDie: (sides) => (sides === 20 ? 14 : 3),
  };
  return { app, calls, factory: () => dependencies };
}

const request = (path, { method = "GET", origin = ORIGIN, token = "sheet-token", body, headers = {} } = {}) =>
  new Request(`https://vers.example.com/api/sheets/v1/${path}`, {
    method,
    headers: {
      ...(origin ? { origin } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });

const rollBody = (extra = {}) => ({ campaignId: CAMPAIGN, characterId: CHARACTER, name: "Strike", formula: "1d20+7", ...extra });

const targetsPath = `targets?campaignId=${CAMPAIGN}&characterId=${CHARACTER}`;

test("GET targets uses the verified identity and exposes only scene ID and token IDs and names", async () => {
  const sceneId = "20000000-0000-4000-8000-000000000001";
  const campaignId = "aaaaaaaa-0000-4000-8000-000000000001";
  const characterId = "bbbbbbbb-0000-4000-8000-000000000002";
  const tokens = [
    { id: "30000000-0000-4000-8000-000000000001", name: "Guard" },
    { id: "30000000-0000-4000-8000-000000000002", name: "Guard" },
  ];
  const setup = installation({ targetList: {
    scene_id: sceneId, role: "master", revealed_cells: ["2:1"],
    tokens: tokens.map(token => ({ ...token, x: 2, y: 1, character_id: CHARACTER, hp_current: 15 })),
  } });
  const query = new URLSearchParams({
    campaignId: campaignId.toUpperCase(), characterId: characterId.toUpperCase(),
    email: "someone-else@example.com", role: "master", sceneId: "another-scene",
  });
  const response = await sheetRequest(request(`targets?${query}`), "targets", setup.factory);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("access-control-allow-origin"), ORIGIN);
  assert.deepEqual(await response.json(), { sceneId, tokens });
  assert.deepEqual(setup.calls.targets, [{
    appId: setup.app.id, email: "player@example.com", input: { campaignId, characterId },
  }]);
  assert.deepEqual(setup.calls.recordRoll, []);
  assert.deepEqual(setup.calls.writeVitals, []);

  const empty = await sheetRequest(request(targetsPath), "targets", installation().factory);
  assert.equal(empty.status, 200);
  assert.deepEqual(await empty.json(), { sceneId: null, tokens: [] });
});

test("targets requires exactly one campaign UUID and one character UUID", async () => {
  const setup = installation();
  for (const path of [
    "targets", `targets?characterId=${CHARACTER}`, `targets?campaignId=${CAMPAIGN}`,
    `targets?campaignId=invalid&characterId=${CHARACTER}`,
    `targets?campaignId=${CAMPAIGN}&characterId=invalid`,
    `${targetsPath}&campaignId=${CAMPAIGN}`, `${targetsPath}&characterId=${CHARACTER}`,
  ]) {
    const response = await sheetRequest(request(path), "targets", setup.factory);
    assert.equal(response.status, 400, path);
    assert.deepEqual(await response.json(), { error: "invalid_request" });
  }
  assert.deepEqual(setup.calls.targets, []);
});

test("targets uses sheet preflight, authentication and campaign errors", async () => {
  const preflight = await sheetPreflight(request(targetsPath, { method: "OPTIONS", token: null }), installation().factory);
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-origin"), ORIGIN);
  assert.match(preflight.headers.get("access-control-allow-methods"), /GET/);
  for (const [options, headers, status, code] of [
    [{ registered: false }, {}, 404],
    [{}, { token: null }, 401, "missing_token"],
    [{ userStatus: 401 }, {}, 401, "invalid_token"],
    [{ user: { email: "player@example.com" } }, {}, 403, "unverified_email"],
    [{ recordError: sheetDatabaseError("sheet_not_member") }, {}, 403, "not_member"],
    [{ recordError: sheetDatabaseError("sheet_character_not_allowed") }, {}, 403, "character_not_allowed"],
  ]) {
    const setup = installation(options);
    const response = await sheetRequest(request(targetsPath, headers), "targets", setup.factory);
    assert.equal(response.status, status);
    if (code) assert.deepEqual(await response.json(), { error: code });
    else {
      assert.equal(await response.text(), "");
      assert.equal(response.headers.get("access-control-allow-origin"), null);
      assert.deepEqual(setup.calls.fetch, []);
    }
    if (!options.recordError) assert.deepEqual(setup.calls.targets, []);
  }
});

const target = { campaignId: CAMPAIGN, characterId: CHARACTER, shareId: "bf834700-1af5-43eb-acf9-9422353052b2" };
const vitals = { hpCurrent: 0, hpMax: 37, tempHp: 3, armorClass: 22 };
const postVitals = (setup, body, options = {}) => sheetRequest(request("vitals", {
  method: "POST", body: { ...target, system: "pf2e", ...body }, ...options,
}), "vitals", setup.factory);

test("PF2e sharing uses the verified owner and only the four vitals, never roll details", async () => {
  const setup = installation();
  for (const operation of ["share", "sync", "revoke"]) {
    const sharing = operation !== "revoke";
    const result = await postVitals(setup, {
      operation, email: "someone-else@example.com",
      vitals: sharing ? { ...vitals, notes: "private" } : undefined,
    });
    assert.equal(result.status, 200);
    assert.equal(result.headers.get("cache-control"), "no-store");
    assert.deepEqual(await result.json(), { shared: sharing });
    assert.deepEqual(setup.calls.writeVitals.at(-1), {
      appId: setup.app.id, email: "player@example.com",
      input: { ...target, operation, vitals: sharing
        ? { hp_current: 0, hp_max: 37, temp_hp: 3, armor_class: 22 } : null },
    });
  }
  assert.deepEqual(setup.calls.recordRoll, []);
});

test("invalid PF2e sharing never crosses the API boundary", async () => {
  const setup = installation();
  for (const invalid of [
    { shareId: null }, { characterId: "invalid" }, { campaignId: [] }, { operation: "push" },
    { system: "dnd5e" }, { operation: "revoke" }, { vitals: null },
    ...[{ hpMax: 0 }, { hpCurrent: 38 }, { tempHp: -2 }, { armorClass: 12.5 }, { hpCurrent: "5" },
        { hpMax: 1_000_001 }, { armorClass: null }].map((patch) => ({ vitals: { ...vitals, ...patch } })),
  ]) {
    assert.equal((await postVitals(setup, { operation: "share", vitals, ...invalid })).status, 400);
  }
  assert.equal((await postVitals(setup, { operation: "revoke" }, { token: "" })).status, 401);
  assert.equal((await postVitals(installation({ registered: false }), { operation: "share", vitals })).status, 404);
  assert.equal(setup.calls.writeVitals.length, 0);
  const stale = installation({ recordError: sheetDatabaseError("sheet_share_inactive") });
  const response = await postVitals(stale, { operation: "sync", vitals });
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { error: "share_inactive" });
});

test("the sheet API looks absent to unregistered or missing origins", async () => {
  for (const [req, setup] of [
    [request("link", { origin: null }), installation()],
    [request("link", { origin: "https://other.example.com" }), installation()],
    [request("link"), installation({ registered: false })],
  ]) {
    const response = await sheetRequest(req, "link", setup.factory);
    assert.equal(response.status, 404);
    assert.equal(response.headers.get("access-control-allow-origin"), null);
    assert.equal(setup.calls.fetch.length, 0, "no token is sent anywhere");
  }
  const preflight = await sheetPreflight(new Request("https://vers.example.com/api/sheets/v1/rolls", {
    method: "OPTIONS", headers: { origin: "https://other.example.com" },
  }), installation().factory);
  assert.equal(preflight.status, 404);
  const originalError = console.error;
  console.error = () => {};
  try {
    const unconfigured = await sheetRequest(request("link"), "link", () => { throw new Error("server key missing"); });
    assert.equal(unconfigured.status, 404);
  } finally {
    console.error = originalError;
  }
});

test("a registered origin gets CORS for bearer requests, nothing broader", async () => {
  const response = await sheetPreflight(new Request("https://vers.example.com/api/sheets/v1/rolls", {
    method: "OPTIONS", headers: { origin: ORIGIN },
  }), installation().factory);
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-origin"), ORIGIN);
  assert.match(response.headers.get("access-control-allow-headers"), /Authorization/);
  assert.equal(response.headers.get("access-control-allow-credentials"), null);
  assert.equal(response.headers.get("vary"), "Origin");
});

test("the token goes only to the app's own Auth service, with its public key", async () => {
  const setup = installation();
  const response = await sheetRequest(request("link"), "link", setup.factory);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), ORIGIN);
  assert.deepEqual(setup.calls.fetch.map((call) => call.url), [`${setup.app.auth_url}/auth/v1/user`]);
  assert.equal(setup.calls.fetch[0].headers.apikey, KEY);
  assert.equal(setup.calls.fetch[0].headers.Authorization, "Bearer sheet-token");
  assert.deepEqual(setup.calls.linkOptions, [["app-1", "player@example.com"]]);
  assert.deepEqual(await response.json(), {
    app: "Example sheets",
    account: { name: "Player" },
    campaigns: [{ id: CAMPAIGN, name: "Campaign", role: "player" }],
    characters: [{ id: CHARACTER, name: "Hero", kind: "player", campaignId: null }],
  });
});

test("identity: a token must exist, be valid and prove the email", async () => {
  const cases = [
    [{}, { token: null }, 401, "missing_token"],
    [{ userStatus: 401 }, {}, 401, "invalid_token"],
    [{ userStatus: 403 }, {}, 401, "invalid_token"],
    [{ userStatus: 500 }, {}, 502, "sheet_auth_unavailable"],
    [{ authDown: true }, {}, 502, "sheet_auth_unavailable"],
    // Confirmed email, but the app confirms addresses automatically.
    [{ user: { email: "player@example.com", email_confirmed_at: "2026-01-01T00:00:00Z", identities: [] }, settings: { mailer_autoconfirm: true } }, {}, 403, "unverified_email"],
    // Confirmed email, but the app's settings cannot be read.
    [{ user: { email: "player@example.com", email_confirmed_at: "2026-01-01T00:00:00Z", identities: [] }, settingsStatus: 500 }, {}, 403, "unverified_email"],
    // Never confirmed.
    [{ user: { email: "player@example.com", email_confirmed_at: null, identities: [] } }, {}, 403, "unverified_email"],
    // Google identity for a different address, or not verified by Google.
    [{ user: { email: "player@example.com", identities: [{ provider: "google", identity_data: { email: "other@example.com", email_verified: true } }] } }, {}, 403, "unverified_email"],
    [{ user: { email: "player@example.com", identities: [{ provider: "google", identity_data: { email: "player@example.com", email_verified: false } }] } }, {}, 403, "unverified_email"],
    [{ user: { ...googleUser(), is_anonymous: true } }, {}, 403, "unverified_email"],
  ];
  for (const [options, requestOptions, status, code] of cases) {
    const setup = installation(options);
    const response = await sheetRequest(request("link", requestOptions), "link", setup.factory);
    assert.equal(response.status, status, code);
    assert.deepEqual(await response.json(), { error: code });
    assert.equal(response.headers.get("access-control-allow-origin"), ORIGIN);
    assert.equal(setup.calls.linkOptions.length, 0);
  }
});

test("a confirmed email counts when the app requires confirmation before sign-in", async () => {
  const setup = installation({ user: { email: " Player@Example.com ", email_confirmed_at: "2026-01-01T00:00:00Z", identities: [] } });
  const response = await sheetRequest(request("link"), "link", setup.factory);
  assert.equal(response.status, 200);
  assert.deepEqual(setup.calls.linkOptions, [["app-1", "player@example.com"]]);
  assert.deepEqual(setup.calls.fetch.map((call) => call.url.split("/auth/v1/")[1]), ["user", "settings"]);
  await sheetRequest(request("link"), "link", setup.factory);
  assert.equal(setup.calls.fetch.filter((call) => call.url.endsWith("/settings")).length, 1, "settings are cached");
});

test("the server rolls the dice and records what the sheet asked for", async () => {
  const setup = installation();
  const response = await sheetRequest(
    request("rolls", { method: "POST", body: rollBody({ name: "  Strike\n  Scimitar ", formula: "1d20+7", characterId: CHARACTER.toUpperCase() }) }),
    "roll",
    setup.factory,
  );
  assert.equal(response.status, 201);
  assert.deepEqual(setup.calls.recordRoll, [{
    appId: "app-1", email: "player@example.com", campaignId: CAMPAIGN, characterId: CHARACTER,
    name: "Strike Scimitar", formula: "d20 + 7", breakdown: "d20: 14 + 7", total: 21,
    details: {
      system: "dnd5e",
      dice: [{ sides: 20, result: 14, temporary: false, damage_type: "" }],
      bonuses: [{ value: 7, temporary: false, damage_type: "" }],
    },
  }]);
  assert.deepEqual(await response.json(), {
    roll: {
      id: "roll-1", campaignId: CAMPAIGN, characterId: CHARACTER, actorName: "Hero", rollerName: "Player",
      name: "Strike Scimitar", formula: "d20 + 7", breakdown: "d20: 14 + 7", total: 21, system: "dnd5e",
      dice: [{ sides: 20, result: 14, damageType: "" }], modifiers: [{ value: 7, damageType: "" }],
      createdAt: "2026-12-06T20:00:00Z",
    },
  });

  const damage = installation();
  const typed = await sheetRequest(request("rolls", { method: "POST", body: rollBody({ formula: "2d6+3", damageType: "fire" }) }), "roll", damage.factory);
  assert.equal(typed.status, 201);
  assert.deepEqual((await typed.json()).roll.modifiers, [{ value: 3, damageType: "fire" }]);
  assert.equal(damage.calls.recordRoll[0].breakdown, "d6: 3 [Fuoco] + d6: 3 [Fuoco] + 3 [Fuoco]");
  assert.equal(damage.calls.recordRoll[0].name.length <= 80, true);

  const long = installation();
  await sheetRequest(request("rolls", { method: "POST", body: rollBody({ name: "x".repeat(300) }) }), "roll", long.factory);
  assert.equal(long.calls.recordRoll[0].name.length, 80);
});

test("a Pathfinder sheet rolls Pathfinder damage types, one part per type", async () => {
  const setup = installation();
  const response = await sheetRequest(
    request("rolls", {
      method: "POST",
      body: rollBody({
        name: "Damage Flaming Longsword",
        system: "pf2e",
        formula: undefined,
        parts: [
          { formula: "2d8+7", damageType: "slashing" },
          { formula: "1d6", damageType: "fire" },
          { formula: "2", damageType: "spirit" },
          { formula: "1d6", damageType: "precision" },
        ],
      }),
    }),
    "roll",
    setup.factory,
  );
  assert.equal(response.status, 201);
  const [recorded] = setup.calls.recordRoll;
  assert.equal(recorded.formula, "2d8 + 2d6 + 7 + 2");
  assert.equal(
    recorded.breakdown,
    "d8: 3 [Tagliente] + d8: 3 [Tagliente] + d6: 3 [Fuoco] + d6: 3 [Precisione] + 7 [Tagliente] + 2 [Spirituale]",
  );
  assert.equal(recorded.total, 21);
  assert.equal(recorded.details.system, "pf2e");
  assert.deepEqual(recorded.details.dice.map((die) => die.damage_type), ["slashing", "slashing", "fire", "precision"]);
  const { roll } = await response.json();
  assert.equal(roll.system, "pf2e");
  assert.deepEqual(roll.dice.map((die) => die.damageType), ["slashing", "slashing", "fire", "precision"]);
  assert.deepEqual(roll.modifiers, [{ value: 7, damageType: "slashing" }, { value: 2, damageType: "spirit" }]);

  // One formula with a Pathfinder type works too; Vers's own rolls stay D&D's.
  const single = installation();
  await sheetRequest(
    request("rolls", { method: "POST", body: rollBody({ system: "pf2e", formula: "1d12", damageType: "electricity" }) }),
    "roll",
    single.factory,
  );
  assert.equal(single.calls.recordRoll[0].breakdown, "d12: 3 [Elettricità]");
});

test("PF2e critical damage doubles each marked part, preserving the faces for the sheet", async () => {
  const setup = installation();
  const faces = [3, 5, 2];
  const draws = [];
  setup.factory().rollDie = (sides) => {
    draws.push(sides);
    return faces.shift();
  };
  const body = rollBody({
    formula: undefined, system: "pf2e", kind: "damage", name: "Flaming longsword",
    parts: [
      { formula: "2d8+4", damageType: "slashing", multiplier: 2 },
      { formula: "1d6", damageType: "fire", multiplier: 2 },
    ],
  });
  const response = await sheetRequest(request("rolls", { method: "POST", body }), "roll", setup.factory);
  assert.equal(response.status, 201);
  const { roll } = await response.json();
  assert.deepEqual(draws, [8, 8, 6]);
  assert.equal(roll.total, 28);
  assert.deepEqual(roll.damageByType, { slashing: 24, fire: 4 });
  assert.equal(roll.formula, "(2d8 + 4) × 2 + (d6) × 2");
  assert.equal(roll.breakdown, "(d8: 3 + d8: 5 + 4) × 2 = 24 [Tagliente] · (d6: 2) × 2 = 4 [Fuoco]");
  assert.deepEqual(roll.dice, [
    { sides: 8, result: 3, damageType: "slashing", multiplier: 2 },
    { sides: 8, result: 5, damageType: "slashing", multiplier: 2 },
    { sides: 6, result: 2, damageType: "fire", multiplier: 2 },
  ]);
  assert.deepEqual(roll.modifiers, [{ value: 4, damageType: "slashing", multiplier: 2 }]);
  const [recorded] = setup.calls.recordRoll;
  assert.equal(recorded.total, roll.total);
  assert.equal(recorded.breakdown, roll.breakdown);
  assert.equal(recorded.formula, roll.formula);
  assert.deepEqual(recorded.details.dice.map(d => [d.result, d.multiplier]), [[3, 2], [5, 2], [2, 2]]);
  assert.deepEqual(recorded.details.bonuses, [{ value: 4, damage_type: "slashing", temporary: false, multiplier: 2 }]);
});

test("a doubled flat part counts even when none of the dice double", async () => {
  const setup = installation();
  const body = rollBody({
    formula: undefined, system: "pf2e", kind: "damage",
    parts: [
      { formula: "1d8", damageType: "piercing" },
      { formula: "4", damageType: "piercing", multiplier: 2 },
      { formula: "1d6", damageType: "fire" },
    ],
  });
  const response = await sheetRequest(request("rolls", { method: "POST", body }), "roll", setup.factory);
  assert.equal(response.status, 201);
  const { roll } = await response.json();
  assert.equal(roll.total, 14);
  assert.deepEqual(roll.damageByType, { piercing: 11, fire: 3 });
  assert.ok(roll.dice.every(die => !("multiplier" in die)));
  assert.deepEqual(roll.modifiers, [{ value: 4, damageType: "piercing", multiplier: 2 }]);
});

test("one PF2e part can double without a kind or a damage type, never from a name alone", async () => {
  const setup = installation();
  for (const multiplier of [2, undefined]) {
    const body = rollBody({
      formula: undefined, system: "pf2e", name: "Ignition damage · critical ×2",
      parts: [{ formula: "1d6-1", multiplier }],
    });
    const response = await sheetRequest(request("rolls", { method: "POST", body }), "roll", setup.factory);
    assert.equal(response.status, 201);
    const { roll } = await response.json();
    assert.equal(roll.total, multiplier ? 4 : 2);
    assert.equal(roll.breakdown, multiplier ? "(d6: 3 − 1) × 2 = 4" : "d6: 3 − 1");
    assert.deepEqual(roll.damageByType, multiplier ? { "": 4 } : undefined);
  }
});

test("invalid roll requests are refused before anything is recorded", async () => {
  const parts = (list, extra = {}) => rollBody({ system: "pf2e", formula: undefined, parts: list, ...extra });
  for (const [body, status, code] of [
    [rollBody({ formula: "1d20-1d4" }), 400, "invalid_formula"],
    [rollBody({ formula: "1d20; drop table" }), 400, "invalid_formula"],
    [rollBody({ damageType: "electricity" }), 400, "invalid_damage_type"],
    [rollBody({ system: "pf2e", damageType: "lightning" }), 400, "invalid_damage_type"],
    [rollBody({ system: "pf1e" }), 400, "invalid_request"],
    [parts([{ formula: "1d8", damageType: "slashing" }], { formula: "1d8" }), 400, "invalid_request"],
    [parts([{ formula: "1d8", damageType: "slashing" }], { damageType: "slashing" }), 400, "invalid_request"],
    [parts([]), 400, "invalid_request"],
    [parts({ formula: "1d8" }), 400, "invalid_request"],
    [parts(["1d8"]), 400, "invalid_request"],
    [parts(Array.from({ length: 11 }, () => ({ formula: "1d4" }))), 400, "invalid_request"],
    [parts([{ formula: "2", damageType: "spirit" }]), 400, "invalid_formula"],
    [parts([{ formula: "0" }, { formula: "1d8" }]), 400, "invalid_formula"],
    [parts([{ formula: "30d6" }, { formula: "21d6" }]), 400, "invalid_formula"],
    [parts([{ formula: "1d8", damageType: "thunder" }]), 400, "invalid_damage_type"],
    ...[1, 0, -2, 0.5, 3, "2", true, null, [2], {}].map(multiplier =>
      [parts([{ formula: "1d6", multiplier }]), 400, "invalid_request"]),
    [rollBody({ system: "pf2e", multiplier: 2 }), 400, "invalid_request"],
    [parts([{ formula: "1d6" }], { multiplier: 2 }), 400, "invalid_request"],
    [parts([{ formula: "1d6", multiplier: 2 }], { system: "dnd5e" }), 400, "invalid_request"],
    [parts([{ formula: "1d6", multiplier: 2 }], { kind: "healing" }), 400, "invalid_request"],
    [parts([{ formula: "d20", multiplier: 2 }], { kind: "strike", dc: 20 }), 400, "invalid_request"],
    [parts([{ formula: "2d20", multiplier: 2 }], { kind: "save", keep: "higher" }), 400, "invalid_request"],
    [rollBody({ campaignId: "not-a-uuid" }), 400, "invalid_request"],
    [rollBody({ characterId: undefined }), 400, "invalid_request"],
    [rollBody({ name: 42 }), 400, "invalid_request"],
    ["not json", 400, "invalid_request"],
    [[rollBody()], 400, "invalid_request"],
    [rollBody({ name: "x".repeat(5000) }), 413, "too_large"],
  ]) {
    const setup = installation();
    const response = await sheetRequest(request("rolls", { method: "POST", body }), "roll", setup.factory);
    assert.equal(response.status, status, code);
    assert.deepEqual(await response.json(), { error: code });
    assert.equal(setup.calls.recordRoll.length, 0);
  }
});

test("database refusals become stable error codes; other failures stay generic", async () => {
  for (const [message, status, code] of [
    ["sheet_account_not_found", 403, "no_account"],
    ["sheet_account_ambiguous", 409, "ambiguous_account"],
    ["sheet_not_member", 403, "not_member"],
    ["sheet_character_not_allowed", 403, "character_not_allowed"],
    ["sheet_app_disabled", 404, "not_found"],
  ]) {
    const setup = installation({ recordError: sheetDatabaseError(message) });
    const response = await sheetRequest(request("rolls", { method: "POST", body: rollBody() }), "roll", setup.factory);
    assert.equal(response.status, status, message);
    assert.deepEqual(await response.json(), { error: code });
  }
  const originalError = console.error;
  console.error = () => {};
  try {
    const setup = installation({ recordError: new Error("connection reset with private details") });
    const response = await sheetRequest(request("rolls", { method: "POST", body: rollBody() }), "roll", setup.factory);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: "unavailable" });
  } finally {
    console.error = originalError;
  }
  assert.equal(sheetDatabaseError("something else"), null);
});

test("PF2e checks disclose DC and degree only to the requesting sheet", async () => {
  for (const kind of ["check", "skill", "save", "attack", "strike", "spell", "flat", "perception", "initiative"]) {
    for (const [natural, bonus, dc, degree] of [
      [10, 4, 24, 0], [10, 4, 23, 1], [10, 4, 15, 1], [10, 4, 14, 2],
      [10, 4, 5, 2], [10, 4, 4, 3], [1, 21, 12, 2], [20, 1, 40, 1],
      [20, 1, 21, 3], [1, 1, 20, 0], [1, 4, 0, 1],
    ]) {
      const setup = installation();
      setup.factory().rollDie = () => natural;
      const body = rollBody({ system: "pf2e", formula: `1d20+${bonus}`, kind, dc, degree: 3 - degree });
      const response = await sheetRequest(request("rolls", { method: "POST", body }), "roll", setup.factory);
      assert.equal(response.status, 201);
      const { roll } = await response.json();
      assert.equal(roll.total, natural + bonus);
      assert.deepEqual([roll.kind, roll.dc, roll.degree], [kind, dc, degree]);
      const [logged] = setup.calls.recordRoll;
      for (const key of ["dc", "degree", "kind"]) {
        assert.equal(key in logged, false);
        assert.equal(key in logged.details, false);
      }
    }
  }
});

test("fortune keeps the chosen die in both the record and PF2e degree", async () => {
  for (const keep of ["higher", "lower"]) {
    for (const pair of [[1, 20], [20, 1], [15, 15], [2, 10]]) {
      const setup = installation();
      let count = 0;
      setup.factory().rollDie = () => pair[count++];
      const body = rollBody({ system: "pf2e", formula: "2d20+5-2", kind: "attack", keep, dc: 13 });
      const response = await sheetRequest(request("rolls", { method: "POST", body }), "roll", setup.factory);
      assert.equal(response.status, 201);
      const { roll } = await response.json();
      const die = keep === "higher" ? Math.max(...pair) : Math.min(...pair);
      assert.equal(count, 2);
      assert.deepEqual(roll.dice.map((d) => d.result), pair);
      assert.equal(roll.total, die + 3);
      assert.equal(roll.degree, die === 20 ? 3 : die === 1 ? 0 : die >= 10 ? 2 : 1);
      const [logged] = setup.calls.recordRoll;
      assert.equal(logged.total, die + 3);
      assert.match(logged.formula, keep === "higher" ? /^2d20kh1/ : /^2d20kl1/);
      assert.ok(logged.breakdown.includes(`keep ${keep}: ${die}`));
    }
  }
});

test("an unknown DC stays unknown and damage never grades as a check", async () => {
  for (const kind of ["damage", "healing", "skill", undefined]) {
    const setup = installation();
    const body = rollBody({ system: "pf2e", kind });
    const response = await sheetRequest(request("rolls", { method: "POST", body }), "roll", setup.factory);
    assert.equal(response.status, 201);
    const { roll } = await response.json();
    assert.equal(roll.kind, kind);
    assert.equal("degree" in roll, false);
    assert.equal("dc" in roll, false);
  }
});

test("invalid PF2e check data is rejected before recording a roll", async () => {
  for (const extra of [
    { system: "dnd5e" }, { kind: "unknown" }, { kind: undefined }, { kind: null },
    { dc: "14" }, { dc: 10.1 }, { dc: 10001 }, { dc: -1 }, { dc: null },
    { kind: "damage" }, { kind: "healing" }, { formula: "1d10" }, { formula: "2d20" },
    { keep: "higher" }, { keep: "lower" }, { keep: "first" }, { damageType: "fire" },
    { formula: "1d20+1d4", keep: "higher" },
    { formula: undefined, parts: [{ formula: "d20" }, { formula: "+3" }] },
  ]) {
    const setup = installation();
    const body = rollBody({ system: "pf2e", kind: "save", dc: 14, ...extra });
    const response = await sheetRequest(request("rolls", { method: "POST", body }), "roll", setup.factory);
    assert.equal(response.status, 400, JSON.stringify(body));
    assert.deepEqual(await response.json(), { error: "invalid_request" });
    assert.equal(setup.calls.recordRoll.length, 0);
  }
});
