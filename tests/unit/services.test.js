import assert from 'node:assert/strict';
import { afterEach, describe, test } from 'node:test';
import { SERVICES } from '../../src/config.js';
import { KINDS } from '../../src/kinds.js';
import { countPlaces, findCity, placesNear } from '../../src/services/openstreetmap.js';
import { cityQuery, countsQuery, placesQuery } from '../../src/services/queries.js';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** Stand in for the outside world: one answer per service. An error means it's down. */
function pretend(answers) {
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    const service = Object.keys(SERVICES).find((name) => String(url).startsWith(SERVICES[name]));
    calls.push({ service, url: String(url), body: options.body });
    const answer = answers[service];
    if (answer instanceof Error || answer === undefined) throw answer || new Error('not expected');
    const body = typeof answer === 'function' ? answer(calls.at(-1)) : answer;
    return new Response(JSON.stringify(body), { status: 200 });
  };
  return calls;
}
const rows = (list) => ({
  results: {
    bindings: list.map((row) =>
      Object.fromEntries(Object.entries(row).map(([key, value]) => [key, { value }])),
    ),
  },
});
const DOWN = new Error('down');

describe('the questions', () => {
  const balanced = (text) =>
    (text.match(/[({]/g) || []).length === (text.match(/[)}]/g) || []).length;

  test('are complete', () => {
    const sites = [
      ['Here', 8.54, 47.37],
      ['There', 8.55, 47.38],
    ];
    const questions = [
      placesQuery({ latitude: 47.37, longitude: 8.54, kinds: ['suburb'], reachInMetres: 14_000 }),
      cityQuery('Zürich'),
      countsQuery(sites, 1.7),
    ];
    for (const question of questions) {
      assert.ok(balanced(question), question);
      assert.ok(!/undefined|NaN|\n/.test(question), question);
    }
  });

  test('count every tag that has a kind', () => {
    const question = countsQuery([['Here', 8.54, 47.37]], 1.7);
    KINDS.forEach(({ tags }, i) => {
      for (const values of Object.values(tags)) {
        if (values === '*') assert.ok(question.includes(`BIND(${i + 1} AS ?c)`));
        else for (const v of values.split(' ')) assert.ok(question.includes(`("${v}" ${i + 1})`));
      }
    });
  });

  test('cannot be broken by an odd city name', () => {
    assert.ok(cityQuery('Quote " and \\ slash').includes('"Quote \\" and \\\\ slash"'));
  });
});

describe('neighbourhoods', () => {
  test('come from QLever', async () => {
    const answer = rows([
      { n: 'Oerlikon', p: 'suburb', c: 'POINT(8.5449 47.4117)', pop: '23 119', wp: 'x' },
      { n: 'Nowhere', p: 'suburb' },
    ]);
    pretend({ places: ({ body }) => (body.includes('neighbourhood') ? rows([]) : answer) });
    assert.deepEqual(await placesNear(47.37, 8.54), [
      {
        name: 'Oerlikon',
        english: undefined,
        kind: 'suburb',
        population: 23_119,
        wellKnown: true,
        lat: 47.4117,
        lon: 8.5449,
      },
    ]);
  });

  test('come from Overpass if QLever is down', async () => {
    const elements = [
      { tags: { name: 'Oerlikon', place: 'suburb' }, center: { lat: 47.41, lon: 8.54 } },
      { tags: { name: 'Zürich', place: 'city', population: '443037' }, lat: 47.37, lon: 8.54 },
    ];
    const calls = pretend({ places: DOWN, placesBackup: { elements } });
    const places = await placesNear(47.37, 8.54);
    assert.deepEqual(
      places.map(({ name, lat }) => [name, lat]),
      [
        ['Oerlikon', 47.41],
        ['Zürich', 47.37],
      ],
    );
    assert.deepEqual(
      calls.map(({ service }) => service),
      ['places', 'placesBackup'],
    );
  });

  test('are counted per site, and strange rows are ignored', async () => {
    pretend({
      places: rows([
        { i: '1', a1: '4', a8: '12.6' },
        { i: '9', a1: '100' },
      ]),
    });
    const counts = await countPlaces(
      [
        ['Here', 8.54, 47.37],
        ['There', 8.55, 47.38],
      ],
      1.7,
    );
    assert.deepEqual(counts, [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [4, 0, 0, 0, 0, 0, 0, 13],
    ]);
  });
});

describe('finding a city by name', () => {
  test('prefers a city over a country or a shop', async () => {
    pretend({
      search: [
        { category: 'shop', name: 'Georgia Deli', lat: '1', lon: '1' },
        { category: 'boundary', addresstype: 'country', name: 'Georgia', lat: '42', lon: '43' },
        { category: 'place', addresstype: 'town', name: 'Georgia', lat: '44', lon: '-73' },
      ],
    });
    assert.deepEqual(await findCity('georgia'), { lat: 44, lon: -73, name: 'Georgia' });
  });

  test('takes the largest one from QLever if the search is down', async () => {
    const calls = pretend({
      search: DOWN,
      places: rows([
        { n: 'Paris', pop: '25000', c: 'POINT(-95.5 33.6)' },
        { n: 'Paris', pop: '2100000', c: 'POINT(2.35 48.85)' },
      ]),
    });
    assert.deepEqual(await findCity('paris, france'), { lat: 48.85, lon: 2.35, name: 'Paris' });
    assert.ok(decodeURIComponent(calls[1].body).includes('"Paris"'));
  });

  test('says so when there is no such city', async () => {
    pretend({ search: [] });
    assert.equal(await findCity('asdfgh'), null);
  });
});
