/**
 * Neighbourhood names. The places you've been to come first, then the biggest, and a name that
 * would cover another one is left out until you zoom in.
 */
import { kindOf } from '../kinds.js';
import { clamp } from '../lib/maths.js';
import { scaleAt } from '../lib/projection.js';
import { COLOURS } from './palette.js';

const MOST_NAMES = 70;
const MEASURED_AT = 20; // px

export const font = (size, weight = 700) => `${weight} ${size}px "Sofia Sans",system-ui,sans-serif`;

const measured = new Map(); // text width at 20px, scaled to whatever size is needed

/** Call when the lettering arrives, since names measured before that were in another font. */
export const forgetMeasurements = () => measured.clear();

/**
 * @param {CanvasRenderingContext2D} context
 * @param {object} scene
 * @param {number[][]} [scene.occupied]   boxes on screen to stay clear of
 * @param {boolean} [scene.onlyVisited]
 * @param {number} [scene.largest]        font size limit for places you've been
 */
export function drawNames(context, scene) {
  const { city, visited, view, width, height, hovered = null } = scene;
  const { occupied = [], onlyVisited = false, largest = 19 } = scene;
  const scale = scaleAt(view.zoom);
  const taken = [...occupied];
  const isFree = (box) =>
    !taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]);

  const candidates = [];
  for (const area of city.areas) {
    const x = (area.x - view.x) * scale + width / 2;
    const y = (area.y - view.y) * scale + height / 2;
    if (x < -40 || y < -20 || x > width + 40 || y > height + 20) continue;
    const isVisited = visited.has(area.index);
    const isHovered = area === hovered;
    const room = area.room * scale;
    if (!isVisited && (onlyVisited || room < 21)) continue;
    const priority = (isHovered ? 1e6 : 0) + (isVisited ? 1e4 : 0) + room;
    candidates.push({ area, x, y, room, isVisited, isHovered, priority });
  }
  candidates.sort((a, b) => b.priority - a.priority);

  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  let drawn = 0;
  for (const label of candidates) {
    if (drawn > MOST_NAMES) break;
    const { area, x, room, isVisited, isHovered } = label;
    const size = isVisited
      ? clamp(11.5 + room * 0.075, 13, largest)
      : clamp(11 + room * 0.04, 12.5, 15);
    context.font = font(size, isVisited ? 700 : 600);
    const widthOf = (text) => (measure(context, text) * size) / MEASURED_AT;

    const lines = breakName(area.name, widthOf, Math.max(74, room * 1.9));
    const textWidth = Math.max(...lines.map(widthOf));
    if (textWidth > room * (isVisited ? 6.5 : 3.4) && !isHovered) continue;

    const lineHeight = size * 1.06;
    const textHeight = lineHeight * lines.length;
    const boxAt = (y) => [
      x - textWidth / 2 - 4,
      y - textHeight / 2 - 3,
      x + textWidth / 2 + 4,
      y + textHeight / 2 + 3,
    ];
    // Places you've been may move up or down a little to find room. Others just wait for a zoom.
    const nudge = textHeight / 2 + 15;
    const spots = isVisited || isHovered ? [label.y, label.y - nudge, label.y + nudge] : [label.y];
    const y = spots.find((spot) => isFree(boxAt(spot)));
    if (y === undefined) continue;
    taken.push(boxAt(y));
    drawn++;

    // On its own colour if there's room, otherwise light text with a dark edge.
    const fitsInside = isVisited && textWidth < room * 2.7;
    const kind = kindOf(area);
    lines.forEach((line, i) => {
      const lineY = y + (i - (lines.length - 1) / 2) * lineHeight + 1;
      context.strokeStyle = fitsInside ? kind.colour : isVisited ? COLOURS.water : COLOURS.fog;
      context.lineWidth = isVisited ? 4.5 : 3;
      context.globalAlpha = isVisited ? 0.9 : 0.7;
      context.strokeText(line, x, lineY);
      context.globalAlpha = 1;
      if (fitsInside) context.fillStyle = kind.ink;
      else context.fillStyle = isVisited || isHovered ? COLOURS.text : COLOURS.quietText;
      context.fillText(line, x, lineY);
    });
  }
}

function measure(context, text) {
  let width = measured.get(text);
  if (width === undefined) {
    const before = context.font;
    context.font = font(MEASURED_AT);
    width = context.measureText(text).width;
    context.font = before;
    measured.set(text, width);
  }
  return width;
}

/** Split a long name over two lines, wherever that makes the longer line shortest. */
function breakName(name, widthOf, limit) {
  const words = name.split(' ');
  if (words.length < 2 || widthOf(name) <= limit) return [name];
  let best = [name];
  let shortest = Infinity;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const longer = Math.max(...lines.map(widthOf));
    if (longer < shortest) {
      shortest = longer;
      best = lines;
    }
  }
  return best;
}
