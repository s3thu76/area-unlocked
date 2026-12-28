/**
 * Ties everything together. Each module in map/, ui/ and cities/ does one job and reports back.
 * This file holds what's going on and decides what happens next.
 */
import { analyse } from './analysis/analyse.js';
import { builtInIdFor } from './cities/aliases.js';
import { nearestArea } from './cities/area.js';
import { CityShelf } from './cities/built-in.js';
import { CityProblem, loadLiveCity } from './cities/live-loader.js';
import { createLiveCity } from './cities/live.js';
import { byId, prefersCalm, wideScreen } from './lib/dom.js';
import { latitudeToY, longitudeToX } from './lib/projection.js';
import { listenForGestures } from './map/gestures.js';
import { forgetMeasurements } from './map/labels.js';
import { MapView } from './map/map-view.js';
import { lastCity, loadLivePlan, loadVisited, saveVisited } from './saved-maps.js';
import { findCity } from './services/openstreetmap.js';
import { decodeMap, encodeMap, readHash } from './share-link.js';
import { initAreaList, openAreaList } from './ui/area-list.js';
import { playBackdrop } from './ui/backdrop.js';
import * as messages from './ui/messages.js';
import { initPanel, renderHandleLine, renderPanel } from './ui/panel.js';
import { showPicture } from './ui/picture.js';
import { initSheet, peekHeight, setSheetOpen } from './ui/sheet.js';
import * as start from './ui/start-screen.js';

const PIER = 700; // metres outside every border that still count as being in the nearest area
const NEARBY = { standing: 4000, searching: 1200 }; // metres from a built-in city to open it

/** Whose map is on screen: nobody's (choosing a city), your own, or the one in a shared link. */
const MODES = { choosing: 'choosing', own: 'own', guest: 'guest' };

const cities = new CityShelf(JSON.parse(byId('cities').textContent));

let mode = MODES.choosing;
let modeBefore = MODES.own; // to go back to when the start screen is closed
let analysis = null;
let liveRequest = 0; // goes up to cancel whatever live city is being built

const map = new MapView({
  canvas: byId('map'),
  overlay: byId('overlay'),
  measureStage: () => byId('stage').getBoundingClientRect(),
  padding: coveredEdges,
  calm: prefersCalm,
});

export function startApp() {
  listenForGestures(map, byId('overlay'), { tap: toggleArea, hover: describeArea });
  initSheet(() => analysis && renderHandleLine(analysis));
  initPanel({ action: runAction, suggestion: showSuggestion });
  initAreaList(setVisited);
  start.initStartScreen({
    locate: openWhereIAm,
    resume: openLastCity,
    pick: (id) => openCity(cities.get(id)),
    search: openBySearch,
    close: closeStart,
  });

  byId('city-button').addEventListener('click', openStart);
  byId('list-button').addEventListener('click', openList);
  byId('fit-button').addEventListener('click', () => map.fitCity(600));
  byId('zoom-in').addEventListener('click', () => zoomBy(0.8));
  byId('zoom-out').addEventListener('click', () => zoomBy(-0.8));
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('click', ({ target }) => {
      if (target === dialog || target.closest('[data-close]')) dialog.close(); // or tap outside it
    });
  }

  const onResize = () => {
    map.resize();
    keepNamesClear();
  };
  if (window.ResizeObserver) new ResizeObserver(onResize).observe(byId('stage'));
  else window.addEventListener('resize', onResize);
  window.addEventListener('hashchange', openSharedMap);
  document.fonts?.ready.then(() => {
    forgetMeasurements();
    map.requestFrame();
  });

  renderStartChoices();
  if (!openSharedMap()) playBackdrop(map, cities.forTimeZone(localTimeZone()));
}

function localTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return '';
  }
}

// ---- Opening a city ----

/**
 * @param {import('./cities/built-in.js').City} city
 * @param {object} [options]
 * @param {Set<number>} [options.guestMap]              someone else's unlocked areas
 * @param {{latitude: number, longitude: number}} [options.standingAt]
 */
function openCity(city, { guestMap, standingAt } = {}) {
  liveRequest++; // whatever was being built is no longer wanted
  const visited = guestMap || loadVisited(city);
  mode = guestMap ? MODES.guest : MODES.own;
  if (mode === MODES.own) saveVisited(city, visited);

  document.title = `${city.name} on Area Unlocked`;
  byId('source-line').textContent = 'OpenFreeMap © OpenMapTiles, data from OpenStreetMap';
  messages.hideNote();
  start.hideStart();
  setSheetOpen(false);
  map.interactive = true;
  map.tiles.start();
  map.show(city, visited);
  update();

  if (guestMap) {
    note(`You're looking at someone else's ${city.name}.`, 'Start mine', startOwnMap);
  } else if (standingAt) {
    placeVisitor(standingAt);
  } else if (!visited.size) {
    const how = wideScreen.matches ? 'Click' : 'Zoom in and tap';
    note(`${how} every neighbourhood you've been to.`);
  }
}

/** The first one is free: unlock the area someone is standing in, and fly there. */
function placeVisitor({ latitude, longitude }) {
  const { city } = map;
  const x = longitudeToX(longitude) - city.originX;
  const y = latitudeToY(latitude) - city.originY;
  const area = nearestArea(city, x, y, PIER);
  if (!area) {
    note("You're just outside this map. Pick the places you've been to.");
    return;
  }

  map.here = { x, y, since: performance.now() };
  const reach = Math.max(area.room * 4, 34);
  const closeUp = map.fitting([area.x - reach, area.y - reach, area.x + reach, area.y + reach]);
  const arrive = () => {
    if (map.city !== city || mode !== MODES.own) return; // gone somewhere else in the meantime
    if (map.visited.has(area.index)) {
      messages.showToast(area, "You're here");
      return;
    }
    map.unlock(area, [x, y]);
    save();
    update();
    messages.showToast(area, "You're here, so this one's free");
  };
  setTimeout(() => {
    if (map.city === city) map.flyTo(closeUp, 1300, arrive);
  }, 250);
}

/** Open the map in the address, if there is one. */
function openSharedMap() {
  const link = readHash(location.hash);
  if (!link || !cities.has(link.cityId)) return false;
  const city = cities.get(link.cityId);
  const guestMap = decodeMap(city, link.bits);
  if (guestMap) openCity(city, { guestMap });
  return guestMap !== null;
}

function startOwnMap() {
  history.replaceState(null, '', location.pathname + location.search);
  openCity(map.city);
}

function openLastCity() {
  const last = lastCity();
  if (!last) return;
  if (cities.has(last.id)) {
    openCity(cities.get(last.id));
    return;
  }
  const plan = loadLivePlan(last.id);
  if (plan) openCity(createLiveCity(plan));
  else start.say('That map needs to be built again. Search for the city below.');
}

function openWhereIAm() {
  const isSecure = window.isSecureContext || location.protocol === 'file:';
  if (!navigator.geolocation || !isSecure) {
    start.say(
      'Location only works when this page is opened from a secure web link. Pick a city below instead.',
    );
    return;
  }
  start.setBusy(true);
  start.say('Asking your browser where you are…');
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => openNear({ ...positionOf(coords), isStanding: true }),
    (error) => {
      const what =
        error.code === error.PERMISSION_DENIED
          ? 'Your browser said no to sharing your location.'
          : "Your browser couldn't work out where you are.";
      stopWaiting(`${what} Pick a city below instead.`);
    },
    { timeout: 12_000, maximumAge: 600_000 },
  );
}

const positionOf = ({ latitude, longitude }) => ({ latitude, longitude });

async function openBySearch(text) {
  const builtInId = builtInIdFor(text);
  if (builtInId) {
    openCity(cities.get(builtInId));
    return;
  }
  start.setBusy(true);
  start.say(`Looking for ${text}…`);
  let found;
  try {
    found = await findCity(text);
  } catch {
    stopWaiting(
      "City search isn't answering right now. Try again in a minute, or pick one of these.",
    );
    return;
  }
  if (found) await openNear({ latitude: found.lat, longitude: found.lon, name: found.name });
  else {
    stopWaiting(`No city called "${text}" turned up. Check the spelling, or add the country.`);
  }
}

/** Open the built-in city at this position, or build one on the spot. */
async function openNear({ latitude, longitude, name, isStanding = false }) {
  const standingAt = isStanding ? { latitude, longitude } : undefined;
  const reach = isStanding ? NEARBY.standing : NEARBY.searching;
  const builtIn = cities.near(latitude, longitude, reach);
  if (builtIn) {
    openCity(builtIn, { standingAt });
    return;
  }

  const request = ++liveRequest;
  const isCancelled = () => request !== liveRequest;
  start.setBusy(true);
  let city;
  try {
    const { say } = start;
    city = await loadLiveCity({ latitude, longitude, name, say, isCancelled });
  } catch (problem) {
    if (isCancelled()) return;
    stopWaiting(
      problem instanceof CityProblem
        ? problem.message
        : "The map service isn't answering right now. Try again in a minute, or pick one of these cities.",
    );
    return;
  }
  if (city) openCity(city, { standingAt });
}

function stopWaiting(message) {
  start.setBusy(false);
  start.say(message);
}

// ---- The start screen ----

function openStart() {
  modeBefore = mode;
  mode = MODES.choosing;
  map.interactive = false;
  map.hovered = null;
  messages.hideNote();
  messages.hideToast();
  messages.hideTooltip();
  setSheetOpen(false);
  start.showStart({ canClose: true });
  renderStartChoices();
  map.requestFrame();
}

function closeStart() {
  liveRequest++;
  mode = modeBefore;
  map.interactive = true;
  start.hideStart();
  update();
  map.invalidate();
}

function renderStartChoices() {
  start.renderChoices({ cities: cities.list, currentId: map.city?.id, last: lastCity() });
}

// ---- Unlocking ----

function toggleArea(area, spot) {
  messages.hideTooltip();
  if (mode === MODES.guest) {
    note("This is someone else's map.", 'Start mine', startOwnMap);
    return;
  }
  messages.hideNote();
  if (map.visited.has(area.index)) {
    map.lock(area);
    messages.hideToast();
  } else {
    map.unlock(area, spot);
    messages.showToast(area);
  }
  save();
  update();
}

/** From the list, where there's nothing to animate. */
function setVisited(area, isVisited) {
  if (isVisited) map.visited.add(area.index);
  else map.visited.delete(area.index);
  messages.hideNote();
  save();
  map.invalidate();
  update();
}

function clearMap() {
  map.visited.clear();
  save();
  map.invalidate();
  update();
}

function save() {
  if (mode === MODES.own) saveVisited(map.city, map.visited);
}

/** Read the map again and show what it says. */
function update() {
  analysis = analyse(map.city, map.visited);
  renderPanel({
    city: map.city,
    analysis,
    isGuest: mode === MODES.guest,
    labelsSetByHand: cities.labelsSetByHand,
  });
  keepNamesClear();
}

// ---- Buttons ----

function runAction(action, button) {
  const actions = {
    'start-own': startOwnMap,
    'copy-link': () => copyLink(button),
    picture: () => makePicture(button),
    list: openList,
    clear: clearMap,
  };
  actions[action]();
}

function openList() {
  openAreaList({ city: map.city, visited: map.visited, isGuest: mode === MODES.guest });
}

async function makePicture(button) {
  if (button.getAttribute('aria-busy')) return; // one at a time
  const label = button.textContent;
  button.setAttribute('aria-busy', 'true'); // disabling it would lose the keyboard's place
  button.textContent = 'Drawing…';
  try {
    await showPicture({ city: map.city, visited: map.visited, analysis, tiles: map.tiles });
  } finally {
    button.removeAttribute('aria-busy');
    button.textContent = label;
  }
}

async function copyLink(button) {
  const page = location.href.replace(/#.*$/, '');
  const link = `${page}#${encodeMap(map.city, map.visited)}`;
  try {
    await navigator.clipboard.writeText(link);
  } catch {
    window.prompt('Copy this link', link);
    return;
  }
  const label = button.textContent;
  button.textContent = 'Link copied';
  setTimeout(() => (button.textContent = label), 1800);
}

/** Fly to a suggestion and point it out, without unlocking it. */
function showSuggestion(index) {
  const area = map.city.areas[index];
  const reach = area.room * 3.2;
  setSheetOpen(false);
  map.hovered = area;
  map.flyTo(map.fitting([area.x - reach, area.y - reach, area.x + reach, area.y + reach]), 800);
  messages.showToast(area, 'Not unlocked yet');
  setTimeout(() => {
    if (map.hovered === area) map.hovered = null;
  }, 3400);
}

const zoomBy = (steps) => map.flyTo({ zoom: map.limitZoom(map.view.zoom + steps) }, 240);

function describeArea(area, position) {
  if (area) messages.showTooltip(area, map.visited.has(area.index), position, map);
  else messages.hideTooltip();
}

// ---- Layout ----

function note(text, button = 'Got it', onClick = hideNote) {
  messages.showNote(text, button, onClick);
  keepNamesClear();
}

function hideNote() {
  messages.hideNote();
  keepNamesClear();
}

/** How much of each edge of the map is covered by the title, the sheet or the start screen. */
function coveredEdges({ width, height }) {
  if (mode === MODES.choosing) {
    return wideScreen.matches
      ? { left: width * 0.42, right: 10, top: 10, bottom: 10 }
      : { left: 10, right: 10, top: 10, bottom: height * 0.56 };
  }
  if (wideScreen.matches) return { left: 26, right: 26, top: 26, bottom: 26 };
  return { left: 12, right: 12, top: 104, bottom: peekHeight() + 26 };
}

/** Tell the map where the buttons and messages are, so no name ends up underneath one. */
function keepNamesClear() {
  const stage = byId('stage').getBoundingClientRect();
  const gap = 6;
  map.obstacles = ['city-button', 'score', 'note', 'tools', 'source-line']
    .map((id) => byId(id).getBoundingClientRect())
    .filter((box) => box.width)
    .map((box) => [
      box.left - stage.left - gap,
      box.top - stage.top - gap,
      box.right - stage.left + gap,
      box.bottom - stage.top + gap,
    ]);
}
