import assert from 'node:assert/strict';
import { packCities, readCities } from '../../scripts/pack-cities.mjs';
import { unpackCity } from '../../src/cities/built-in.js';
import { latitudeToY, longitudeToX } from '../../src/lib/projection.js';

/** The city files as written, and the same cities after a trip through the packed format. */
export const sources = await readCities();
export const packed = await packCities();
export const cities = Object.fromEntries(packed.map((city) => [city.id, unpackCity(city)]));

export function areaNamed(city, name) {
  const area = city.areas.find((candidate) => candidate.name === name);
  assert.ok(area, `${city.name} has no ${name}`);
  return area;
}

export const visit = (city, ...names) => new Set(names.map((name) => areaNamed(city, name).index));

/** A position on Earth, in this city's own map units. */
export const positionIn = (city, latitude, longitude) => [
  longitudeToX(longitude) - city.originX,
  latitudeToY(latitude) - city.originY,
];
