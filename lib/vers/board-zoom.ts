type Point = { x: number; y: number };
type Viewport = { zoom: number; pan: Point };

export const MIN_BOARD_ZOOM = 0.25;
export const MAX_BOARD_ZOOM = 8;

/** Keep the same board point under the pointer or the zoom buttons' anchor. */
export function zoomBoardAt(view: Viewport, anchor: Point, delta: number): Viewport {
  if (!delta) return view;
  // Preserve the original increments up to 200%. After that, ten + clicks
  // double the scale and the same number of − clicks retraces the path.
  const level = view.zoom <= 2 ? view.zoom : 2 + Math.log2(view.zoom / 2);
  const next = level + delta;
  const scale = next <= 2 ? next : 2 * 2 ** (next - 2);
  // Snap away floating-point drift at the limits so the controls disable exactly there.
  const zoom = scale >= MAX_BOARD_ZOOM - 1e-10
    ? MAX_BOARD_ZOOM
    : scale <= MIN_BOARD_ZOOM + 1e-10 ? MIN_BOARD_ZOOM : scale;
  if (zoom === view.zoom) return view;

  const ratio = zoom / view.zoom;
  return {
    zoom,
    pan: {
      x: anchor.x - (anchor.x - view.pan.x) * ratio,
      y: anchor.y - (anchor.y - view.pan.y) * ratio,
    },
  };
}
