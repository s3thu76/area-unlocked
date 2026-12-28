/**
 * One neighbourhood on the map.
 *
 * @typedef {object} Area
 * @property {number} index        its position in the city; saved links depend on this
 * @property {string} name
 * @property {string} region       the part of the city it is listed under
 * @property {number[][][][]} polygons  each polygon is a list of rings, each ring a list of [x, y]
 * @property {number} x            where its name goes, in map units (see lib/projection.js)
 * @property {number} y
 * @property {number} room         radius of the largest circle that fits around that spot
 * @property {number[]} counts     places per kind, then places for visitors, then park area
 * @property {number[]} box        [left, top, right, bottom]
 * @property {number} km2
 * @property {boolean} [isPark]    known to be a park, whatever the counts say
 * @property {number} [setByHand]  a kind chosen by hand, where the counts miss the obvious
 *
 * Filled in by profile.js, which compares each area with the rest of its city:
 * @property {number} [kind]       position in KINDS, or UNKNOWN
 * @property {number} [total]      how many places were counted
 * @property {number[]} [shares]   how much of the area each kind makes up
 * @property {number[]} [standsOut]  how far each share is above or below the city, in deviations
 * @property {number} [visitorRank]  0 for the least visited area in the city, 1 for the most
 */

/** @returns {Area} */
export function createArea({ metresPerUnit, ...area }) {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  let size = 0;
  for (const [outline, ...holes] of area.polygons) {
    size += ringSize(outline) - holes.reduce((total, hole) => total + ringSize(hole), 0);
    for (const [x, y] of outline) {
      if (x < box[0]) box[0] = x;
      if (y < box[1]) box[1] = y;
      if (x > box[2]) box[2] = x;
      if (y > box[3]) box[3] = y;
    }
  }
  return { ...area, box, km2: Math.max((size * metresPerUnit ** 2) / 1e6, 0.01) };
}

function ringSize(ring) {
  let size = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    size += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1]);
  }
  return Math.abs(size / 2);
}

/** Is this spot inside the area? Counts how many border lines lie to one side of it. */
export function contains(area, x, y) {
  const [left, top, right, bottom] = area.box;
  if (x < left || x > right || y < top || y > bottom) return false;
  let inside = false;
  for (const ring of area.polygons.flat()) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[i];
      const [bx, by] = ring[j];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
  }
  return inside;
}

/**
 * The area around a spot, or the closest one within reach. People standing on a pier or a bridge
 * are just outside every border, and still deserve an answer.
 */
export function nearestArea(city, x, y, reachInMetres) {
  const around = city.areas.find((area) => contains(area, x, y));
  if (around) return around;

  let nearest = null;
  let best = reachInMetres / city.metresPerUnit;
  for (const area of city.areas) {
    const [left, top, right, bottom] = area.box;
    if (x < left - best || x > right + best || y < top - best || y > bottom + best) continue;
    for (const ring of area.polygons.flat()) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const distance = distanceToLine(x, y, ring[j], ring[i]);
        if (distance < best) {
          best = distance;
          nearest = area;
        }
      }
    }
  }
  return nearest;
}

function distanceToLine(x, y, [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const along = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1);
  const t = Math.min(Math.max(along, 0), 1);
  return Math.hypot(ax + t * dx - x, ay + t * dy - y);
}
