// Registers, enables or disables a connected character-sheet app. Uses the
// server-only key from .env.local; changes apply immediately, without a deploy.
import { parseArgs } from 'node:util';
import { createClient } from '@supabase/supabase-js';

const usage = `Usage:
  npm run setup:sheet-app -- --name "Example sheets" --auth-url https://project-ref.supabase.co --key PUBLISHABLE_KEY --origin https://sheets.example.com [--origin ...]
  npm run setup:sheet-app -- --name "Example sheets" --disable
  npm run setup:sheet-app -- --name "Example sheets" --enable`;

function fail(message) {
  console.error(message);
  process.exit(1);
}

let options;
try {
  ({ values: options } = parseArgs({
    options: {
      name: { type: 'string' },
      'auth-url': { type: 'string' },
      key: { type: 'string' },
      origin: { type: 'string', multiple: true },
      enable: { type: 'boolean' },
      disable: { type: 'boolean' },
    },
    strict: true,
  }));
} catch (error) {
  fail(`${error.message}\n${usage}`);
}

const missing = ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SECRET_KEY'].filter((key) => !process.env[key]?.trim());
if (missing.length) fail(`Missing configuration: ${missing.join(', ')}`);
const name = options.name?.trim();
if (!name || (options.enable && options.disable)) fail(usage);

// The app's key is sent to its Auth service on every request: it must be the
// public one. A secret key would give this server full access to that project.
function isPublicKey(key) {
  if (/^sb_secret_/i.test(key)) return false;
  if (/^sb_publishable_/i.test(key)) return true;
  const payload = key.split('.')[1];
  if (!payload) return false;
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).role === 'anon';
  } catch {
    return false;
  }
}

const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

if (options.enable || options.disable) {
  const { data, error } = await client.rpc('set_sheet_app_enabled', {
    app_name: name,
    app_enabled: Boolean(options.enable),
  });
  if (error) fail(error.message);
  if (!data) fail('No sheet app has that name.');
  console.log(options.enable ? 'Sheet app enabled.' : 'Sheet app disabled: its requests are now refused.');
} else {
  const authUrl = options['auth-url']?.trim();
  const key = options.key?.trim();
  const origins = options.origin ?? [];
  if (!authUrl || !key || origins.length === 0) fail(usage);
  if (!isPublicKey(key)) fail('Use the app\'s publishable (or legacy anon) key, never a secret or service key.');
  const { error } = await client.rpc('configure_sheet_app', {
    app_name: name,
    app_auth_url: authUrl,
    app_publishable_key: key,
    app_origins: origins,
    app_enabled: true,
  });
  if (error) fail(error.message);
  console.log(`Sheet app configured and enabled for ${origins.length} origin(s).`);
}
