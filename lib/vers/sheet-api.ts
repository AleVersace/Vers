import type { DiceRollLogEntry, RollSystem, SheetVitals } from "./types";
import { damageRollGroups } from "./damage-types.ts";
import { sheetCheck, sheetDegree, type SheetCheck } from "./sheet-check.ts";
import { isSheetVitals } from "./sheet-vitals.ts";
import {
  parseSheetFormula,
  rollSheetParts,
  SHEET_ROLL_MAX_DICE,
  SHEET_ROLL_MAX_PARTS,
  sheetDamageType,
  sheetRollSystem,
  type SheetRollPart,
} from "./sheet-roll.ts";
import {
  googleVerifiedSheetEmail,
  verifiedSheetEmail,
  type SheetAuthSettings,
  type SheetAuthUser,
} from "./sheet-identity.ts";

// The optional API for connected character sheets (see docs/SHEET-APPS.md).
// It is closed unless the operator registered the requesting browser origin:
// every other request gets a bare 404, exactly like a route that is missing.

export interface SheetApp {
  id: string;
  name: string;
  auth_url: string;
  publishable_key: string;
}

export interface SheetLinkOptions {
  account: { name: string };
  campaigns: Array<{ id: string; name: string; role: "master" | "player" }>;
  characters: Array<{
    id: string;
    name: string;
    kind: "player" | "npc";
    campaign_id: string | null;
  }>;
}

interface SheetDestination {
  campaignId: string;
  characterId: string;
}

export interface SheetTargets {
  scene_id: string | null;
  tokens: Array<{ id: string; name: string }>;
}

export interface SheetRollRecord extends SheetDestination {
  appId: string;
  email: string;
  name: string;
  formula: string;
  breakdown: string;
  total: number;
  details: DiceRollLogEntry["details"];
}

interface VitalsRequest extends SheetDestination {
  shareId: string;
  operation: "share" | "sync" | "revoke";
  vitals: SheetVitals | null;
}

export interface SheetApiDependencies {
  appForOrigin(origin: string): Promise<SheetApp | null>;
  linkOptions(appId: string, email: string): Promise<SheetLinkOptions>;
  targets(appId: string, email: string, request: SheetDestination): Promise<SheetTargets>;
  recordRoll(roll: SheetRollRecord): Promise<DiceRollLogEntry>;
  writeVitals(appId: string, email: string, request: VitalsRequest): Promise<void>;
  fetch: typeof fetch;
  rollDie(sides: number): number;
}

export class SheetApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string) {
    super(code);
    this.name = "SheetApiError";
    this.status = status;
    this.code = code;
  }
}

// Exceptions raised by the database functions, as API errors.
const DATABASE_ERRORS: Record<string, [number, string]> = {
  sheet_app_disabled: [404, "not_found"],
  sheet_account_not_found: [403, "no_account"],
  sheet_account_ambiguous: [409, "ambiguous_account"],
  sheet_not_member: [403, "not_member"],
  sheet_character_not_allowed: [403, "character_not_allowed"],
  sheet_share_inactive: [409, "share_inactive"],
};

export function sheetDatabaseError(message: unknown): SheetApiError | null {
  const known =
    typeof message === "string" ? DATABASE_ERRORS[message.trim()] : undefined;
  return known ? new SheetApiError(known[0], known[1]) : null;
}

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BODY_BYTES = 4096;
const MAX_ROLL_NAME_LENGTH = 80;
const AUTH_TIMEOUT_MS = 8000;
const SETTINGS_TTL_MS = 5 * 60_000;

const corsHeaders = (origin: string) => ({
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Max-Age": "600",
  "Cache-Control": "no-store",
  Vary: "Origin",
});

const closed = (status = 404) =>
  new Response(null, {
    status,
    headers: { "Cache-Control": "no-store", Vary: "Origin" },
  });

const json = (origin: string, status: number, body: unknown) =>
  Response.json(body, { status, headers: corsHeaders(origin) });

type Resolved =
  | { response: Response }
  | { origin: string; app: SheetApp; dependencies: SheetApiDependencies };

async function resolveApp(
  request: Request,
  createDependencies: () => SheetApiDependencies,
): Promise<Resolved> {
  const origin = request.headers.get("origin");
  if (!origin) return { response: closed() };
  let dependencies: SheetApiDependencies;
  try {
    dependencies = createDependencies();
  } catch (error) {
    console.error("Sheet apps are unavailable on this server", error);
    return { response: closed() };
  }
  let app: SheetApp | null;
  try {
    app = await dependencies.appForOrigin(origin);
  } catch (error) {
    console.error("Sheet app lookup failed", error);
    return { response: closed(503) };
  }
  return app ? { origin, app, dependencies } : { response: closed() };
}

const bearerToken = (request: Request) =>
  /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization")?.trim() ?? "")
    ?.[1] ?? null;

const settingsCache = new Map<
  string,
  { settings: SheetAuthSettings; expires: number }
>();

async function authSettings(
  app: SheetApp,
  fetchImpl: typeof fetch,
): Promise<SheetAuthSettings | null> {
  const key = `${app.auth_url}\n${app.publishable_key}`;
  const cached = settingsCache.get(key);
  if (cached && cached.expires > Date.now()) return cached.settings;
  try {
    const response = await fetchImpl(`${app.auth_url}/auth/v1/settings`, {
      headers: { apikey: app.publishable_key },
      cache: "no-store",
      signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const settings = (await response.json()) as SheetAuthSettings;
    settingsCache.set(key, { settings, expires: Date.now() + SETTINGS_TTL_MS });
    return settings;
  } catch {
    return null;
  }
}

/** Asks the app's own Auth service who the token belongs to. */
async function verifiedEmail(
  app: SheetApp,
  token: string | null,
  fetchImpl: typeof fetch,
): Promise<string> {
  if (!token) throw new SheetApiError(401, "missing_token");
  let response: Response;
  try {
    response = await fetchImpl(`${app.auth_url}/auth/v1/user`, {
      headers: {
        apikey: app.publishable_key,
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
    });
  } catch {
    throw new SheetApiError(502, "sheet_auth_unavailable");
  }
  if (response.status === 401 || response.status === 403) {
    throw new SheetApiError(401, "invalid_token");
  }
  if (!response.ok) throw new SheetApiError(502, "sheet_auth_unavailable");
  const user = (await response.json().catch(() => null)) as SheetAuthUser | null;
  const email =
    googleVerifiedSheetEmail(user) ??
    verifiedSheetEmail(user, await authSettings(app, fetchImpl));
  if (!email) throw new SheetApiError(403, "unverified_email");
  return email;
}

async function readJson(request: Request): Promise<unknown> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    throw new SheetApiError(413, "too_large");
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
    throw new SheetApiError(413, "too_large");
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new SheetApiError(400, "invalid_request");
  }
}

const rollName = (value: unknown) =>
  typeof value === "string"
    ? Array.from(value.replace(/\s+/g, " ").trim())
        .slice(0, MAX_ROLL_NAME_LENGTH)
        .join("")
        .trim()
    : "";

interface RollRequest extends SheetDestination {
  name: string;
  system: RollSystem;
  parts: SheetRollPart[];
  check?: SheetCheck;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

function targetsRequest(request: Request): SheetDestination {
  const params = new URL(request.url).searchParams;
  const id = (key: string) => {
    const values = params.getAll(key);
    if (values.length !== 1 || !UUID.test(values[0])) {
      throw new SheetApiError(400, "invalid_request");
    }
    return values[0].toLowerCase();
  };
  return { campaignId: id("campaignId"), characterId: id("characterId") };
}

function vitalsRequest(body: unknown): VitalsRequest {
  if (!isObject(body)) throw new SheetApiError(400, "invalid_request");
  const { campaignId, characterId, shareId, operation, vitals } = body;
  if (
    body.system !== "pf2e" ||
    typeof campaignId !== "string" || !UUID.test(campaignId) ||
    typeof characterId !== "string" || !UUID.test(characterId) ||
    typeof shareId !== "string" || !UUID.test(shareId) ||
    (operation !== "share" && operation !== "sync" && operation !== "revoke")
  ) throw new SheetApiError(400, "invalid_request");

  const target = { campaignId, characterId, shareId };
  if (operation === "revoke") {
    if (vitals !== undefined) throw new SheetApiError(400, "invalid_request");
    return { ...target, operation, vitals: null };
  }
  if (!isObject(vitals)) throw new SheetApiError(400, "invalid_vitals");
  const snapshot = {
    hp_current: vitals.hpCurrent,
    hp_max: vitals.hpMax,
    temp_hp: vitals.tempHp,
    armor_class: vitals.armorClass,
  };
  if (!isSheetVitals(snapshot)) throw new SheetApiError(400, "invalid_vitals");
  return { ...target, operation, vitals: snapshot };
}

/** One formula and its damage type; a part of several may be a flat number. */
function rollPart(
  value: unknown,
  system: RollSystem,
  part: boolean,
): SheetRollPart {
  if (!isObject(value)) throw new SheetApiError(400, "invalid_request");
  const formula = parseSheetFormula(value.formula, { part });
  if (!formula) throw new SheetApiError(400, "invalid_formula");
  const damageType = sheetDamageType(value.damageType, system);
  if (damageType === null) throw new SheetApiError(400, "invalid_damage_type");
  const { multiplier } = value;
  if (multiplier !== undefined && multiplier !== 2) {
    throw new SheetApiError(400, "invalid_request");
  }
  return { formula, damageType, multiplier };
}

function rollRequest(body: unknown): RollRequest {
  if (!isObject(body)) throw new SheetApiError(400, "invalid_request");
  const { campaignId, characterId, name, formula, damageType, parts } = body;
  const system = sheetRollSystem(body.system);
  if (
    typeof campaignId !== "string" ||
    !UUID.test(campaignId) ||
    typeof characterId !== "string" ||
    !UUID.test(characterId) ||
    (name !== undefined && name !== null && typeof name !== "string") ||
    body.multiplier !== undefined ||
    !system
  ) {
    throw new SheetApiError(400, "invalid_request");
  }
  // Either one formula (with its damage type), or damage in parts by type.
  let rolled: SheetRollPart[];
  if (parts === undefined) {
    rolled = [rollPart({ formula, damageType }, system, false)];
  } else {
    if (
      formula !== undefined ||
      damageType !== undefined ||
      !Array.isArray(parts) ||
      parts.length === 0 ||
      parts.length > SHEET_ROLL_MAX_PARTS
    ) {
      throw new SheetApiError(400, "invalid_request");
    }
    rolled = parts.map((part) => rollPart(part, system, true));
    if (
      rolled.some((part) => part.multiplier === 2) &&
      (system !== "pf2e" || (body.kind !== undefined && body.kind !== "damage"))
    ) {
      throw new SheetApiError(400, "invalid_request");
    }
    const dice = rolled.reduce(
      (count, part) => count + part.formula.dice.length,
      0,
    );
    if (dice === 0 || dice > SHEET_ROLL_MAX_DICE) {
      throw new SheetApiError(400, "invalid_formula");
    }
  }
  const check = sheetCheck(body, rolled);
  if (check === null) throw new SheetApiError(400, "invalid_request");
  return {
    check,
    campaignId: campaignId.toLowerCase(),
    characterId: characterId.toLowerCase(),
    name: rollName(name),
    system,
    parts: rolled,
  };
}

const presentLinkOptions = (app: SheetApp, options: SheetLinkOptions) => ({
  app: app.name,
  account: { name: options?.account?.name ?? "" },
  campaigns: (options?.campaigns ?? []).map(({ id, name, role }) => ({
    id,
    name,
    role,
  })),
  characters: (options?.characters ?? []).map(
    ({ id, name, kind, campaign_id }) => ({
      id,
      name,
      kind,
      campaignId: campaign_id,
    }),
  ),
});

const presentRoll = (entry: DiceRollLogEntry, check?: SheetCheck) => {
  const dice = entry.details?.dice ?? [];
  const bonuses = entry.details?.bonuses ?? [];
  const multiplied = dice.some((die) => die.multiplier === 2) ||
    bonuses.some((bonus) => bonus.multiplier === 2);
  const natural = check?.keep
    ? (check.keep === "higher" ? Math.max : Math.min)(...dice.map((d) => d.result))
    : dice[0]?.result;
  return {
    ...check,
    ...(check?.dc !== undefined && dice.length && natural !== undefined
      ? { degree: sheetDegree(entry.total, check.dc, natural) }
      : {}),
    id: entry.id,
    campaignId: entry.campaign_id,
    characterId: entry.character_id,
    actorName: entry.actor_name,
    rollerName: entry.roller_name,
    name: entry.roll_name,
    formula: entry.formula,
    breakdown: entry.breakdown,
    total: entry.total,
    system: entry.details?.system ?? "dnd5e",
    damageByType: multiplied
      ? Object.fromEntries(damageRollGroups(entry.details).map(({ type, subtotal }) => [type, subtotal]))
      : undefined,
    dice: dice.map(({ sides, result, damage_type, multiplier }) => ({
      sides,
      result,
      multiplier,
      damageType: damage_type ?? "",
    })),
    modifiers: bonuses.map(({ value, damage_type, multiplier }) => ({
      value,
      multiplier,
      damageType: damage_type ?? "",
    })),
    createdAt: entry.created_at,
  };
};

/** CORS preflight: allowed only for a registered app's origin. */
export async function sheetPreflight(
  request: Request,
  createDependencies: () => SheetApiDependencies,
): Promise<Response> {
  const resolved = await resolveApp(request, createDependencies);
  if ("response" in resolved) return resolved.response;
  return new Response(null, {
    status: 204,
    headers: corsHeaders(resolved.origin),
  });
}

/**
 * GET link: the signed-in user's Vers account, campaigns and characters.
 * GET targets: token IDs and names in the published scene's player view.
 * POST vitals: opt in, update a current link or revoke it without rolling.
 * POST roll: rolls { campaignId, characterId, name, system?, formula,
 * damageType? } or, for damage of several types, { ..., parts: [{ formula,
 * damageType?, multiplier? }] } on the server and records it in the campaign's roll log.
 */
export async function sheetRequest(
  request: Request,
  action: "link" | "targets" | "roll" | "vitals",
  createDependencies: () => SheetApiDependencies,
): Promise<Response> {
  const resolved = await resolveApp(request, createDependencies);
  if ("response" in resolved) return resolved.response;
  const { origin, app, dependencies } = resolved;
  try {
    const email = await verifiedEmail(
      app,
      bearerToken(request),
      dependencies.fetch,
    );
    if (action === "link") {
      const options = await dependencies.linkOptions(app.id, email);
      return json(origin, 200, presentLinkOptions(app, options));
    }
    if (action === "targets") {
      const { scene_id, tokens } = await dependencies.targets(
        app.id, email, targetsRequest(request),
      );
      return json(origin, 200, {
        sceneId: scene_id,
        tokens: scene_id === null ? [] : tokens.map(({ id, name }) => ({ id, name })),
      });
    }
    if (action === "vitals") {
      const input = vitalsRequest(await readJson(request));
      await dependencies.writeVitals(app.id, email, input);
      return json(origin, 200, { shared: input.operation !== "revoke" });
    }
    const input = rollRequest(await readJson(request));
    const rolled = rollSheetParts(
      input.parts,
      input.system,
      dependencies.rollDie,
      input.check?.keep,
    );
    const entry = await dependencies.recordRoll({
      appId: app.id,
      email,
      campaignId: input.campaignId,
      characterId: input.characterId,
      name: input.name,
      ...rolled,
    });
    return json(origin, 201, { roll: presentRoll(entry, input.check) });
  } catch (error) {
    if (error instanceof SheetApiError) {
      return json(origin, error.status, { error: error.code });
    }
    console.error("Sheet request failed", error);
    return json(origin, 503, { error: "unavailable" });
  }
}
