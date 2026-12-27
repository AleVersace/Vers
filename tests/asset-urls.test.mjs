import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { refreshAssetUrls } from "../lib/vers/asset-urls.ts";

const row = (id, path = `maps/${id}.png`) => ({ id, storage_path: path });

test("the Storage client signs unique paths in batches and maps mixed results by path", async () => {
  const requests = [];
  const bucket = createClient("https://storage.invalid", "test", {
    accessToken: async () => "test",
    global: {
      async fetch(url, init) {
        assert.equal(new URL(url).pathname, "/storage/v1/object/sign/vers-assets");
        const { paths, expiresIn } = JSON.parse(init.body);
        assert.equal(expiresIn, 900);
        requests.push(paths);
        return Response.json(paths.toReversed().map((path) =>
          path === "maps/4.png"
            ? { path, error: "not found", signedURL: null }
            : { path, error: null, signedURL: `/object/sign/vers-assets/${path}?token=test` },
        ));
      },
    },
  }).storage.from("vers-assets");
  const rows = Array.from({ length: 90 }, (_, i) => row(String(i)));
  rows.push(row("duplicate", "maps/3.png"));
  const urls = {}, leases = {};
  await refreshAssetUrls(rows, urls, leases, bucket, { now: 0 });
  assert.equal(requests.length, 2);
  assert.equal(requests.flat().length, 90);
  assert.equal(urls.duplicate, urls[3]);
  assert.equal(urls[4], undefined);
  assert.equal(leases[4], undefined);
  for (const { id, storage_path } of rows) {
    if (id === "4") continue;
    assert.equal(new URL(urls[id]).pathname, `/storage/v1/object/sign/vers-assets/${storage_path}`);
    assert.deepEqual(leases[id], { path: storage_path, expiresAt: 900_000 });
  }
  await refreshAssetUrls(rows.filter(({ id }) => id !== "4"), urls, leases, bucket, { now: 1 });
  assert.equal(requests.length, 2);
});

test("old Storage endpoints can fall back to single signatures without amplifying denials or outages", async () => {
  for (const status of [404, 405, 501, 401, 403, 429, 500, undefined]) {
    const calls = [];
    const bucket = {
      async createSignedUrls() { return { data: null, error: { status } }; },
      async createSignedUrl(path) {
        calls.push(path);
        return { data: { signedUrl: path } };
      },
    };
    const urls = await refreshAssetUrls([row("a"), row("b")], {}, {}, bucket);
    if ([404, 405, 501].includes(status)) {
      assert.deepEqual(calls, ["maps/a.png", "maps/b.png"]);
      assert.deepEqual(urls, { a: "maps/a.png", b: "maps/b.png" });
    } else {
      assert.deepEqual(calls, []);
      assert.deepEqual(urls, {});
    }
  }
});

test("superseded signatures cannot restore an old image or remove a newer one", async () => {
  const urls = {}, leases = {};
  let release;
  const delayed = new Promise((resolve) => { release = resolve; });
  let current = true;
  const older = refreshAssetUrls([row("a"), row("b")], urls, leases,
    { createSignedUrls: () => delayed }, { isCurrent: () => current, now: 0 });
  current = false;
  await refreshAssetUrls([row("a", "new.png"), row("b")], urls, leases, {
    async createSignedUrls(paths) {
      return { data: paths.map((path) => ({ path, signedUrl: path })) };
    },
  }, { now: 20 });
  release({ data: [{ path: "maps/a.png", signedUrl: "old.png" }] });
  await older;
  assert.deepEqual(urls, { a: "new.png", b: "maps/b.png" });
  assert.equal(leases.a.path, "new.png");
});
