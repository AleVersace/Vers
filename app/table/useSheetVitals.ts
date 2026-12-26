import { useEffect, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isSheetVitals } from "@/lib/vers/sheet-vitals";
import type { SheetVitals, Token } from "@/lib/vers/types";

// Keep private sheet data out of scene state, token edits and broadcasts.
// Only the selected, authorized player token ever needs a snapshot.
export function useSheetVitals(client: SupabaseClient, token: Token | null) {
  const missing = token && (
    token.hp_current == null || token.hp_max == null ||
    token.temp_hp == null || token.armor_class == null
  );
  const tokenId = missing ? token.id : null;
  const characterId = missing ? token.character_id : null;
  // Reselecting a token after a permission or scene change requires a fresh read.
  const selection = useMemo(
    () => tokenId && characterId ? { tokenId, characterId } : null,
    [tokenId, characterId],
  );
  const [snapshot, setSnapshot] = useState<{
    selection: NonNullable<typeof selection>;
    vitals: SheetVitals;
  } | null>(null);

  useEffect(() => {
    if (!selection) return;
    let active = true;
    let timer: number | undefined;
    let request = 0;
    const refresh = async () => {
      window.clearTimeout(timer);
      const current = ++request;
      if (document.hidden) {
        setSnapshot(null);
        return;
      }
      try {
        const { data, error } = await client.rpc("token_sheet_vitals", {
          target_token_id: selection.tokenId,
        });
        if (!active || current !== request) return;
        const vitals = !error && isSheetVitals(data) ? data : null;
        setSnapshot((previous) => {
          if (!vitals) return null;
          if (
            previous?.selection === selection &&
            previous.vitals.hp_current === vitals.hp_current &&
            previous.vitals.hp_max === vitals.hp_max &&
            previous.vitals.temp_hp === vitals.temp_hp &&
            previous.vitals.armor_class === vitals.armor_class
          ) return previous;
          return { selection, vitals };
        });
        // null means no enabled integration or no access. An empty object
        // means that consent can still change while the token is selected.
        if ((!error && data == null) || error?.code === "PGRST202") return;
        timer = window.setTimeout(refresh, error ? 30_000 : 6_000);
      } catch {
        if (!active || current !== request) return;
        setSnapshot(null);
        timer = window.setTimeout(refresh, 30_000);
      }
    };
    void refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [client, selection]);

  return snapshot?.selection === selection ? snapshot.vitals : null;
}
