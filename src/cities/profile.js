/**
 * What each neighbourhood is like, compared with the rest of its own city.
 *
 * Every city has more restaurants than museums, so raw counts would call everything a food area.
 * What matters is what an area has unusually much of. docs/analysis.md explains the reasoning.
 */
import { EVERYDAY, PARKS, PARK_AREA, UNKNOWN, VISITOR_COUNT } from '../kinds.js';
import { deviation, mean, sum } from '../lib/maths.js';

const COUNTED_KINDS = 6; // everything except parks, which are measured by area
const FEWEST_IN_CITY = 60; // below this there isn't enough to compare
const SMOOTHING = 18; // pretend every area also has this many perfectly average places
const VISITOR_SMOOTHING = 15;
const FEW_PLACES = 30;

export function profileCity(city) {
  const { areas } = city;
  const cityCounts = Array(COUNTED_KINDS).fill(0);
  for (const area of areas) {
    const counts = area.counts.slice(0, COUNTED_KINDS);
    counts.forEach((count, kind) => (cityCounts[kind] += count));
    area.total = sum(counts);
  }

  const everything = sum(cityCounts);
  city.hasCounts = everything > FEWEST_IN_CITY;
  if (!city.hasCounts) {
    for (const area of areas) area.kind = UNKNOWN;
    return city;
  }

  const cityShares = cityCounts.map((count) => count / everything);
  for (const area of areas) {
    area.standsOut = [];
    area.shares = cityShares.map(
      (share, kind) => (area.counts[kind] + SMOOTHING * share) / (area.total + SMOOTHING),
    );
  }

  // Nearly empty areas say little about what's normal, so they don't get a vote.
  const settled = areas.filter((area) => area.total >= 8);
  const typical = settled.length > 5 ? settled : areas;
  for (let kind = 0; kind < COUNTED_KINDS; kind++) compare(areas, typical, kind);

  for (const area of areas) {
    const parkKm2 = area.counts[PARK_AREA] / 1000;
    const parkShare = Math.min(0.8, parkKm2 / area.km2);
    area.kind = area.setByHand ?? chooseKind(area, parkKm2, parkShare);
    // Big parks spill over borders, so what counts as park in a built-up area is capped.
    area.shares[PARKS] = area.kind === PARKS ? Math.max(parkShare, 0.6) : Math.min(parkShare, 0.15);
  }
  compare(areas, areas, PARKS);
  rankByVisitors(areas, cityCounts);
  return city;
}

/** How far every area's share of one kind is above or below the typical share. */
function compare(areas, typical, kind) {
  const shares = typical.map((area) => area.shares[kind]);
  const middle = mean(shares);
  const spread = deviation(shares);
  for (const area of areas) area.standsOut[kind] = (area.shares[kind] - middle) / spread;
}

/** An area is whatever it has unusually much of, as long as that rests on more than a place or two. */
function chooseKind(area, parkKm2, parkShare) {
  const { counts, total, shares, standsOut } = area;
  let best = EVERYDAY;
  for (let kind = 0; kind < EVERYDAY; kind++) {
    const enough = counts[kind] >= 4 || (counts[kind] >= 3 && counts[kind] / total >= 0.3);
    if (enough && standsOut[kind] > standsOut[best]) best = kind;
  }
  const mostlyPark = total < FEW_PLACES && parkShare > 0.3 && parkKm2 >= 0.4;
  const clearlyElse = standsOut[best] > 1.5 && shares[best] > 0.3;
  return area.isPark || (mostlyPark && !clearlyElse) ? PARKS : best;
}

/** Hotels and sights against everyday places, as a rank within the city. */
function rankByVisitors(areas, cityCounts) {
  const visitorPlaces = sum(areas.map((area) => area.counts[VISITOR_COUNT]));
  const everydayPlaces = cityCounts[EVERYDAY];
  const usual = visitorPlaces / (visitorPlaces + everydayPlaces || 1);
  const visitorShare = ({ counts }) =>
    (counts[VISITOR_COUNT] + VISITOR_SMOOTHING * usual) /
    (counts[VISITOR_COUNT] + counts[EVERYDAY] + VISITOR_SMOOTHING);

  const ranked = areas
    .map((area) => ({ area, share: visitorShare(area) }))
    .sort((a, b) => a.share - b.share);
  ranked.forEach(({ area }, position) => {
    area.visitorRank = ranked.length > 1 ? position / (ranked.length - 1) : 0.5;
  });
}
