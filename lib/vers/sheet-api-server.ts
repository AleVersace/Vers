import "server-only";

import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  sheetDatabaseError,
  type SheetApiDependencies,
  type SheetApp,
  type SheetLinkOptions,
  type SheetTargets,
} from "@/lib/vers/sheet-api";
import { secureRollDie } from "@/lib/vers/sheet-roll";
import type { DiceRollLogEntry } from "@/lib/vers/types";

// The sheet API's database access. These functions are executable only with
// the server's secret key and re-check every membership and character rule.
export function sheetApiDependencies(): SheetApiDependencies {
  const admin = getSupabaseAdminClient();
  const failure = (error: { message?: string }) =>
    sheetDatabaseError(error.message) ?? error;

  return {
    async appForOrigin(origin) {
      const { data, error } = await admin.rpc("sheet_app_for_origin", {
        request_origin: origin,
      });
      if (error) throw error;
      return ((data ?? []) as SheetApp[])[0] ?? null;
    },
    async linkOptions(appId, email) {
      const { data, error } = await admin.rpc("sheet_link_options", {
        target_app: appId,
        account_email: email,
      });
      if (error) throw failure(error);
      return data as SheetLinkOptions;
    },
    async targets(appId, email, request) {
      const { data, error } = await admin.rpc("sheet_targets", {
        target_app: appId,
        account_email: email,
        target_campaign: request.campaignId,
        target_character: request.characterId,
      });
      if (error) throw failure(error);
      return data as SheetTargets;
    },
    async writeVitals(appId, email, request) {
      const { vitals } = request;
      const { error } = await admin.rpc("write_sheet_vitals", {
        target_app: appId,
        account_email: email,
        target_campaign: request.campaignId,
        target_character: request.characterId,
        target_share: request.shareId,
        operation: request.operation,
        current_hp: vitals?.hp_current ?? null,
        maximum_hp: vitals?.hp_max ?? null,
        temporary_hp: vitals?.temp_hp ?? null,
        armor: vitals?.armor_class ?? null,
      });
      if (error) throw failure(error);
    },
    async recordRoll(roll) {
      const { data, error } = await admin.rpc("record_sheet_roll", {
        target_app: roll.appId,
        account_email: roll.email,
        target_campaign: roll.campaignId,
        target_character: roll.characterId,
        sheet_roll_name: roll.name,
        sheet_formula: roll.formula,
        sheet_breakdown: roll.breakdown,
        sheet_total: roll.total,
        sheet_details: roll.details,
      });
      if (error) throw failure(error);
      return data as DiceRollLogEntry;
    },
    fetch: (input, init) => fetch(input, init),
    rollDie: secureRollDie,
  };
}
