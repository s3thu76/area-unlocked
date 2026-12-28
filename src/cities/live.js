/**
 * Any city that didn't ship with the page, drawn from the neighbourhoods named on OpenStreetMap.
 *
 *   1. placesNear     asks which neighbourhoods are around a point.
 *   2. chooseSites    keeps the ones people would recognise, spaced so they fit on a map.
 *   3. createLiveCity gives each one the ground that is closest to it.
 *
 * OpenStreetMap usually knows where a neighbourhood is but not where it ends, so the borders are
 * a fair guess, and the page says so.
 */
import { boxAround, mean } from '../lib/maths.js';
import { latitudeToY, longitudeToX, metresPerUnit } from '../lib/projection.js';
import { plain } from '../lib/text.js';
import { createArea } from './area.js';
import { profileCity } from './profile.js';

export const CELL_RADIUS = 1.7; // km: no area reaches further than this from its centre
export const FEWEST_SITES = 8;
const REACH = 9; // km from the middle of the city
const MOST_SITES = 110;
const CREDIT =
  'Borders: drawn halfway between the centre points of the neighbourhoods named on OpenStreetMap, so treat them as approximate.';
const REGIONS = ['Centre', 'North', 'East', 'South', 'West'];

/** @typedef {[name: string, longitude: number, latitude: number]} Site */

/**
 * Everything needed to draw a live city again without asking anyone.
 *
 * @typedef {object} LivePlan
 * @property {string} id           its rounded position, "47.37,8.54"
 * @property {string} name
 * @property {number} lat
 * @property {number} lon
 * @property {Site[]} sites
 * @property {number[][] | null} counts   null if they couldn't be loaded
 */

/** The city, town or village that these neighbourhoods belong to: large, and close by. */
export function findHub(places, latitude, longitude) {
  const distance = kmFrom(latitude, longitude);
  const usualSize = { city: 200_000, town: 20_000, village: 900 };
  const pull = (place) =>
    Math.log10(place.population || usualSize[place.kind]) - distance(place) / 6;
  const hub = places.filter(({ kind }) => kind in usualSize).sort((a, b) => pull(b) - pull(a))[0];
  return hub && { name: readableName(hub), lat: hub.lat, lon: hub.lon, km: distance(hub) };
}

/** @returns {Site[]} */
export function chooseSites(places, latitude, longitude, cityName = '') {
  const choose = (picky) => {
    const candidates = rankPlaces(places, { latitude, longitude, cityName, picky });
    // Loosen the spacing until the whole city fits within the limit.
    for (let spacing = 1; ; spacing *= 1.12) {
      const sites = spaceOut(candidates, spacing);
      if (sites.length <= MOST_SITES) return sites;
    }
  };
  let sites = choose(true);
  if (sites.length < 25) sites = choose(false); // "Sector 17" is dull, unless it's all a city has
  return sites
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(({ name, lon, lat }) => [name, Number(lon.toFixed(4)), Number(lat.toFixed(4))]);
}

const RANK = { suburb: 3, quarter: 2.9, city: 3, town: 3, neighbourhood: 2, village: 1.4 };

function rankPlaces(places, { latitude, longitude, cityName, picky }) {
  const distance = kmFrom(latitude, longitude);
  const inTown = places.filter((place) => place.kind !== 'village' && distance(place) < REACH);
  const enoughWithoutVillages = inTown.length > 60;

  return places
    .map((place) => ({ ...place, name: readableName(place).trim(), km: distance(place) }))
    .filter(({ name, kind, km }) => {
      if (km > REACH || name.length < 2 || name.length > 34) return false;
      if (picky && ((enoughWithoutVillages && kind === 'village') || isDull(name))) return false;
      if (kind === 'city' && km < 2.5) return false; // the city itself isn't one of its parts
      const isDistrict = kind === 'suburb' || kind === 'quarter';
      return isDistrict || plain(name) !== plain(cityName);
    })
    .map((place) => ({ ...place, weight: weightOf(place) }))
    .sort((a, b) => b.weight - a.weight);
}

const weightOf = ({ kind, wellKnown, population, km }) =>
  (RANK[kind] || 0) +
  (wellKnown ? 0.7 : 0) +
  Math.min(0.5, Math.log10(population + 1) / 12) -
  km / 40;

/** Take the best-known places first, and skip any that crowd one already taken. */
function spaceOut(candidates, spacing) {
  const chosen = [];
  const names = new Set();
  for (const place of candidates) {
    const key = plain(place.name);
    const gap = (place.km < 3 ? 0.5 : place.km < 6 ? 0.75 : 1.1) * spacing;
    const distance = kmFrom(place.lat, place.lon);
    if (names.has(key) || chosen.some((other) => distance(other) < gap)) continue;
    names.add(key);
    chosen.push(place);
  }
  return chosen;
}

/** Numbered blocks, housing phases and heritage zones: mapped as places, but nobody "goes" there. */
const DULL_NAMES = [
  /\b(sector|block|phase|zone|ward|section|unit|plot|stage|parcel|lot)\b.*\b[\divx]+[a-z]?\b/i,
  /\b\d+(st|nd|rd|th)?\b.*\b(block|phase|stage|sector|cross|unit)\b/i,
  /chome|丁目|historic district|apartments?$/i,
];
const isDull = (name) => DULL_NAMES.some((pattern) => pattern.test(name));

/** Prefer the English name when the local one is in a script this page has no lettering for. */
const readableName = ({ name, english }) =>
  english && /[^\u0020-\u024f\u1e00-\u1eff\u2010-\u203f]/.test(name) ? english : name;

const kmFrom = (latitude, longitude) => {
  const kmPerDegreeEast = 111.32 * Math.cos((latitude * Math.PI) / 180);
  return ({ lat, lon }) =>
    Math.hypot((lon - longitude) * kmPerDegreeEast, (lat - latitude) * 110.57);
};

/**
 * @param {LivePlan} plan
 * @returns {import('./built-in.js').City}
 */
export function createLiveCity({ id, name, lat, lon, sites, counts }) {
  const metres = metresPerUnit(lat);
  const originX = Math.round(longitudeToX(lon));
  const originY = Math.round(latitudeToY(lat));
  const radius = (CELL_RADIUS * 1000) / metres;
  const centres = sites.map(([, siteLon, siteLat]) => [
    longitudeToX(siteLon) - originX,
    latitudeToY(siteLat) - originY,
  ]);

  const areas = centres.map((centre, index) => {
    const cell = cellAround(centre, centres, radius);
    // Between the mapped centre and the middle of the shape, so the name sits well inside.
    const x = (centre[0] + mean(cell.map((corner) => corner[0]))) / 2;
    const y = (centre[1] + mean(cell.map((corner) => corner[1]))) / 2;
    return createArea({
      index,
      name: sites[index][0],
      region: regionOf(centre, metres),
      polygons: [[cell]],
      x,
      y,
      room: distanceToEdge(x, y, cell),
      counts: counts ? counts[index] : Array(8).fill(0),
      metresPerUnit: metres,
    });
  });

  const central = areas.filter((area) => Math.hypot(area.x, area.y) * metres < 6500);
  return profileCity({
    id,
    name,
    areas,
    regions: REGIONS,
    home: boxAround((central.length > 5 ? central : areas).map((area) => area.box)),
    bounds: boxAround(areas.map((area) => area.box)),
    originX,
    originY,
    metresPerUnit: metres,
    background: [],
    credit: CREDIT,
    live: true,
  });
}

function regionOf([x, y], metres) {
  if ((Math.hypot(x, y) * metres) / 1000 < 2.3) return 'Centre';
  if (Math.abs(x) > Math.abs(y)) return x > 0 ? 'East' : 'West';
  return y > 0 ? 'South' : 'North';
}

/** Start with a circle, then trim away everything that is closer to another centre. */
function cellAround([x, y], centres, radius) {
  let cell = Array.from({ length: 40 }, (_, i) => [
    x + Math.cos((i * Math.PI) / 20) * radius,
    y + Math.sin((i * Math.PI) / 20) * radius,
  ]);
  for (const [otherX, otherY] of centres) {
    const dx = otherX - x;
    const dy = otherY - y;
    const isItself = dx === 0 && dy === 0;
    if (isItself || Math.hypot(dx, dy) >= 2 * radius) continue;
    const beyond = ([px, py]) => (px - x - dx / 2) * dx + (py - y - dy / 2) * dy;
    cell = cell.flatMap((corner, i) => {
      const next = cell[(i + 1) % cell.length];
      const here = beyond(corner);
      const there = beyond(next);
      const kept = here <= 0 ? [corner] : [];
      if (here * there < 0) {
        const t = here / (here - there);
        kept.push([corner[0] + (next[0] - corner[0]) * t, corner[1] + (next[1] - corner[1]) * t]);
      }
      return kept;
    });
  }
  return cell;
}

function distanceToEdge(x, y, cell) {
  let nearest = Infinity;
  cell.forEach(([ax, ay], i) => {
    const [bx, by] = cell[(i + 1) % cell.length];
    const length = Math.hypot(bx - ax, by - ay);
    if (length < 1e-6) return;
    nearest = Math.min(nearest, Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length);
  });
  return nearest;
}
