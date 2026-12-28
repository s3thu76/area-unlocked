import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeMap, encodeMap, readHash } from '../../src/share-link.js';
import { cities } from './helpers.js';

test('a map survives being turned into a link', () => {
  for (const city of Object.values(cities)) {
    for (const step of [1, 2, 7, 31]) {
      const visited = new Set(city.areas.map((area) => area.index).filter((i) => i % step === 0));
      const { cityId, bits } = readHash(`#${encodeMap(city, visited)}`);
      assert.equal(cityId, city.id);
      assert.deepEqual(decodeMap(city, bits), visited);
    }
  }
});

/** What was unlocked in a link made with the very first version of the page. */
const SHARED_BEFORE = [
  'Astoria',
  'Bushwick',
  'Central Park',
  'Chelsea (Staten Island)',
  'Chinatown',
  'DUMBO',
  'East Harlem',
  'East Village',
  'Financial District',
  'Greenpoint',
  'Greenwich Village',
  'Koreatown',
  'Long Island City',
  'Lower East Side',
  'Midtown',
  'Prospect Park',
  'SoHo',
  'Tribeca',
  'Upper West Side',
  'West Village',
];

test('links that people have already shared keep working', () => {
  const { bits } = readHash('#nyc.EAgAAAIMAAAEBAAAABQAAAAgAAAAAEAlCAACKAgAAACAAAA');
  assert.deepEqual(
    [...decodeMap(cities.nyc, bits)].map((index) => cities.nyc.areas[index].name).toSorted(),
    SHARED_BEFORE,
  );
});

test('damaged and empty links are ignored', () => {
  assert.equal(readHash(''), null);
  assert.equal(readHash('#about'), null);
  assert.equal(readHash('#nyc.<script>'), null);
  assert.equal(decodeMap(cities.nyc, 'A'), null);
  assert.equal(decodeMap(cities.nyc, 'AAAA'), null);
});
