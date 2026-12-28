import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { analyse } from '../../src/analysis/analyse.js';
import { KINDS, OFFICES } from '../../src/kinds.js';
import { areaNamed, cities, visit } from './helpers.js';

const { nyc, lon, sin } = cities;
const everyArea = (city, share = 1) =>
  new Set(city.areas.slice(0, Math.ceil(city.areas.length * share)).map((area) => area.index));
const ofKind = (city, id, howMany) =>
  new Set(
    city.areas
      .filter((area) => KINDS[area.kind].id === id)
      .slice(0, howMany)
      .map((area) => area.index),
  );

describe('explorer types', () => {
  const titleOf = (city, visited) => analyse(city, visited).explorer.title;

  test('say nothing much before the third area', () => {
    assert.equal(titleOf(nyc, new Set()), 'Nothing unlocked yet');
    assert.equal(titleOf(nyc, visit(nyc, 'SoHo')), 'Just landed');
    assert.equal(titleOf(nyc, visit(nyc, 'SoHo', 'NoHo')), 'Just landed');
    assert.notEqual(titleOf(nyc, visit(nyc, 'SoHo', 'NoHo', 'Nolita')), 'Just landed');
  });

  test('reward finishing a city', () => {
    assert.equal(titleOf(lon, everyArea(lon, 0.65)), 'The Completionist');
    assert.equal(titleOf(lon, everyArea(lon)), 'Basically the Mayor');
  });

  test('name the kind of area you go to unusually often', () => {
    const expected = {
      shopping: 'The Window Shopper',
      food: 'The Second Dinner',
      nightlife: 'The Last Train Home',
      offices: 'The Office Escapee',
      everyday: 'The Honorary Local',
      parks: 'The Bench Collector',
    };
    for (const [kind, title] of Object.entries(expected)) {
      assert.equal(titleOf(nyc, ofKind(nyc, kind, 9)), title);
    }
  });

  test('spot a tourist', () => {
    const sights = sin.areas.filter((area) => area.visitorRank > 0.9 && area.kind !== 0);
    const mixed = new Set(sights.slice(0, 6).map((area) => area.index));
    assert.equal(titleOf(sin, mixed), 'The Postcard Collector');
  });

  test('still work in a city without counts', () => {
    const plain = { ...nyc, hasCounts: false };
    const analysis = analyse(plain, visit(nyc, 'SoHo', 'NoHo', 'Nolita'));
    assert.equal(analysis.explorer.title, 'The Wanderer');
    assert.deepEqual(analysis.mix, []);
  });
});

describe('the mix of areas', () => {
  const visited = visit(nyc, 'SoHo', 'East Village', 'Central Park', 'Midtown', 'Astoria');
  const { mix, lacking, visited: count, coverage } = analyse(nyc, visited);

  test('adds up', () => {
    assert.equal(count, 5);
    assert.equal(coverage, 5 / nyc.areas.length);
    assert.equal(mix.length, KINDS.length);
    const total = (key) => mix.reduce((sum, share) => sum + share[key], 0);
    assert.equal(total('count'), 5);
    assert.ok(Math.abs(total('yours') - 1) < 1e-9);
    assert.ok(Math.abs(total('city') - 1) < 1e-9);
  });

  test('runs from what you go to most to what you go to least', () => {
    for (let i = 1; i < mix.length; i++) assert.ok(mix[i - 1].gap >= mix[i].gap);
    assert.equal(lacking[0].gap, Math.min(...lacking.map((share) => share.gap)));
  });

  test('never complains that you should see more offices', () => {
    for (const city of Object.values(cities)) {
      const analysis = analyse(city, ofKind(city, 'food', 6));
      assert.ok(analysis.lacking.every((share) => share.kind !== OFFICES));
    }
  });
});

describe('suggestions', () => {
  test('are three places you have not been to, all different', () => {
    for (const city of Object.values(cities)) {
      const visited = ofKind(city, 'food', 5);
      const { suggestions } = analyse(city, visited);
      assert.equal(suggestions.length, 3, city.name);
      assert.equal(new Set(suggestions.map(({ area }) => area.name)).size, 3);
      for (const { area, reason } of suggestions) {
        assert.ok(!visited.has(area.index), area.name);
        assert.match(reason, /\.$/);
      }
    }
  });

  test('start with what you are missing', () => {
    const visited = ofKind(nyc, 'nightlife', 8);
    const { suggestions, lacking } = analyse(nyc, visited);
    assert.equal(suggestions[0].area.kind, lacking[0].kind);
  });

  test('run out when there is nowhere left to go', () => {
    assert.deepEqual(analyse(nyc, everyArea(nyc)).suggestions, []);
  });

  test('point next door when nothing is missing', () => {
    const { suggestions } = analyse(nyc, visit(nyc, 'SoHo'));
    const near = areaNamed(nyc, 'SoHo');
    const last = suggestions.at(-1);
    assert.ok(last.reason.includes(near.name));
  });
});

test('regions count what you have seen of each part of the city', () => {
  const { regions } = analyse(nyc, visit(nyc, 'SoHo', 'Astoria', 'Harlem'));
  const manhattan = regions.find(({ name }) => name === 'Manhattan');
  assert.equal(manhattan.visited, 2);
  assert.equal(
    regions.reduce((sum, region) => sum + region.total, 0),
    nyc.areas.length,
  );
});
