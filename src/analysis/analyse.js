/** Your map, read back to you. */
import { KINDS, OFFICES } from '../kinds.js';
import { mean } from '../lib/maths.js';
import { explorerType } from './explorer-type.js';
import { suggestAreas } from './suggestions.js';

const NOTICEABLE = 0.1; // ten points above the city before a kind counts as "your thing"
const LACKING = -0.03;
const TOURIST_FIFTH = 0.8;

/**
 * @typedef {object} KindShare   one kind of area: yours against the city's
 * @property {number} kind
 * @property {number} count       how many of your areas
 * @property {number} yours       share of your areas
 * @property {number} city        share of all areas in the city
 * @property {number} gap         yours minus the city's
 *
 * @typedef {object} Analysis
 * @property {number} visited
 * @property {number} total
 * @property {number} coverage               0 to 1
 * @property {{name: string, visited: number, total: number}[]} regions
 * @property {KindShare[]} mix               most over-represented first
 * @property {KindShare | null} strongest    what you go to unusually often
 * @property {KindShare[]} lacking           what you go to least, compared with the city
 * @property {number} touristScore           0 is where locals go, 1 is where visitors go
 * @property {number} touristAreas           how many are in the city's most visitor-heavy fifth
 * @property {{title: string, line: string, kind?: number}} explorer
 * @property {{area: object, reason: string}[]} suggestions
 */

/**
 * @param {import('../cities/built-in.js').City} city
 * @param {Set<number>} visited  positions of the unlocked areas
 * @returns {Analysis}
 */
export function analyse(city, visited) {
  const areas = city.areas.filter((area) => visited.has(area.index));
  const analysis = {
    visited: areas.length,
    total: city.areas.length,
    coverage: areas.length / city.areas.length,
    regions: countRegions(city, areas),
    mix: [],
    strongest: null,
    lacking: [],
    touristScore: 0,
    touristAreas: 0,
  };
  if (city.hasCounts && areas.length) {
    const mix = compareMix(city, areas);
    analysis.mix = mix;
    analysis.strongest = mix[0].gap >= NOTICEABLE && mix[0].count > 1 ? mix[0] : null;
    // Nobody needs telling to visit more offices.
    analysis.lacking = mix.filter(({ kind, gap }) => kind !== OFFICES && gap < LACKING).reverse();
    analysis.touristScore = mean(areas.map((area) => area.visitorRank));
    analysis.touristAreas = areas.filter((area) => area.visitorRank >= TOURIST_FIFTH).length;
  }
  analysis.explorer = explorerType(city, analysis);
  analysis.suggestions = suggestAreas(city, visited, analysis.lacking);
  return analysis;
}

function compareMix(city, areas) {
  const count = (list, kind) => list.filter((area) => area.kind === kind).length;
  return KINDS.map((_, kind) => {
    const yours = count(areas, kind) / areas.length;
    const everyone = count(city.areas, kind) / city.areas.length;
    return { kind, count: count(areas, kind), yours, city: everyone, gap: yours - everyone };
  }).sort((a, b) => b.gap - a.gap);
}

function countRegions(city, areas) {
  const inRegion = (list, name) => list.filter((area) => area.region === name).length;
  return city.regions
    .map((name) => ({ name, visited: inRegion(areas, name), total: inRegion(city.areas, name) }))
    .filter((region) => region.total);
}
