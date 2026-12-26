import { useEffect, useState, useSyncExternalStore } from "react";
import { isHudShortcut } from "@/lib/vers/table-hud";

const compactQuery = "(max-width: 959px)";
const isCompact = () => window.matchMedia(compactQuery).matches;
const subscribe = (notify: () => void) => {
  const media = window.matchMedia(compactQuery);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
};

// Only the presentation changes. The viewport, dock state and all gestures stay mounted.
export function useTableHud(blocked: boolean) {
  const [hidden, setHidden] = useState(false);
  const compact = useSyncExternalStore(subscribe, isCompact, () => false);
  useEffect(() => {
    if (blocked) return;
    function keyDown(event: KeyboardEvent) {
      if (!isHudShortcut(event)) return;
      event.preventDefault();
      setHidden((current) => !current);
    }
    window.addEventListener("keydown", keyDown);
    return () => window.removeEventListener("keydown", keyDown);
  }, [blocked]);
  return { hidden, compact };
}
