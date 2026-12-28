/**
 * Packs the city files in data/cities into the small JSON block that ships inside the page.
 *
 * Neighbouring areas share borders, so every border line is stored once (TopoJSON does that part),
 * snapped to a fine grid, and written with the varint coding in src/lib/varint.js.
 * src/cities/built-in.js does the reverse in the browser.
 */
import { readFile } from 'node:fs/promises';
import polylabel from 'polylabel';
import { topology } from 'topojson-server';
import { KINDS } from '../src/kinds.js';
import { encode } from '../src/lib/varint.js';

const CITIES = new URL('../data/cities/', import.meta.url);
const GRID = 20_000; // steps across a city: 2 to 4 metres each
const METRES_PER_DEGREE = 110_574;

/** The counts in a city file, in the order the page stores them. Park area follows as the eighth. */
const COUNTS = ['shops', 'food', 'nightlife', 'culture', 'offices', 'everyday', 'visitor'];

/** Every city file, in the order shown on the start screen. */
export async function readCities() {
  const files = JSON.parse(await readFile(new URL('index.json', CITIES), 'utf8'));
  return Promise.all(
    files.map(async (file) => {
      const geojson = JSON.parse(await readFile(new URL(file, CITIES), 'utf8'));
      return { file, geojson };
    }),
  );
}

export async function packCities() {
  const cities = await readCities();
  return cities.map(({ file, geojson }) => {
    try {
      return packCity(geojson);
    } catch (error) {
      throw new Error(`data/cities/${file}: ${error.message}`, { cause: error });
    }
  });
}

export function packCity({ city, features }) {
  const isBackground = (feature) => feature.properties.role === 'background';
  const areas = features.filter((feature) => !isBackground(feature));
  const background = features.filter(isBackground);
  const { transform, arcs, objects } = topology(
    { shapes: { type: 'FeatureCollection', features: [...areas, ...background] } },
    GRID,
  );
  const shapes = objects.shapes.geometries.map(packShape);
  const properties = areas.map((area) => area.properties);

  return {
    id: city.id,
    name: city.name,
    view: city.view,
    timeZones: city.timeZones,
    regions: city.regions,
    credit: city.credit,
    names: properties.map((area) => area.name).join('|'),
    regionOf: encode(properties.map((area) => regionIndex(city, area))),
    counts: encode(properties.flatMap(countsOf)),
    labels: encode(areas.flatMap((area) => labelOf(area.geometry, transform))),
    parks: indexesOf(properties, (area) => area.isPark),
    setByHand: indexesOf(properties, (area) => area.kind).map((i) => [i, kindIndex(properties[i])]),
    transform: [...transform.scale, ...transform.translate],
    lines: arcs.map((arc) => encode(arc.flat(), { signed: true })),
    shapes: shapes.slice(0, areas.length),
    background: shapes.slice(areas.length).flat(),
  };
}

/** A shape becomes a list of polygons, each a list of rings, each a list of border lines. */
function packShape(geometry) {
  const polygons = geometry.type === 'Polygon' ? [geometry.arcs] : geometry.arcs;
  return polygons.map((rings) => rings.map((ring) => encode(ring, { signed: true })));
}

function regionIndex(city, area) {
  const index = city.regions.indexOf(area.region);
  if (index < 0) {
    throw new Error(`${area.name} is in "${area.region}", which is not in the regions`);
  }
  return index;
}

function kindIndex(area) {
  const index = KINDS.findIndex((kind) => kind.id === area.kind);
  if (index < 0) throw new Error(`${area.name} has an unknown kind, "${area.kind}"`);
  return index;
}

function countsOf(area) {
  const counts = COUNTS.map((name) => area[name]);
  if (!counts.every(Number.isInteger)) throw new Error(`${area.name} is missing a count`);
  return [...counts, Math.round(area.parkKm2 * 1000)];
}

const indexesOf = (list, test) => list.flatMap((item, i) => (test(item) ? [i] : []));

/** Where the name goes: the middle of the largest circle that fits, and that circle's radius. */
function labelOf(geometry, { scale, translate }) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const largest = polygons.reduce((a, b) => (ringArea(b[0]) > ringArea(a[0]) ? b : a));
  const squash = Math.cos((largest[0][0][1] * Math.PI) / 180); // a degree east is shorter than a degree north
  const flat = largest.map((ring) => ring.map(([lon, lat]) => [lon * squash, lat]));
  const spot = polylabel(flat, 0.0001);
  return [
    Math.round((spot[0] / squash - translate[0]) / scale[0]),
    Math.round((spot[1] - translate[1]) / scale[1]),
    Math.round((spot.distance * METRES_PER_DEGREE) / 10), // in tens of metres
  ];
}

function ringArea(ring) {
  let area = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    area += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1]);
  }
  return Math.abs(area / 2);
}
