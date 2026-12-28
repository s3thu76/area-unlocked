import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { contains } from '../../src/cities/area.js';
import { CELL_RADIUS, chooseSites, createLiveCity, findHub } from '../../src/cities/live.js';
import { KINDS, UNKNOWN } from '../../src/kinds.js';
import { madeUpCity } from '../fixtures/made-up-city.js';

const CENTRE = [50, 8];

describe('choosing neighbourhoods', () => {
  test('keeps suburbs and leaves out the city itself', () => {
    const sites = chooseSites(madeUpCity(), ...CENTRE, 'Testville');
    assert.equal(sites.length, 49);
    assert.ok(!sites.some(([name]) => name === 'Testville'));
  });

  test('sorts by name, so positions are the same every time', () => {
    const names = chooseSites(madeUpCity(), ...CENTRE, 'Testville').map(([name]) => name);
    assert.deepEqual(
      names,
      names.toSorted((a, b) => a.localeCompare(b)),
    );
  });

  test('stops at a number that still fits on a map', () => {
    const crowded = madeUpCity({ size: 17 }).map((place) => ({
      ...place,
      lat: 50 + (place.lat - 50) * 0.7,
      lon: 8 + (place.lon - 8) * 0.7,
    }));
    const sites = chooseSites(crowded, ...CENTRE, 'Testville');
    assert.ok(sites.length > 40 && sites.length <= 110, `${sites.length} neighbourhoods`);
  });

  test('skips numbered blocks if there is anything better', () => {
    const blocks = madeUpCity({ name: (i) => `Sector ${i + 1}` }).slice(1);
    const mixed = chooseSites([...madeUpCity(), ...blocks], ...CENTRE, 'Testville');
    assert.ok(!mixed.some(([name]) => name.startsWith('Sector')));
    const onlyBlocks = chooseSites([madeUpCity()[0], ...blocks], ...CENTRE, 'Testville');
    assert.equal(onlyBlocks.length, 49);
  });

  test('uses the English name when the page has no letters for the local one', () => {
    const places = madeUpCity().map((place) => ({ ...place, english: `English ${place.name}` }));
    places[1].name = '渋谷';
    const names = chooseSites(places, ...CENTRE, 'Testville').map(([name]) => name);
    assert.ok(names.includes('English Suburb Aa'));
    assert.ok(names.includes('Suburb Ab'));
  });
});

test('the hub is the big city nearby, not the nearest village', () => {
  const village = { name: 'Hamlet', kind: 'village', population: 200, lat: 50.03, lon: 8 };
  const hub = findHub([village, ...madeUpCity()], 50.03, 8);
  assert.equal(hub.name, 'Testville');
  assert.ok(hub.km > 3 && hub.km < 3.5);
});

describe('drawing the city', () => {
  const sites = chooseSites(madeUpCity(), ...CENTRE, 'Testville');
  const plan = { id: '50,8', name: 'Testville', lat: 50, lon: 8, sites, counts: null };
  const city = createLiveCity(plan);

  test('every spot belongs to one area at most', () => {
    const { metresPerUnit, areas } = city;
    let covered = 0;
    for (let x = -4000; x <= 4000; x += 370) {
      for (let y = -4000; y <= 4000; y += 370) {
        const spot = [x / metresPerUnit, y / metresPerUnit];
        const owners = areas.filter((area) => contains(area, ...spot));
        assert.ok(owners.length <= 1);
        covered += owners.length;
      }
    }
    assert.ok(covered > 300);
  });

  test('no area reaches further than it should', () => {
    for (const { box } of city.areas) {
      const width = (box[2] - box[0]) * city.metresPerUnit;
      assert.ok(width <= CELL_RADIUS * 2000 + 1);
    }
  });

  test('without counts there are no kinds, and nothing breaks', () => {
    assert.equal(city.hasCounts, false);
    assert.ok(city.areas.every((area) => area.kind === UNKNOWN));
  });

  test('with counts, the one full of shops becomes a shopping area', () => {
    const counts = sites.map((_, i) => [
      i === 7 ? 60 : 2,
      5 + (i % 3),
      1,
      0,
      2,
      20 + (i % 5),
      1,
      0,
    ]);
    const counted = createLiveCity({ ...plan, counts });
    assert.equal(counted.hasCounts, true);
    assert.equal(KINDS[counted.areas[7].kind].id, 'shopping');
    assert.ok(counted.areas.every((area) => area.kind !== UNKNOWN));
  });
});
