import type { SupabaseClient } from "@supabase/supabase-js";

export const ASSET_URL_TTL_SECONDS = 15 * 60;
const RENEW_BEFORE_MS = 60_000;
const SIGNING_BATCH_SIZE = 64;
export type AssetUrlLease = { path: string; expiresAt: number };
type AssetBucket = Pick<
  ReturnType<SupabaseClient["storage"]["from"]>,
  "createSignedUrl" | "createSignedUrls"
>;

async function signPaths(bucket: AssetBucket, paths: string[]) {
  const signed = new Map<string, string>();
  const signBatch = async (batch: string[]) => {
    if (batch.length > 1 && bucket.createSignedUrls) {
      const { data, error } = await bucket.createSignedUrls(batch, ASSET_URL_TTL_SECONDS);
      if (!error) {
        // Storage can return partial results, in a different order from the request.
        for (const item of data) {
          if (!item.error && item.path && item.signedUrl) {
            signed.set(item.path, item.signedUrl);
          }
        }
        return;
      }
      // Older self-hosted Storage versions may lack the batch endpoint.
      // Never fan out a rate limit, access denial or service outage.
      if (![404, 405, 501].includes(Number(error.status))) return;
    }

    await Promise.all(batch.map(async (path) => {
      const { data } = await bucket.createSignedUrl(path, ASSET_URL_TTL_SECONDS);
      if (data?.signedUrl) signed.set(path, data.signedUrl);
    }));
  };
  const requests = [];
  for (let index = 0; index < paths.length; index += SIGNING_BATCH_SIZE) {
    requests.push(signBatch(paths.slice(index, index + SIGNING_BATCH_SIZE)));
  }
  await Promise.all(requests);
  return signed;
}

// The regular campaign/scene refresh renews URLs before they expire. Never
// retain a URL after its expiry when authorization or signing fails.
export async function refreshAssetUrls(
  rows: Array<{ id: string; storage_path: string }>,
  urls: Record<string, string>,
  leases: Record<string, AssetUrlLease>,
  bucket: AssetBucket,
  { isCurrent = () => true, now = Date.now() }: {
    isCurrent?: () => boolean;
    now?: number;
  } = {},
) {
  const pending = rows.filter((asset) => {
    const lease = leases[asset.id];
    return (
      !urls[asset.id] ||
      lease?.path !== asset.storage_path ||
      lease.expiresAt <= now + RENEW_BEFORE_MS
    );
  });
  if (!pending.length) return urls;
  const paths = [...new Set(pending.map((asset) => asset.storage_path))];
  const signed = await signPaths(bucket, paths);
  if (!isCurrent()) return urls;

  for (const asset of pending) {
    const lease = leases[asset.id];
    const url = signed.get(asset.storage_path);
    if (url) {
      urls[asset.id] = url;
      leases[asset.id] = { path: asset.storage_path, expiresAt: now + ASSET_URL_TTL_SECONDS * 1000 };
    } else if (lease?.path !== asset.storage_path || lease.expiresAt <= now) {
      delete urls[asset.id];
      delete leases[asset.id];
    }
  }
  return urls;
}
