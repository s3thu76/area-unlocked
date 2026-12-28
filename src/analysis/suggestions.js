/** Where to go next: first what you're missing, then whatever is right around the corner. */
import { KINDS, PARKS } from '../kinds.js';
import { plural } from '../lib/text.js';

const HOW_MANY = 3;
const CLOSE = 2.5; // km

export function suggestAreas(city, visited, lacking) {
  const seen = city.areas.filter((area) => visited.has(area.index));
  if (!seen.length) return [];

  const candidates = city.areas
    .filter((area) => !visited.has(area.index))
    .map((area) => ({ area, ...closestTo(area, seen, city) }));
  const chosen = [];
  const isFree = ({ area }) => !chosen.some((pick) => pick.area === area);

  // The closest good example of each of the two things you go to least.
  if (city.hasCounts) {
    for (const { kind } of lacking.slice(0, 2)) {
      const best = candidates
        .filter(isFree)
        .filter(({ area }) => area.kind === kind && (kind === PARKS || area.counts[kind] >= 3))
        .sort((a, b) => appeal(b, kind) - appeal(a, kind))[0];
      if (best) chosen.push({ area: best.area, reason: reasonFor(best, kind) });
    }
  }

  // Then the busiest of the five nearest areas you haven't been to.
  const nextDoor = candidates
    .filter(isFree)
    .filter(({ area }) => !city.hasCounts || area.total >= 8 || area.kind === PARKS)
    .sort((a, b) => a.km - b.km)
    .slice(0, 5)
    .sort((a, b) => (b.area.total || 0) - (a.area.total || 0));
  nextDoor.slice(0, HOW_MANY - chosen.length).forEach(({ area, neighbour }, i) => {
    const reason =
      i === 0
        ? `Right next to ${neighbour.name}, and you've been there. No excuse.`
        : `Next door to ${neighbour.name}.`;
    chosen.push({ area, reason });
  });
  return chosen;
}

function closestTo(area, seen, city) {
  let neighbour = null;
  let distance = Infinity;
  for (const other of seen) {
    const away = Math.hypot(area.x - other.x, area.y - other.y);
    if (away < distance) {
      distance = away;
      neighbour = other;
    }
  }
  return { neighbour, km: (distance * city.metresPerUnit) / 1000 };
}

/** Typical of its kind, not far away, and with enough going on. */
const appeal = ({ area, km }, kind) =>
  Math.min(area.standsOut[kind], 1.8) - km / 3 + Math.log10(area.total + 2) * 1.1;

function reasonFor({ area, neighbour, km }, kind) {
  const { place, places } = KINDS[kind];
  const what =
    kind === PARKS ? 'Plenty of green space' : `About ${plural(area.counts[kind], place, places)}`;
  return `${what}${km < CLOSE ? `, close to ${neighbour.name}` : ''}.`;
}
