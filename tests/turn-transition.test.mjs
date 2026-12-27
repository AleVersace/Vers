import assert from "node:assert/strict";
import test from "node:test";
import {
  isNewTurn,
  turnActors,
  TURN_DURATION_MS,
} from "../lib/vers/turn-transition.ts";

const turn = {
  scene_id: "s",
  round: 3,
  current_entry_id: "leader",
  is_running: true,
};

test("a turn starts once, including a new round with a single remaining actor", () => {
  assert.equal(TURN_DURATION_MS, 940);
  assert.equal(isNewTurn(null, turn), false);
  assert.equal(isNewTurn(turn, { ...turn }), false);
  assert.equal(isNewTurn(turn, { ...turn, current_entry_id: null }), false);
  assert.equal(isNewTurn(turn, { ...turn, current_entry_id: "group" }), true);
  assert.equal(isNewTurn(turn, { ...turn, round: 4 }), true);
  assert.equal(isNewTurn(turn, { ...turn, round: 2, current_entry_id: "old" }), false);
  assert.equal(isNewTurn(turn, { ...turn, round: 4, scene_id: "other" }), false);
});

test("only living revealed participants in the current scene receive the astrolabe", () => {
  const entries = [
    { id: "leader", token_id: "a" },
    { id: "group", token_id: null },
    { id: "m1", token_id: "b", group_entry_id: "group" },
    { id: "m2", token_id: "c", group_entry_id: "group" },
    { id: "m3", token_id: "hidden", group_entry_id: "group" },
    { id: "m4", token_id: "dead", group_entry_id: "group" },
    { id: "m5", token_id: "d", group_entry_id: "group", scene_id: "other" },
  ].map(entry => ({ scene_id: "s", ...entry }));
  const shown = ["a", "b", "c", "d", "dead"].map(id => ({ id, is_dead: id === "dead" }));
  const group = { ...turn, current_entry_id: "group" };
  assert.deepEqual([...turnActors(turn, entries, shown)], ["a"]);
  assert.deepEqual([...turnActors(group, entries, shown)], ["b", "c"]);
  assert.equal(turnActors(group, entries, []).size, 0);
  assert.equal(turnActors(null, entries, shown).size, 0);
  assert.equal(turnActors({ ...turn, is_running: false }, entries, shown).size, 0);
  assert.equal(turnActors({ ...turn, current_entry_id: null }, entries, shown).size, 0);
});
