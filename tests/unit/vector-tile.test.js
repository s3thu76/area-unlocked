import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readTile } from '../../src/map/vector-tile.js';
import { layer, line, square, tile } from '../fixtures/tile.js';

/** Writes down what would have been drawn. */
const newPath = () => {
  const steps = [];
  return {
    steps,
    moveTo: (x, y) => steps.push(['move', x, y]),
    lineTo: (x, y) => steps.push(['line', x, y]),
    closePath: () => steps.push(['close']),
  };
};

test('water is drawn corner by corner', () => {
  const water = layer('water', [{ shape: 3, tags: { class: 'river' }, geometry: square }]);
  assert.deepEqual(readTile(tile(water), newPath).water.steps, [
    ['move', 10, 20],
    ['line', 110, 20],
    ['line', 110, 15],
    ['close'],
  ]);
});

test('streets are sorted by size, and tunnels are left out', () => {
  const roads = layer('transportation', [
    { shape: 2, tags: { class: 'motorway' }, geometry: line },
    { shape: 2, tags: { class: 'motorway', brunnel: 'tunnel' }, geometry: line },
    { shape: 2, tags: { class: 'primary' }, geometry: line },
    { shape: 2, tags: { class: 'minor' }, geometry: line },
    { shape: 2, tags: { class: 'minor' }, geometry: line },
    { shape: 2, tags: { class: 'path' }, geometry: line },
  ]);
  const paths = readTile(tile(roads), newPath);
  const counts = [paths.highways, paths.roads, paths.streets].map(({ steps }) => steps.length / 2);
  assert.deepEqual(counts, [1, 1, 2]);
});

test('swimming pools, labels and buildings are skipped', () => {
  const paths = readTile(
    tile(
      layer('water', [{ shape: 3, tags: { class: 'swimming_pool' }, geometry: square }]),
      layer('building', [{ shape: 3, tags: {}, geometry: square }]),
      layer('place', [{ shape: 1, tags: { class: 'city' }, geometry: line }]),
      layer('park', [{ shape: 3, tags: { class: 'nature_reserve' }, geometry: square }]),
    ),
    newPath,
  );
  assert.equal(paths.water.steps.length, 0);
  assert.equal(paths.park.steps.length, 4);
});

test('an empty tile is fine', () => {
  const paths = readTile(new ArrayBuffer(0), newPath);
  assert.ok(Object.values(paths).every(({ steps }) => steps.length === 0));
});
