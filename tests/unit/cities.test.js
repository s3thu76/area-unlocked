import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { CityShelf } from '../../src/cities/built-in.js';
import { contains, nearestArea } from '../../src/cities/area.js';
import { KINDS, UNKNOWN } from '../../src/kinds.js';
import { areaNamed, cities, packed, positionIn, sources } from './helpers.js';

const isArea = (feature) => feature.properties.role !== 'background';

for (const { file, geojson } of sources) {
  describe(file, () => {
    const areas = geojson.features.filter(isArea);
    const city = cities[geojson.city.id];

    test('names are unique, because saved maps go by name', () => {
      const names = areas.map((area) => area.properties.name);
      assert.equal(new Set(names).size, names.length);
      assert.ok(names.every((name) => name.trim() === name && !name.includes('|')));
    });

    test('every border is closed', () => {
      for (const { properties, geometry } of geojson.features) {
        const polygons =
          geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
        for (const ring of polygons.flat()) {
          assert.ok(ring.length >= 4, `${properties.name} has a border with too few corners`);
          assert.deepEqual(ring[0], ring.at(-1), `${properties.name} has an open border`);
        }
      }
    });

    test('packing keeps names, order, regions and counts', () => {
      assert.deepEqual(
        city.areas.map(({ index, name, region, counts }) => ({ index, name, region, counts })),
        areas.map(({ properties: p }, index) => ({
          index,
          name: p.name,
          region: p.region,
          counts: [
            p.shops,
            p.food,
            p.nightlife,
            p.culture,
            p.offices,
            p.everyday,
            p.visitor,
            Math.round(p.parkKm2 * 1000),
          ],
        })),
      );
    });

    test('packing moves no corner by more than a few metres', () => {
      areas.forEach(({ geometry }, i) => {
        const polygons =
          geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
        const corners = polygons.flat(2);
        const box = city.areas[i].box;
        const [xs, ys] = [0, 1].map((axis) =>
          corners.map(([lon, lat]) => positionIn(city, lat, lon)[axis]),
        );
        const expected = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
        const moved = Math.max(...box.map((edge, side) => Math.abs(edge - expected[side])));
        assert.ok(moved * city.metresPerUnit < 6, `${city.areas[i].name} moved`);
      });
    });

    test('every name sits inside its own area', () => {
      for (const area of city.areas) assert.ok(contains(area, area.x, area.y), area.name);
    });

    test('every area gets a kind', () => {
      for (const area of city.areas) {
        assert.notEqual(area.kind, UNKNOWN);
        assert.ok(KINDS[area.kind], area.name);
      }
    });
  });
}

test('there are nine cities and 1,204 neighbourhoods', () => {
  assert.equal(packed.length, 9);
  const total = Object.values(cities).reduce((sum, city) => sum + city.areas.length, 0);
  assert.equal(total, 1204);
});

test('well-known places land in the right neighbourhood', () => {
  const landmarks = [
    ['nyc', 'Times Square', 40.758, -73.9855, 'Theater District'],
    ['nyc', 'Yankee Stadium', 40.8296, -73.9262, 'Concourse'],
    ['lon', 'Big Ben', 51.5007, -0.1246, 'Westminster'],
    ['lon', 'British Museum', 51.5194, -0.127, 'Bloomsbury'],
    ['sin', 'Marina Bay Sands', 1.2834, 103.8607, 'Marina Bay'],
    ['bom', 'Gateway of India', 18.922, 72.8347, 'Colaba'],
    ['maa', 'Kapaleeshwarar Temple', 13.0337, 80.2701, 'Mylapore'],
    ['sf', 'Coit Tower', 37.8024, -122.4058, 'Telegraph Hill'],
    ['la', 'Griffith Observatory', 34.1184, -118.3004, 'Griffith Park'],
    ['chi', 'Wrigley Field', 41.9484, -87.6553, 'Wrigleyville'],
    ['rdu', 'Duke Chapel', 36.0019, -78.9403, 'Duke West Campus'],
  ];
  for (const [id, place, latitude, longitude, expected] of landmarks) {
    const [x, y] = positionIn(cities[id], latitude, longitude);
    assert.equal(nearestArea(cities[id], x, y, 700)?.name, expected, place);
  }
});

test('well-known areas get the kind people would expect', () => {
  const expected = [
    ['nyc', 'SoHo', 'shopping'],
    ['nyc', 'Central Park', 'parks'],
    ['nyc', 'East Village', 'nightlife'],
    ['nyc', 'Theater District', 'culture'],
    ['lon', 'Canary Wharf', 'offices'],
    ['lon', 'South Kensington', 'culture'],
    ['sin', 'Orchard', 'shopping'],
    ['bom', 'Bandra Kurla Complex', 'offices'],
    ['maa', 'T. Nagar', 'shopping'],
    ['sf', 'Mission District', 'nightlife'],
    ['la', 'Griffith Park', 'parks'],
    ['chi', 'Loop', 'offices'],
    ['rdu', 'Research Triangle Park', 'offices'],
  ];
  for (const [id, name, kind] of expected) {
    assert.equal(KINDS[areaNamed(cities[id], name).kind].id, kind, name);
  }
});

describe('finding a city', () => {
  const shelf = new CityShelf(packed);

  test('by position', () => {
    assert.equal(shelf.near(40.7233, -74.003, 1200)?.id, 'nyc');
    assert.equal(shelf.near(48.8584, 2.2945, 4000), null); // Paris isn't one of the nine
  });

  test('a pier still counts, the other side of the river does not', () => {
    const nyc = cities.nyc;
    const [x, y] = positionIn(nyc, 40.7336, -74.0116); // the end of a pier on the Hudson
    assert.equal(nearestArea(nyc, x, y, 700)?.region, 'Manhattan');
    assert.equal(shelf.near(40.7357, -74.1724, 1200), null); // Newark
  });

  test('by time zone, with a fallback', () => {
    assert.equal(shelf.forTimeZone('Asia/Singapore').id, 'sin');
    assert.equal(shelf.forTimeZone('Antarctica/Troll').id, 'nyc');
  });
});

test('Central Park has its name in the middle, not at one end', () => {
  const { box, y } = areaNamed(cities.nyc, 'Central Park');
  const position = (y - box[1]) / (box[3] - box[1]);
  assert.ok(position > 0.35 && position < 0.65);
});
