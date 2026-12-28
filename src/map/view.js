/**
 * Where the map is looking. A view is {x, y, zoom}: the spot in the middle of the screen, in map
 * units, and how close up it is.
 */
import { BASE_ZOOM, scaleAt } from '../lib/projection.js';

export const NO_PADDING = { left: 0, right: 0, top: 0, bottom: 0 };

/** The view that fits a box on screen, clear of whatever covers the edges. */
export function viewFitting(box, width, height, padding = NO_PADDING) {
  const { left, right, top, bottom } = padding;
  const scale = Math.min(
    (width - left - right) / (box[2] - box[0]),
    (height - top - bottom) / (box[3] - box[1]),
  );
  return {
    x: (box[0] + box[2]) / 2 + (right - left) / 2 / scale,
    y: (box[1] + box[3]) / 2 + (bottom - top) / 2 / scale,
    zoom: BASE_ZOOM + Math.log2(scale),
  };
}

export function toScreen(view, width, height, x, y) {
  const scale = scaleAt(view.zoom);
  return [(x - view.x) * scale + width / 2, (y - view.y) * scale + height / 2];
}

export function toMap(view, width, height, screenX, screenY) {
  const scale = scaleAt(view.zoom);
  return [(screenX - width / 2) / scale + view.x, (screenY - height / 2) / scale + view.y];
}

export const sameView = (a, b) => a.x === b.x && a.y === b.y && a.zoom === b.zoom;
