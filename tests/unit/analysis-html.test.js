import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyse } from '../../src/analysis/analyse.js';
import { analysisHtml } from '../../src/ui/analysis-html.js';
import { cities, visit } from './helpers.js';

const render = (city, visited, options = {}) =>
  analysisHtml({ city, analysis: analyse(city, visited), labelsSetByHand: 16, ...options });
const headings = (html) => [...html.matchAll(/<h3>(.*?)<\/h3>/g)].map(([, heading]) => heading);

test('grows as you unlock more', () => {
  const { nyc } = cities;
  assert.deepEqual(headings(render(nyc, new Set())), ['What the colours mean']);
  assert.deepEqual(headings(render(nyc, visit(nyc, 'SoHo', 'Astoria', 'Harlem'))), [
    'What kind of areas you go to',
    'Tourist or local',
    'What you keep missing',
    'Ground covered',
    'What the colours mean',
  ]);
});

test('never lets a name from outside become part of the page', () => {
  const nasty = '<img src=x onerror=alert(1)>';
  const city = structuredClone(cities.rdu);
  city.name = nasty;
  city.credit = nasty;
  city.areas.forEach((area) => {
    area.name = `${nasty}${area.index}`;
    area.region = nasty;
  });
  city.regions = [nasty];
  const html = render(city, new Set([0, 1, 2, 3]));
  assert.ok(html.includes('&lt;img'));
  assert.ok(!html.includes('<img'));
});

test('a guest can look, but only start a map of their own', () => {
  const { lon } = cities;
  const html = render(lon, visit(lon, 'Soho', 'Mayfair', 'Shoreditch'), { isGuest: true });
  const actions = [...html.matchAll(/data-action="(.*?)"/g)].map(([, action]) => action);
  assert.deepEqual(actions, ['start-own']);
});

test('nothing comes out as undefined or NaN', () => {
  for (const city of Object.values(cities)) {
    for (const size of [0, 1, 3, 12, city.areas.length]) {
      const visited = new Set(city.areas.slice(0, size).map((area) => area.index));
      assert.doesNotMatch(render(city, visited), /undefined|NaN|null/);
    }
  }
});
