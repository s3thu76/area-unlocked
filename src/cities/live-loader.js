/** Builds a live city step by step, saying what's happening and stopping if nobody wants it. */
import { loadLivePlan, saveLivePlan } from '../saved-maps.js';
import { countPlaces, placesNear } from '../services/openstreetmap.js';
import { CELL_RADIUS, FEWEST_SITES, chooseSites, createLiveCity, findHub } from './live.js';

/** Something the visitor should read, rather than something that broke. */
export class CityProblem extends Error {}

/** Positions are rounded to about a kilometre before they leave the device. */
const rounded = (degrees) => Math.round(degrees * 100) / 100;

/**
 * @param {object} request
 * @param {number} request.latitude
 * @param {number} request.longitude
 * @param {string} [request.name]             what the visitor asked for, if they typed something
 * @param {(text: string) => void} request.say
 * @param {() => boolean} request.isCancelled
 * @returns {Promise<import('./built-in.js').City | null>} null if it was cancelled
 */
export async function loadLiveCity({ latitude, longitude, name, say, isCancelled }) {
  say(`Looking up the neighbourhoods ${name ? `of ${name}` : 'around you'}…`);
  let centre = [rounded(latitude), rounded(longitude)];
  let places = await placesNear(...centre);
  if (isCancelled()) return null;

  // Standing in a suburb? Move the map to the middle of the city it belongs to.
  const hub = findHub(places, latitude, longitude);
  if (hub && hub.km < 8) {
    centre = [rounded(hub.lat), rounded(hub.lon)];
    if (hub.km > 2.5) places = await placesNear(...centre);
    if (isCancelled()) return null;
  }

  const id = centre.join(',');
  const plan = loadLivePlan(id) || {
    id,
    name: name || hub?.name || 'Your area',
    lat: centre[0],
    lon: centre[1],
    sites: chooseSites(places, ...centre, hub?.name),
    counts: null,
  };
  if (plan.sites.length < FEWEST_SITES) {
    const where = name ? `in ${name}` : 'around here';
    throw new CityProblem(
      `OpenStreetMap doesn't name enough neighbourhoods ${where} to draw a map. Try the nearest big city.`,
    );
  }

  if (!plan.counts) {
    say(
      `Found ${plan.sites.length} neighbourhoods in ${plan.name}. Counting the shops, bars and parks…`,
    );
    // The map still works without the counts. It just can't say what kind of explorer you are.
    plan.counts = await countPlaces(plan.sites, CELL_RADIUS).catch(() => null);
    if (isCancelled()) return null;
  }
  saveLivePlan(plan);
  return createLiveCity(plan);
}
