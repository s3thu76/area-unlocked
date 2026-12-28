/**
 * The nine cities that ship with the page. scripts/pack-cities.mjs writes them, this reads them.
 */
import { boxAround } from '../lib/maths.js';
import { latitudeToY, longitudeToX, metresPerUnit } from '../lib/projection.js';
import { decode } from '../lib/varint.js';
import { createArea, nearestArea } from './area.js';
import { profileCity } from './profile.js';

const NUMBERS_PER_AREA = 8;
const GRID = 19_999; // the last step of the grid the borders were snapped to
const MARGIN = 0.05; // degrees

/**
 * A city on the map.
 *
 * @typedef {object} City
 * @property {string} id
 * @property {string} name
 * @property {import('./area.js').Area[]} areas
 * @property {string[]} regions
 * @property {number[]} home        the box to show first, in map units
 * @property {number[]} bounds      the box around every area
 * @property {number} originX       where the city's own [0, 0] sits on the world map
 * @property {number} originY
 * @property {number} metresPerUnit
 * @property {number[][][][]} background  land that isn't a neighbourhood, such as an airport
 * @property {string} credit        where its borders come from
 * @property {boolean} live         built on the spot rather than shipped with the page
 * @property {boolean} hasCounts    whether there is enough to compare areas with
 */

/** @returns {City} */
export function unpackCity(packed) {
  const [scaleX, scaleY, startX, startY] = packed.transform;
  const [west, south, east, north] = packed.view;
  const originX = Math.round(longitudeToX((west + east) / 2));
  const originY = Math.round(latitudeToY((south + north) / 2));
  const metres = metresPerUnit((south + north) / 2);

  const fromGrid = (column, row) => [
    longitudeToX(column * scaleX + startX) - originX,
    latitudeToY(row * scaleY + startY) - originY,
  ];
  const lines = packed.lines.map((line) => readLine(line, fromGrid));
  const readRing = (ring) => joinLines(decode(ring, { signed: true }), lines);

  const counts = decode(packed.counts);
  const labels = decode(packed.labels);
  const regionOf = decode(packed.regionOf);
  const parks = new Set(packed.parks);
  const setByHand = new Map(packed.setByHand);

  const areas = packed.names.split('|').map((name, index) => {
    const [column, row, room] = labels.slice(index * 3, index * 3 + 3);
    const [x, y] = fromGrid(column, row);
    return createArea({
      index,
      name,
      region: packed.regions[regionOf[index]],
      polygons: packed.shapes[index].map((rings) => rings.map(readRing)),
      x,
      y,
      room: (room * 10) / metres,
      counts: counts.slice(index * NUMBERS_PER_AREA, (index + 1) * NUMBERS_PER_AREA),
      isPark: parks.has(index),
      setByHand: setByHand.get(index),
      metresPerUnit: metres,
    });
  });

  return profileCity({
    id: packed.id,
    name: packed.name,
    areas,
    regions: packed.regions,
    home: [
      longitudeToX(west) - originX,
      latitudeToY(north) - originY,
      longitudeToX(east) - originX,
      latitudeToY(south) - originY,
    ],
    bounds: boxAround(areas.map((area) => area.box)),
    originX,
    originY,
    metresPerUnit: metres,
    background: packed.background.map((rings) => rings.map(readRing)),
    credit: packed.credit,
    live: false,
  });
}

/** Lines are stored as steps from one point to the next. */
function readLine(line, fromGrid) {
  const steps = decode(line, { signed: true });
  const points = [];
  let column = 0;
  let row = 0;
  for (let i = 0; i < steps.length; i += 2) {
    column += steps[i];
    row += steps[i + 1];
    points.push(fromGrid(column, row));
  }
  return points;
}

/** A ring is a chain of lines. A negative number means: follow that line backwards. */
function joinLines(references, lines) {
  const ring = [];
  for (const reference of references) {
    const points = reference < 0 ? lines[~reference].slice().reverse() : lines[reference];
    for (let i = ring.length ? 1 : 0; i < points.length; i++) ring.push(points[i]);
  }
  return ring;
}

/** Holds the packed cities and unpacks each one the first time it's needed. */
export class CityShelf {
  #packed;
  #unpacked = new Map();

  constructor(packed) {
    this.#packed = packed;
  }

  /** Names and ids, in the order to show them. */
  get list() {
    return this.#packed.map(({ id, name }) => ({ id, name }));
  }

  get labelsSetByHand() {
    return this.#packed.reduce((total, city) => total + city.setByHand.length, 0);
  }

  has(id) {
    return this.#packed.some((city) => city.id === id);
  }

  get(id) {
    if (!this.#unpacked.has(id)) {
      const packed = this.#packed.find((city) => city.id === id);
      this.#unpacked.set(id, unpackCity(packed));
    }
    return this.#unpacked.get(id);
  }

  /** The city for a time zone, or the first one. */
  forTimeZone(zone) {
    const match = this.#packed.find((city) => city.timeZones.includes(zone));
    return this.get((match || this.#packed[0]).id);
  }

  /** The city that has an area within reach of this spot, if any does. */
  near(latitude, longitude, reachInMetres) {
    for (const { id, transform } of this.#packed) {
      const [scaleX, scaleY, startX, startY] = transform;
      const outside =
        longitude < startX - MARGIN ||
        longitude > startX + scaleX * GRID + MARGIN ||
        latitude < startY - MARGIN ||
        latitude > startY + scaleY * GRID + MARGIN;
      if (outside) continue;
      const city = this.get(id);
      const x = longitudeToX(longitude) - city.originX;
      const y = latitudeToY(latitude) - city.originY;
      if (nearestArea(city, x, y, reachInMetres)) return city;
    }
    return null;
  }
}
