import { drawAstrolabe, drawTurnThread, SEAL_SIZE, type TurnPortrait } from "./turn-art.ts";
import type { InitiativeEntry, InitiativeState, Token } from "./types";

export const TURN_DURATION_MS = 940;
const THREAD_DURATION_MS = 583;
const SEAL_START_MS = 192;

export type TurnPosition = Pick<InitiativeState, "scene_id" | "round" | "current_entry_id">;

// Mounting a scene, receiving the optimistic update back from Supabase, or
// opening the HUD again must never announce a turn a second time.
export function isNewTurn(previous: TurnPosition | null, current: TurnPosition) {
  return (
    !!previous?.current_entry_id &&
    !!current.current_entry_id &&
    previous.scene_id === current.scene_id &&
    (current.round > previous.round ||
      (current.round === previous.round && previous.current_entry_id !== current.current_entry_id))
  );
}

export function turnActors(
  state: InitiativeState | null,
  entries: InitiativeEntry[],
  revealedTokens: Token[],
) {
  const ids = new Set<string>();
  if (!state?.is_running || !state.current_entry_id) return ids;
  const visible = new Set(revealedTokens.filter((token) => !token.is_dead).map((token) => token.id));
  for (const entry of entries) {
    if (
      entry.scene_id === state.scene_id &&
      entry.token_id &&
      visible.has(entry.token_id) &&
      (entry.group_entry_id ?? entry.id) === state.current_entry_id
    ) {
      ids.add(entry.token_id);
    }
  }
  return ids;
}

function portrait(card: HTMLElement, bounds: DOMRect): TurnPortrait {
  const frame = (card.querySelector(".v-frame") ?? card).getBoundingClientRect();
  return {
    x: frame.left - bounds.left + frame.width / 2,
    y: frame.top - bounds.top + frame.height / 2,
    w: frame.width,
    h: frame.height,
    foot: card.getBoundingClientRect().bottom - bounds.top + 3.5,
  };
}

// Read the rail after TurnOrder has scrolled the new portrait into view.
// A previous portrait beyond the rail must not draw over unrelated controls.
function renderThread(
  context: CanvasRenderingContext2D,
  rail: HTMLElement,
  previous: HTMLElement | undefined,
  current: HTMLElement,
  round: Element | null,
  elapsed: number,
) {
  const canvas = context.canvas;
  const bounds = canvas.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  const track = rail.getBoundingClientRect();
  const to = portrait(current, bounds);
  const from = previous ? portrait(previous, bounds) : { ...to };
  from.x = Math.min(track.right - bounds.left, Math.max(track.left - bounds.left, from.x));
  const counter = round?.getBoundingClientRect();
  context.clearRect(0, 0, canvas.width, canvas.height);
  if (
    elapsed >= THREAD_DURATION_MS ||
    !to.w ||
    to.x < track.left - bounds.left ||
    to.x > track.right - bounds.left
  )
    return;
  context.save();
  context.scale(canvas.width / bounds.width, canvas.height / bounds.height);
  drawTurnThread(
    context,
    elapsed / THREAD_DURATION_MS,
    from,
    to,
    counter && {
      x: counter.left - bounds.left + counter.width / 2,
      y: counter.top - bounds.top + counter.height / 2,
    },
  );
  context.restore();
}

export function animateTurn(rail: HTMLElement, previous: TurnPosition, next: TurnPosition) {
  const table = rail.closest(".vers-shell");
  const strip = rail.closest(".v-turns");
  const target = rail.querySelector<HTMLElement>('[aria-current="true"]');
  const thread = strip?.querySelector<HTMLCanvasElement>(".v-turn-thread");
  if (
    !table ||
    !target ||
    !thread ||
    document.hidden ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;

  const oldCard = Array.from(rail.querySelectorAll<HTMLElement>("[data-turn-entry]")).find(
    (card) => card.dataset.turnEntry === previous.current_entry_id,
  );
  const counter = previous.round !== next.round ? strip?.querySelector(".v-round strong") : null;
  const scale = Math.min(2, window.devicePixelRatio || 1);
  thread.width = Math.ceil(thread.clientWidth * scale);
  thread.height = Math.ceil(thread.clientHeight * scale);
  const header = thread.getContext("2d");
  // One small drawing for the entire group, independent of board size and zoom.
  // Each copy is a child of its token, so it follows pan, drag and fog clipping.
  const seals = Array.from(table.querySelectorAll<HTMLCanvasElement>(".v-turn-seal"))
    .map((canvas) => {
      canvas.width = canvas.height = SEAL_SIZE * 2;
      return canvas.getContext("2d");
    })
    .filter((ctx): ctx is CanvasRenderingContext2D => !!ctx);
  let frame: number;
  let headerFinished = false;
  const start = performance.now();

  const stop = () => {
    cancelAnimationFrame(frame);
    // Resetting the backing stores also clears a cancelled frame on rapid clicks.
    thread.width = thread.height = 1;
    for (const { canvas } of seals) canvas.width = canvas.height = 1;
  };
  const draw = (now: number) => {
    const elapsed = Math.max(0, now - start);
    if (elapsed >= TURN_DURATION_MS || document.hidden || !target.isConnected) {
      stop();
      return;
    }
    if (header && !headerFinished) {
      renderThread(header, rail, oldCard, target, counter ?? null, elapsed);
      headerFinished = elapsed >= THREAD_DURATION_MS;
    }
    if (seals.length && elapsed >= SEAL_START_MS) {
      const first = seals[0];
      first.setTransform(2, 0, 0, 2, 0, 0);
      first.clearRect(0, 0, SEAL_SIZE, SEAL_SIZE);
      drawAstrolabe(first, (elapsed - SEAL_START_MS) / (TURN_DURATION_MS - SEAL_START_MS));
      for (let i = 1; i < seals.length; i++) {
        const copy = seals[i];
        copy.clearRect(0, 0, copy.canvas.width, copy.canvas.height);
        copy.drawImage(first.canvas, 0, 0);
      }
    }
    frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);
  return stop;
}
