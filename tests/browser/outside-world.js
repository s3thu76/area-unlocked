/**
 * Stand-ins for the services the page talks to. Tests must not depend on them being up, and
 * shouldn't bother them on every push.
 */
import { layer, line, square, tile } from '../fixtures/tile.js';
import { madeUpCity } from '../fixtures/made-up-city.js';

const HEADERS = { 'Access-Control-Allow-Origin': '*' };
const STREETS = Buffer.from(
  tile(
    layer('water', [{ shape: 3, tags: { class: 'river' }, geometry: square }]),
    layer('transportation', [{ shape: 2, tags: { class: 'primary' }, geometry: line }]),
  ),
);

const rows = (list) => ({
  results: {
    bindings: list.map((row) =>
      Object.fromEntries(
        Object.entries(row)
          .filter(([, value]) => value !== undefined)
          .map(([key, value]) => [key, { value: String(value) }]),
      ),
    ),
  },
});

function answerQuestion(query) {
  if (query.includes('GROUP BY ?i')) {
    const sites = (query.match(/\(\d+ "POINT/g) || []).length;
    const counts = (i) => ({
      i,
      a1: i % 5 ? 2 : 30,
      a2: 6,
      a3: i % 7 ? 1 : 12,
      a5: 3,
      a6: 14,
      a7: 1,
    });
    return rows(Array.from({ length: sites }, (_, i) => counts(i)));
  }
  if (query.includes('"neighbourhood"')) return rows([]);
  return rows(
    madeUpCity().map(({ name, kind, population, lat, lon }) => ({
      n: name,
      p: kind,
      pop: population || undefined,
      c: `POINT(${lon} ${lat})`,
    })),
  );
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {object} [working]  which services answer; the rest are out of reach
 * @returns {string[]} every address outside the page that was asked for something
 */
export async function pretendOutsideWorld(page, working = {}) {
  const { tiles = true, places = true, search = true } = working;
  const asked = [];

  await page.route(/^https?:\/\/(?!localhost)/, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    asked.push(url.href);
    const json = (body) => route.fulfill({ json: body, headers: HEADERS });

    if (url.host === 'tiles.openfreemap.org' && tiles) {
      if (url.pathname === '/planet') {
        return json({ tiles: ['https://tiles.openfreemap.org/planet/test/{z}/{x}/{y}.pbf'] });
      }
      return route.fulfill({ body: STREETS, headers: HEADERS });
    }
    if (url.host === 'qlever.dev' && places) {
      const query = new URLSearchParams(request.postData()).get('query');
      return json(answerQuestion(query));
    }
    if (url.host === 'nominatim.openstreetmap.org' && search) {
      const isKnown = /testville/i.test(url.searchParams.get('q'));
      const city = {
        lat: '50',
        lon: '8',
        category: 'place',
        addresstype: 'city',
        name: 'Testville',
      };
      return json(isKnown ? [city] : []);
    }
    return route.abort();
  });
  return asked;
}
