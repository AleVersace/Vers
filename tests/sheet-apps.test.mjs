import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { damageRollBreakdownLines } from "../lib/vers/damage-types.ts";
import { isTokenVisibleThroughFog } from "../lib/vers/fog.ts";
import { parseSheetFormula, rollSheetParts } from "../lib/vers/sheet-roll.ts";
import { asUser, claims, securityDb, CAMPAIGN, OTHER_CAMPAIGN, SCENE, HIDDEN_SCENE } from "./helpers/security-db.mjs";

const id = (n) => `50000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const APP = "Example sheets";
const ORIGIN = "https://sheets.example.com";
const AUTH_URL = "https://sheets-auth.example.com";
const KEY = "sb_publishable_example_key_000000";
const HERO = id(1);
const MASTER_HERO = id(2);
const GOBLIN = id(3);
const STRANGER = id(4);
const FAR_NPC = id(5);
const BENCHED = id(6);
const DETAILS = {
  dice: [{ sides: 20, result: 12, temporary: false, damage_type: "" }],
  bonuses: [{ value: 5, temporary: false, damage_type: "" }],
};

let db;
let appId;

async function asService(fn) {
  await db.exec("set role service_role");
  try { return await fn(); } finally { await db.exec("reset role"); }
}
const service = (sql, params = []) => asService(() => db.query(sql, params));
const configure = (name, origins, enabled = true, key = KEY, authUrl = AUTH_URL) =>
  service("select public.configure_sheet_app($1,$2,$3,$4,$5) as id", [name, authUrl, key, origins, enabled]);
const linkOptions = async (email, app = appId) =>
  (await service("select public.sheet_link_options($1,$2) as options", [app, email])).rows[0].options;
const targets = async (email = "player@example.test", campaign = CAMPAIGN, character = BENCHED) =>
  (await service("select public.sheet_targets($1,$2,$3,$4) as targets", [appId, email, campaign, character])).rows[0].targets;
const strike = { formula: "d20 + 5", breakdown: "d20: 12 + 5", total: 17, details: DETAILS };
const roll = async (email, campaign, character, name = "Strike", result = strike) =>
  (await service(
    "select * from public.record_sheet_roll($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)",
    [appId, email, campaign, character, name, result.formula, result.breakdown, result.total, JSON.stringify(result.details)],
  )).rows[0];

before(async () => {
  db = await securityDb();
  for (const uid of ["master", "player", "outsider"]) {
    await asUser(db, claims(uid), () => db.query("select * from public.bootstrap_current_user()"));
  }
  await db.exec(`
    insert into public.scenes(id,campaign_id,name) values('${SCENE}','${CAMPAIGN}','Active');
    update public.campaigns set player_scene_id='${SCENE}' where id='${CAMPAIGN}';
    insert into public.characters(id,owner_user_id,name,token_storage_path) values
      ('${HERO}','player','Hero','characters/${HERO}/token.png'),
      ('${MASTER_HERO}','master','Master hero','characters/${MASTER_HERO}/token.png'),
      ('${STRANGER}','outsider','Stranger','characters/${STRANGER}/token.png'),
      ('${BENCHED}','player','Benched','characters/${BENCHED}/token.png');
    insert into public.characters(id,owner_user_id,campaign_id,kind,name,token_storage_path) values
      ('${GOBLIN}',null,'${CAMPAIGN}','npc','Goblin','characters/${GOBLIN}/token.png'),
      ('${FAR_NPC}',null,'${OTHER_CAMPAIGN}','npc','Far NPC','characters/${FAR_NPC}/token.png');
    insert into public.tokens(id,scene_id,owner_user_id,created_by_uid,character_id,name)
      values('${id(10)}','${SCENE}','player','master','${HERO}','Hero');
  `);
});
after(async () => { await db?.close(); });

test("an installation that kept an earlier private schema name gets one for sheet apps", async () => {
  const legacy = await securityDb({
    configure: false,
    fixtures: false,
    async beforeMigration(filename, database) {
      if (filename === "202612060001_connected_sheet_apps.sql") {
        await database.exec("alter schema vers_private rename to legacy_private");
      }
    },
  });
  try {
    const { rows } = await legacy.query(`select
      to_regclass('vers_private.sheet_apps')::text as apps,
      to_regclass('legacy_private.installation_settings')::text as kept,
      has_schema_privilege('authenticated', 'vers_private', 'usage') as authenticated,
      has_schema_privilege('anon', 'vers_private', 'usage') as anon`);
    assert.deepEqual(rows[0], {
      apps: "vers_private.sheet_apps",
      kept: "legacy_private.installation_settings",
      authenticated: false,
      anon: false,
    });
  } finally {
    await legacy.close();
  }
});

test("an installation has no connected sheet app until the operator registers one", async () => {
  assert.equal((await service("select * from public.sheet_app_for_origin($1)", [ORIGIN])).rows.length, 0);
  await assert.rejects(linkOptions("player@example.test", id(99)), /sheet_app_disabled/);
});

test("only the server's secret key can configure or use connected sheet apps", async () => {
  for (const role of ["anon", "authenticated"]) {
    await asUser(db, claims("master"), async () => {
      await db.exec(`set role ${role}`);
      for (const sql of [
        `select public.configure_sheet_app('x','${AUTH_URL}','${KEY}',array['${ORIGIN}'])`,
        "select public.set_sheet_app_enabled('x', true)",
        `select * from public.sheet_app_for_origin('${ORIGIN}')`,
        `select public.sheet_link_options('${id(99)}','master@example.test')`,
        `select public.sheet_targets('${id(99)}','master@example.test','${CAMPAIGN}','${MASTER_HERO}')`,
        `select * from public.record_sheet_roll('${id(99)}','master@example.test','${CAMPAIGN}','${MASTER_HERO}','x','d20','d20: 1',1,'{"dice":[],"bonuses":[]}')`,
        "select * from vers_private.sheet_apps",
        "select * from vers_private.sheet_vitals",
        "select public.write_sheet_vitals(null,null,null,null,null,'share',5,10,0,15)",
      ]) {
        await assert.rejects(db.query(sql), /permission denied/, sql);
      }
    });
  }
});

test("registration validates origins, the Auth URL and that the key is public", async () => {
  for (const [origins, key, authUrl] of [
    [["ftp://sheets.example.com"], KEY, AUTH_URL],
    [["https://sheets.example.com/path"], KEY, AUTH_URL],
    [["javascript:alert(1)"], KEY, AUTH_URL],
    [["http://sheets.example.com"], KEY, AUTH_URL],
    [[], KEY, AUTH_URL],
    [[ORIGIN], "sb_secret_example_key_000000000", AUTH_URL],
    [[ORIGIN], "short", AUTH_URL],
    [[ORIGIN], KEY, "https://sheets-auth.example.com/auth/v1"],
  ]) {
    await assert.rejects(configure("Invalid app", origins, true, key, authUrl), undefined, JSON.stringify([origins, key, authUrl]));
  }
  assert.equal((await db.query("select count(*)::int as n from vers_private.sheet_apps")).rows[0].n, 0);

  appId = (await configure(APP, ["HTTPS://Sheets.Example.com/", "http://localhost:3000"])).rows[0].id;
  const stored = (await db.query("select * from vers_private.sheet_apps")).rows[0];
  assert.deepEqual(stored.origins.sort(), ["http://localhost:3000", ORIGIN]);
  assert.equal(stored.auth_url, AUTH_URL);
  const found = (await service("select * from public.sheet_app_for_origin($1)", [ORIGIN])).rows;
  assert.deepEqual(found.map((row) => [row.id, row.name, row.auth_url, row.publishable_key]), [[appId, APP, AUTH_URL, KEY]]);
  assert.equal((await service("select * from public.sheet_app_for_origin($1)", ["https://other.example.com"])).rows.length, 0);
  assert.equal((await configure(APP.toUpperCase(), [ORIGIN])).rows[0].id, appId, "same name updates the same app");
  await configure(APP, [ORIGIN, "http://localhost:3000"]);
});

test("an origin selects one enabled app, and an app can be switched off and on at runtime", async () => {
  await assert.rejects(configure("Second sheets", [ORIGIN]), /already uses one of these origins/);
  await configure("Second sheets", [ORIGIN], false);
  await assert.rejects(service("select public.set_sheet_app_enabled($1,true)", ["Second sheets"]), /already uses/);

  assert.equal((await service("select public.set_sheet_app_enabled($1,false) as ok", [APP])).rows[0].ok, true);
  assert.equal((await service("select * from public.sheet_app_for_origin($1)", [ORIGIN])).rows.length, 0);
  await assert.rejects(linkOptions("player@example.test"), /sheet_app_disabled/);
  await assert.rejects(targets(), /sheet_app_disabled/);
  await assert.rejects(roll("player@example.test", CAMPAIGN, HERO), /sheet_app_disabled/);
  assert.equal((await service("select public.set_sheet_app_enabled($1,true) as ok", [APP])).rows[0].ok, true);
  assert.equal((await service("select * from public.sheet_app_for_origin($1)", [ORIGIN])).rows[0].id, appId);
  assert.equal((await service("select public.set_sheet_app_enabled($1,true) as ok", ["Missing app"])).rows[0].ok, false);
  await db.exec("delete from vers_private.sheet_apps where name = 'Second sheets'");
});

test("link options list the same-email account's campaigns and controllable characters", async () => {
  const player = await linkOptions(" Player@Example.test ");
  assert.deepEqual(player.account, { name: "player" });
  assert.deepEqual(player.campaigns, [{ id: CAMPAIGN, name: "Test campaign", role: "player" }]);
  assert.deepEqual(player.characters.map((c) => [c.name, c.kind, c.campaign_id]), [["Benched", "player", null], ["Hero", "player", null]]);

  const master = await linkOptions("master@example.test");
  assert.deepEqual(master.campaigns, [{ id: CAMPAIGN, name: "Test campaign", role: "master" }]);
  assert.deepEqual(master.characters.map((c) => [c.name, c.kind]), [["Master hero", "player"], ["Goblin", "npc"]]);

  const outsider = await linkOptions("outsider@example.test");
  assert.deepEqual(outsider.campaigns.map((c) => [c.id, c.role]), [[OTHER_CAMPAIGN, "master"]]);
  assert.deepEqual(outsider.characters.map((c) => c.name), ["Stranger", "Far NPC"]);

  await assert.rejects(linkOptions("nobody@example.test"), /sheet_account_not_found/);
  await assert.rejects(linkOptions("not an email"), /sheet_account_not_found/);
});

test("sheet rolls follow the roll log's membership and character rules", async () => {
  const entry = await roll("player@example.test", CAMPAIGN, HERO, "  Strike   with a sword ");
  assert.equal(entry.roller_user_id, "player");
  assert.equal(entry.character_id, HERO);
  assert.equal(entry.actor_name, "Hero");
  assert.equal(entry.roller_name, "player");
  assert.equal(entry.roll_kind, "macro");
  assert.equal(entry.roll_name, "Strike   with a sword");
  assert.equal(entry.scene_id, SCENE);
  assert.equal(entry.total, 17);
  assert.deepEqual(entry.details, { ...DETAILS, sheet_app: APP });

  for (const character of [MASTER_HERO, GOBLIN, STRANGER, FAR_NPC]) {
    await assert.rejects(roll("player@example.test", CAMPAIGN, character), /sheet_character_not_allowed/);
  }
  await assert.rejects(roll("player@example.test", OTHER_CAMPAIGN, HERO), /sheet_not_member/);
  await assert.rejects(roll("nobody@example.test", CAMPAIGN, HERO), /sheet_account_not_found/);

  // A Master rolls for their own character, the campaign's NPCs and any
  // character with a token in the campaign, as at the table.
  for (const character of [MASTER_HERO, GOBLIN, HERO]) {
    assert.equal((await roll("master@example.test", CAMPAIGN, character)).roller_user_id, "master");
  }
  for (const character of [BENCHED, FAR_NPC, STRANGER]) {
    await assert.rejects(roll("master@example.test", CAMPAIGN, character), /sheet_character_not_allowed/);
  }

  const unnamed = await roll("player@example.test", CAMPAIGN, HERO, "   ");
  assert.equal(unnamed.roll_name, "d20 + 5");
});

test("the GM can reconstruct a PF2e critical from the saved roll, including mixed and zero subtotals", async () => {
  const faces = [5, 3, 2];
  const hit = rollSheetParts([
    { formula: parseSheetFormula("d8+3"), damageType: "slashing", multiplier: 2 },
    { formula: parseSheetFormula("d6"), damageType: "slashing" },
    { formula: parseSheetFormula("d4-2"), damageType: "cold", multiplier: 2 },
  ], "pf2e", () => faces.shift());
  const saved = await roll("player@example.test", CAMPAIGN, HERO, "Damage", hit);
  const entry = await asUser(db, claims("master"), async () =>
    (await db.query("select * from public.dice_roll_log where id = $1", [saved.id])).rows[0],
  );
  assert.equal(entry.total, 19);
  assert.equal(entry.breakdown, hit.breakdown);
  assert.deepEqual(entry.details, { ...hit.details, sheet_app: APP });
  const rows = damageRollBreakdownLines(entry.details, label => label, "it");
  assert.deepEqual(rows.map(({ type, subtotal }) => [type, subtotal]), [["cold", 0], ["slashing", 19]]);
});

test("campaign members read sheet rolls through the normal log policy", async () => {
  await asUser(db, claims("player"), async () => {
    const { rows } = await db.query("select actor_name from public.dice_roll_log where campaign_id = $1", [CAMPAIGN]);
    assert.ok(rows.length >= 5);
  });
  await asUser(db, claims("outsider"), async () => {
    assert.equal((await db.query("select * from public.dice_roll_log where campaign_id = $1", [CAMPAIGN])).rows.length, 0);
  });
});

test("a disabled invitation stops sheet rolls and target reads at once", async () => {
  await db.exec(`update public.campaign_access_grants set enabled = false where email = 'player@example.test'`);
  try {
    await assert.rejects(roll("player@example.test", CAMPAIGN, HERO), /sheet_not_member/);
    await assert.rejects(targets(), /sheet_not_member/);
    assert.deepEqual((await linkOptions("player@example.test")).campaigns, []);
  } finally {
    await db.exec(`update public.campaign_access_grants set enabled = true where email = 'player@example.test'`);
  }
  assert.equal((await roll("player@example.test", CAMPAIGN, HERO)).actor_name, "Hero");
});

test("an email shared by two Vers accounts is refused rather than guessed", async () => {
  await db.exec(`
    insert into public.app_users(firebase_uid,email,display_name) values
      ('twin-a','twin@example.test','Twin A'),('twin-b','Twin@Example.test','Twin B');
  `);
  await assert.rejects(linkOptions("twin@example.test"), /sheet_account_ambiguous/);
  await assert.rejects(targets("twin@example.test"), /sheet_account_ambiguous/);
});

// The targets tests also run independently of the app registration test.
async function ensureSheetApp() {
  appId ??= (await configure(APP, [ORIGIN])).rows[0].id;
}

async function prepareTargetScene(context) {
  await ensureSheetApp();
  await db.exec("begin");
  context.after(() => db.exec("rollback"));
}

test("sheet targets require membership and permission to roll for the requesting character", async () => {
  await ensureSheetApp();
  const empty = { scene_id: SCENE, tokens: [] };
  assert.deepEqual(await targets(" Player@Example.test ", CAMPAIGN, BENCHED), empty);
  for (const character of [MASTER_HERO, GOBLIN, HERO]) {
    assert.deepEqual(await targets("master@example.test", CAMPAIGN, character), empty);
  }
  for (const character of [MASTER_HERO, GOBLIN, STRANGER, FAR_NPC, null]) {
    await assert.rejects(targets("player@example.test", CAMPAIGN, character), /sheet_character_not_allowed/);
  }
  for (const character of [BENCHED, FAR_NPC, STRANGER]) {
    await assert.rejects(targets("master@example.test", CAMPAIGN, character), /sheet_character_not_allowed/);
  }
  await assert.rejects(targets("nobody@example.test"), /sheet_account_not_found/);
  await assert.rejects(targets("player@example.test", OTHER_CAMPAIGN), /sheet_not_member/);
  // An invitation alone does not create membership until the user signs in.
  await db.exec(`insert into public.campaign_access_grants(campaign_id,email,role)
    values ('${CAMPAIGN}','outsider@example.test','player')`);
  try {
    await assert.rejects(targets("outsider@example.test", CAMPAIGN, STRANGER), /sheet_not_member/);
  } finally {
    await db.exec(`delete from public.campaign_access_grants where campaign_id='${CAMPAIGN}' and email='outsider@example.test'`);
  }
});

test("sheet targets never fall back to a disabled, unpublished or foreign scene", async (context) => {
  await prepareTargetScene(context);
  await db.exec(`
    update public.scenes set fog_enabled=false, is_enabled=false where id='${SCENE}';
    insert into public.scenes(id,campaign_id,name,fog_enabled) values
      ('${HIDDEN_SCENE}','${CAMPAIGN}','Unpublished',false),
      ('${id(50)}','${OTHER_CAMPAIGN}','Other',false);
    insert into public.tokens(scene_id,created_by_uid,name) values
      ('${HIDDEN_SCENE}','master','Unpublished token'),
      ('${id(50)}','outsider','Other token');
  `);
  for (const invalid of [SCENE, null, id(50)]) {
    await db.query("update public.campaigns set player_scene_id=$1 where id=$2", [invalid, CAMPAIGN]);
    assert.deepEqual(await targets(), { scene_id: null, tokens: [] });
  }
  await db.query("update public.campaigns set player_scene_id=$1 where id=$2", [HIDDEN_SCENE, CAMPAIGN]);
  const live = await targets();
  assert.equal(live.scene_id, HIDDEN_SCENE);
  assert.deepEqual(live.tokens.map(token => token.name), ["Unpublished token"]);
});

test("sheet targets keep token names, duplicate characters and unlinked tokens in player view, even for a GM", async (context) => {
  await prepareTargetScene(context);
  await db.exec(`
    update public.scenes set fog_enabled=false where id='${SCENE}';
    insert into public.tokens(id,scene_id,created_by_uid,character_id,name) values
      ('${id(21)}','${SCENE}','master','${GOBLIN}','Goblin'),
      ('${id(22)}','${SCENE}','master','${HERO}','Hero'),
      ('${id(23)}','${SCENE}','master',null,'anchor'),
      ('${id(24)}','${SCENE}','master','${MASTER_HERO}','Master hero');
    update public.tokens set name='Guard' where character_id='${HERO}';
    update public.tokens set name='Bandit' where character_id='${GOBLIN}';
    insert into public.tokens(id,scene_id,created_by_uid,owner_user_id,name,visible_to_players) values
      ('${id(25)}','${SCENE}','master','player','Private player',false),
      ('${id(26)}','${SCENE}','master','master','Private master',false),
      ('${id(27)}','${SCENE}','master',null,'Hidden',false);
  `);
  const shared = [
    { id: id(23), name: "anchor" },
    { id: id(21), name: "Bandit" },
    { id: id(10), name: "Guard" },
    { id: id(22), name: "Guard" },
    { id: id(24), name: "Master hero" },
  ];
  // BENCHED has no token and the player has never shared vitals.
  assert.deepEqual(await targets(), {
    scene_id: SCENE, tokens: [...shared, { id: id(25), name: "Private player" }],
  });
  assert.deepEqual(await targets("master@example.test", CAMPAIGN, GOBLIN), {
    scene_id: SCENE, tokens: [...shared, { id: id(26), name: "Private master" }],
  });
});

test("sheet targets match table fog for owners, fractional positions and sizes, and partially visible tokens", async (context) => {
  await prepareTargetScene(context);
  await db.exec(`
    update public.tokens set visible_to_players=false where id='${id(10)}';
    insert into public.tokens(id,scene_id,created_by_uid,name,x,y,size) values
      ('${id(31)}','${SCENE}','master','Large',2,3,2),
      ('${id(32)}','${SCENE}','master','Offset',1.5,0.5,1),
      ('${id(33)}','${SCENE}','master','Small',2.5,3.5,0.5),
      ('${id(34)}','${SCENE}','master','Straddling',4.75,2.75,0.5),
      ('${id(35)}','${SCENE}','master','At the edge',0.7000000000000001,1,0.3);
  `);
  const { rows } = await db.query(`
    select id, name, visible_to_players, owner_user_id, x::float8 as x, y::float8 as y, size::float8 as size
    from public.tokens where scene_id=$1 order by lower(name), id
  `, [SCENE]);
  for (const cells of [
    [], ["0:0"], ["1:1"], ["2:1"], ["2:3"], ["3:4"], ["3:3"], ["5:3"], ["4:3", "2:4", "2:4"],
    ["not a cell", "02:3", "2.0:3", "2:3:4"],
  ]) {
    await db.query("update public.scenes set revealed_cells=$1 where id=$2", [cells, SCENE]);
    const revealed = new Set(cells);
    for (const [user, character] of [["player", BENCHED], ["master", GOBLIN]]) {
      const tokens = rows.filter(token =>
        (token.visible_to_players || token.owner_user_id === user) &&
        isTokenVisibleThroughFog(token, true, revealed, false),
      ).map(({ id, name }) => ({ id, name }));
      const result = await targets(`${user}@example.test`, CAMPAIGN, character);
      assert.deepEqual(result, { scene_id: SCENE, tokens }, `${user} with ${JSON.stringify(cells)}`);
    }
  }
});

const share = (operation, { email = "player@example.test", campaign = CAMPAIGN, character = HERO,
  shareId = id(101), hp = 21 } = {}) => service(
    "select public.write_sheet_vitals($1,$2,$3,$4,$5,$6,$7,32,4,19)",
    [appId, email, campaign, character, shareId, operation, hp],
  );
const readVitals = (user, token = id(10)) => asUser(db, claims(user), async () =>
  (await db.query("select public.token_sheet_vitals($1) as vitals", [token])).rows[0].vitals,
);

test("the owner explicitly shares PF2e vitals with their GM without writing token stats or a roll", async () => {
  const counts = () => db.query(`select
    (select count(*) from public.dice_roll_log) as rolls,
    (select jsonb_agg(t) from public.token_stats t) as stats,
    (select jsonb_agg(c) from public.character_stats c) as templates`);
  const original = (await counts()).rows;
  assert.deepEqual(await readVitals("player"), {});
  await assert.rejects(share("sync"), /sheet_share_inactive/);
  await assert.rejects(share("share", { email: "master@example.test" }), /sheet_character_not_allowed/);
  await assert.rejects(share("share", { campaign: OTHER_CAMPAIGN }), /sheet_not_member/);
  await assert.rejects(share("share", { character: GOBLIN }), /sheet_character_not_allowed/);
  await assert.rejects(share("share", { hp: 33 }), /check constraint/);
  await share("share");
  const expected = { hp_current: 21, hp_max: 32, temp_hp: 4, armor_class: 19 };
  assert.deepEqual(await readVitals("player"), expected);
  assert.deepEqual(await readVitals("master"), expected);
  assert.equal(await readVitals("outsider"), null);
  assert.equal(await readVitals("master", id(999)), null);
  await share("sync", { hp: 0 });
  assert.deepEqual(await readVitals("master"), { ...expected, hp_current: 0 });
  await share("revoke");
  assert.deepEqual(await readVitals("master"), {});
  await assert.rejects(share("sync"), /sheet_share_inactive/);
  assert.deepEqual((await counts()).rows, original);
});

test("a stale PF2e link can neither change nor revoke a new share and invitations are rechecked", async () => {
  const replacement = { shareId: id(102), hp: 22 };
  await share("share");
  await share("share", replacement);
  await share("revoke");
  await assert.rejects(share("sync"), /sheet_share_inactive/);
  assert.equal((await readVitals("master")).hp_current, 22);
  await service("select public.set_sheet_app_enabled($1,false)", [APP]);
  try {
    assert.equal(await readVitals("master"), null);
    await assert.rejects(share("sync", replacement), /sheet_app_disabled/);
  } finally {
    await service("select public.set_sheet_app_enabled($1,true)", [APP]);
  }
  await db.exec("update public.campaign_access_grants set enabled=false where email='player@example.test'");
  try {
    assert.deepEqual(await readVitals("master"), {});
    await assert.rejects(share("sync", replacement), /sheet_not_member/);
    await share("revoke", replacement);
  } finally {
    await db.exec("update public.campaign_access_grants set enabled=true where email='player@example.test'");
  }
  assert.deepEqual(await readVitals("player"), {});
});
