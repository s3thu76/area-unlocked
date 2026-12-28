/** Behind the title, a city lights itself up, one neighbourhood at a time. */
import { EVERYDAY } from '../kinds.js';

const LIT_AT_FIRST = 16;
const EVERY = 1500; // ms

/**
 * @param {import('../map/map-view.js').MapView} map
 * @param {import('../cities/built-in.js').City} city
 */
export function playBackdrop(map, city) {
  const visited = new Set();
  const [left, top, right, bottom] = city.home;
  const colourful = city.areas.filter(
    ({ x, y, kind }) => kind !== EVERYDAY && x > left && x < right && y > top && y < bottom,
  );
  const upNext = shuffle(colourful);
  const atFirst = Math.min(LIT_AT_FIRST, Math.floor(colourful.length / 4));
  for (const area of upNext.splice(0, atFirst)) visited.add(area.index);
  map.show(city, visited);
  if (map.isCalm) return;

  const timer = setInterval(() => {
    const isOver = map.visited !== visited || visited.size > colourful.length * 0.6;
    if (isOver || !upNext.length) clearInterval(timer);
    else if (!document.hidden && !map.isRevealing) map.unlock(upNext.shift());
  }, EVERY);
}

const shuffle = (list) =>
  list
    .map((item) => ({ item, order: Math.random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ item }) => item);
