import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import ts from "typescript";
import * as realtime from "../lib/vers/realtime.ts";

// Run the actual table readers and subscription callback with controlled
// responses. No timing assumptions about the network or React scheduling.
const source = readFileSync(new URL("../app/VersTable.tsx", import.meta.url), "utf8");
const ast = ts.createSourceFile("VersTable.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const handlers = new Map();
function visit(node) {
  if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
    handlers.set(node.name.text, node.initializer.getText(ast));
  }
  if (ts.isCallExpression(node)) {
    const [first, filter, callback] = node.arguments;
    if (first?.text === "postgres_changes" && filter?.getText(ast).includes('table: "token_stats"')) {
      handlers.set("onStats", callback.getText(ast));
    }
    if (node.expression.getText(ast) === "useEffect" && filter?.getText(ast) === "[activeSceneId, loadSceneData]") {
      handlers.set("onActivate", first.getText(ast));
    }
  }
  ts.forEachChild(node, visit);
}
visit(ast);
const names = ["activateScene", "loadCampaignData", "loadSceneData", "reconcileRealtimeState", "onActivate", "onStats"];
for (const name of names) assert.ok(handlers.has(name), name);
const code = ts.transpileModule(names.map((name) =>
  `const ${name} = ${handlers.get(name)};`
).join("\n"), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

function setup() {
  const reads = [], queued = [], snapshots = [];
  const rows = {
    campaigns: { id: "c", player_scene_id: "a" },
    scenes: [{ id: "a" }, { id: "b" }],
    tokens: [{ id: "pawn", scene_id: "a", character_id: "hero", x: 1 }],
    token_stats: [{ token_id: "pawn", hp_current: 15 }],
  };
  const hold = new Map();
  const pause = (table) => {
    const gate = Promise.withResolvers();
    hold.set(table, gate.promise);
    return () => gate.resolve();
  };
  const supabase = {
    rpc: async () => ({ data: [] }),
    from(table) {
      const read = {
        select() { return this; }, order() { return this; },
        single() { return this; }, maybeSingle() { return this; },
        eq(field, id) { if (field === "scene_id") this.sceneId = id; return this; },
        in() { return this; },
        async then(resolve) {
          reads.push([table, this.sceneId]);
          let data = structuredClone(rows[table] ?? []);
          if (this.sceneId) data = data.filter((r) => r.scene_id === this.sceneId);
          const gate = hold.get(table);
          hold.delete(table);
          if (gate) await gate;
          resolve({ data });
        },
      };
      return read;
    },
  };
  const ref = (current) => ({ current });
  const noop = () => {};
  const ctx = {
    ...realtime, supabase, useCallback: (fn) => fn, playerView: true,
    user: { uid: "player" }, initialChoice: { campaign: rows.campaigns },
    activeSceneIdRef: ref(null), sceneLoadClaimedRef: ref(false), sceneTokenIdsRef: ref([]),
    sceneLoadSequenceRef: ref(0), campaignLoadSequenceRef: ref(0), openingCampaignReadRef: ref(null),
    tableLifecycleActiveRef: ref(true), assetUrlsRef: ref({}), tokensRef: ref([]),
    realtimeLoadersRef: ref(null), fogStateTrackerRef: ref({ captureReadVersion: noop, apply: (_, s) => s }),
    optimisticTokenPatchesRef: ref(new Map()), pendingTokenPatchesRef: ref(new Map()),
    inFlightTokenPatchesRef: ref(new Map()), tokenValuesMatch: Object.is,
    signAssetUrls: async () => ({}), normalizeScene: (s) => s, normalizeToken: (t) => t,
    normalizeSceneAssetPlacement: (a) => a, EMPTY_TOKEN_STATS: {}, EMPTY_CHARACTER_STATS: {},
    setCampaign: noop, setAssets: noop, setCharacters: noop, setCampaignNpcs: noop,
    setMembers: noop, setIsMaster: noop, setScenes: noop, setSceneAssets: noop,
    setSceneCharacters: noop, setDrawings: noop, setInitiative: noop, setInitiativeState: noop,
    setSelectedTokenId: noop, setInspectedTokenId: noop, setSelectedTokenIds: noop,
    setSelectedSceneAssetId: noop, setTokens: (tokens) => snapshots.push(tokens),
    setActiveSceneId: noop, setLoading: noop, setError: assert.fail,
    cancelled: false, attempt: 1, connectionAttempt: 1, rowString: (row, key) => row[key],
    markDatabaseActivity: noop, queueRefreshForAttempt: (items) => queued.push(...items),
  };
  const api = new Function(...Object.keys(ctx),
    `let activeSceneId; ${code}
    return { ${names.join(",")}, render() { activeSceneId = activeSceneIdRef.current; onActivate(); } };`
  )(...Object.values(ctx));
  const success = async () => true;
  ctx.realtimeLoadersRef.current = {
    ...api, loadDiceRollLog: success, loadCharacterMacros: success, loadMacroCategories: success,
  };
  return { ...api, ctx, rows, pause, reads, queued, snapshots };
}

test("the first map can paint without cancelling the fresh post-join snapshot", async () => {
  const app = setup();
  const opening = app.loadCampaignData();
  await Promise.resolve();
  app.rows.campaigns.player_scene_id = "b";
  const release = app.pause("campaigns");
  const joined = app.reconcileRealtimeState(() => true);
  assert.equal((await opening).current, false);
  assert.equal(app.ctx.activeSceneIdRef.current, "a");
  app.render();
  release();
  assert.equal(await joined, true);
  app.render();
  await setImmediate();
  assert.equal(app.ctx.activeSceneIdRef.current, "b");
  assert.deepEqual(app.reads.filter(([table]) => table === "tokens"), [["tokens", "b"]]);
});

test("a hung opening read does not block the join or overwrite it on late arrival", async () => {
  const app = setup();
  const release = app.pause("scenes");
  const opening = app.loadCampaignData();
  await setImmediate();
  app.rows.campaigns.player_scene_id = "b";
  assert.equal(await app.reconcileRealtimeState(() => true), true);
  release();
  assert.equal((await opening).current, false);
  assert.equal(app.ctx.activeSceneIdRef.current, "b");
});

test("activation without a socket loads once, including stats events before the first render", async () => {
  const app = setup();
  const release = app.pause("token_stats");
  await app.loadCampaignData();
  app.render();
  app.render();
  await setImmediate();
  assert.equal(app.reads.filter(([name]) => name === "tokens").length, 1);
  assert.equal(app.reads.filter(([name]) => name === "characters").length, 3,
    "linked characters start before stats finish");
  assert.deepEqual(app.snapshots, []);
  for (const id of ["other", "pawn"]) app.onStats({ new: { token_id: id }, old: {} });
  assert.deepEqual(app.queued, ["scene"]);
  release();
  await setImmediate();
  assert.equal(app.snapshots[0][0].hp_current, 15);
});

test("a scene switch invalidates outstanding requests and retries target the new map", async () => {
  const app = setup();
  const release = app.pause("tokens");
  const joined = app.reconcileRealtimeState(() => true);
  await setImmediate();
  app.activateScene("b");
  release();
  assert.equal(await joined, true);
  assert.equal(await app.loadSceneData("a"), false);
  assert.deepEqual(app.snapshots, [[]]);
  assert.equal(app.reads.some(([name]) => name === "token_stats"), false);
});

test("a local move still being saved survives the first authoritative scene snapshot", async () => {
  const app = setup();
  app.ctx.optimisticTokenPatchesRef.current.set("pawn", { x: 8 });
  app.ctx.pendingTokenPatchesRef.current.set("pawn", { x: 8 });
  assert.equal(await app.reconcileRealtimeState(() => true), true);
  assert.equal(app.snapshots[0][0].x, 8);
  assert.equal(app.snapshots[0][0].hp_current, 15);
  app.ctx.pendingTokenPatchesRef.current.clear();
  app.rows.tokens[0].x = 8;
  assert.equal(await app.loadSceneData("a"), true);
  assert.equal(app.ctx.optimisticTokenPatchesRef.current.size, 0);
});

test("leaving the table stops the opening read before signing or painting", async () => {
  const app = setup();
  app.rows.assets = [{ id: "m", storage_path: "maps/m.png" }];
  const release = app.pause("assets");
  const opening = app.loadCampaignData();
  await setImmediate();
  app.ctx.tableLifecycleActiveRef.current = false;
  release();
  assert.equal((await opening).current, false);
  assert.equal(app.ctx.activeSceneIdRef.current, null);
});
