/**
 * Looking things up in OpenStreetMap: named neighbourhoods, places to count, and cities by name.
 * QLever does the heavy lifting. If it doesn't answer, Overpass can still name the neighbourhoods,
 * and QLever can still find a city if Nominatim doesn't.
 */
import { SERVICES } from '../config.js';
import { cityQuery, countsQuery, placesQuery } from './queries.js';
import { postForm, requestJson } from './request.js';

const SEARCH_REACH = 14_000; // metres
const PLACE_KINDS = ['suburb', 'quarter', 'city', 'town', 'village'];
const ENOUGH = 45; // suburbs and quarters, before small neighbourhoods are asked for too

/**
 * A named place, as mapped by volunteers.
 *
 * @typedef {object} Place
 * @property {string} name
 * @property {string} [english]
 * @property {string} kind          "suburb", "quarter", "neighbourhood", "city", "town" or "village"
 * @property {number} population    0 when unknown
 * @property {boolean} wellKnown    has a Wikipedia article
 * @property {number} lat
 * @property {number} lon
 */

/** @returns {Promise<Place[]>} */
export async function placesNear(latitude, longitude) {
  try {
    const find = async (kinds) => {
      const query = placesQuery({ latitude, longitude, kinds, reachInMetres: SEARCH_REACH });
      return (await askQLever(query)).map(placeFromQLever).filter(hasPosition);
    };
    const places = await find(PLACE_KINDS);
    const districts = places.filter(({ kind }) => kind === 'suburb' || kind === 'quarter');
    if (districts.length < ENOUGH) places.push(...(await find(['neighbourhood'])));
    return places;
  } catch {
    return placesFromOverpass(latitude, longitude);
  }
}

/** @returns {Promise<number[][]>} for each site, the eight numbers described in kinds.js */
export async function countPlaces(sites, reachInKm) {
  const counts = sites.map(() => Array(8).fill(0));
  for (const row of await askQLever(countsQuery(sites, reachInKm), 26_000)) {
    const site = counts[Number(row.i.value)];
    if (!site) continue;
    for (let i = 0; i < 8; i++) site[i] = Math.round(Number(row[`a${i + 1}`]?.value || 0));
  }
  return counts;
}

/** @returns {Promise<{lat: number, lon: number, name: string} | null>} null if there's no such city */
export async function findCity(text) {
  const typed = text
    .replace(/\s+/g, ' ')
    .replace(/(^|[\s-])\p{L}/gu, (letter) => letter.toUpperCase());
  try {
    return await findWithNominatim(text, typed);
  } catch {
    return findWithQLever(typed.split(',')[0]);
  }
}

async function findWithNominatim(text, typed) {
  const options = 'format=jsonv2&layer=address&limit=5&accept-language=en';
  const url = `${SERVICES.search}?${options}&q=${encodeURIComponent(text)}`;
  const results = await requestJson(url, { timeout: 9_000 });
  const isPlace = ({ category }) => category === 'place' || category === 'boundary';
  const tooBig = /^(country|county|region|continent|postcode)$/;
  const match =
    results.find((result) => isPlace(result) && !tooBig.test(result.addresstype)) ||
    results.find(isPlace);
  return match ? { lat: +match.lat, lon: +match.lon, name: match.name || typed } : null;
}

async function findWithQLever(name) {
  const rows = await askQLever(cityQuery(name), 12_000);
  const largest = rows
    .map((row) => ({ ...positionOf(row.c?.value), population: Number(row.pop?.value) || 0 }))
    .filter(hasPosition)
    .sort((a, b) => b.population - a.population)[0];
  return largest ? { lat: largest.lat, lon: largest.lon, name } : null;
}

async function askQLever(query, timeout) {
  const headers = { Accept: 'application/sparql-results+json' };
  const answer = await postForm(SERVICES.places, 'query', query, { headers, timeout });
  return answer.results.bindings;
}

async function placesFromOverpass(latitude, longitude) {
  const kinds = [...PLACE_KINDS, 'neighbourhood'].join('|');
  const query = `[out:json][timeout:20];nwr[place~"^(${kinds})$"][name](around:${SEARCH_REACH},${latitude},${longitude});out tags center qt 5000;`;
  const { elements } = await postForm(SERVICES.placesBackup, 'data', query);
  return elements
    .map(({ tags, center, lat, lon }) => ({
      name: tags.name,
      english: tags['name:en'],
      kind: tags.place,
      population: wholeNumber(tags.population),
      wellKnown: Boolean(tags.wikipedia),
      lat: lat ?? center?.lat,
      lon: lon ?? center?.lon,
    }))
    .filter(hasPosition);
}

const placeFromQLever = (row) => ({
  name: row.n.value,
  english: row.e?.value,
  kind: row.p.value,
  population: wholeNumber(row.pop?.value),
  wellKnown: Boolean(row.wp),
  ...positionOf(row.c?.value),
});

/** Populations are typed in by hand: "443 037", "443,037" and "443.037" are all out there. */
const wholeNumber = (text = '') => parseInt(text.replace(/[ ,.]/g, ''), 10) || 0;

const hasPosition = ({ lat }) => lat !== undefined;

function positionOf(wellKnownText = '') {
  const match = /POINT\s*\(\s*(-?[\d.]+)\s+(-?[\d.]+)/i.exec(wellKnownText);
  return match ? { lon: Number(match[1]), lat: Number(match[2]) } : {};
}
