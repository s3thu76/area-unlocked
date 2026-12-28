/**
 * What the browser remembers between visits. Nothing here ever leaves the device.
 *
 * Areas are saved by name, not position, so a saved map survives a city being edited.
 */

const PREFIX = 'area-unlocked:';

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + key));
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Private windows and full storage: the map still works, it just won't be remembered.
  }
}

/** @returns {Set<number>} positions of the areas unlocked in this city last time */
export function loadVisited(city) {
  const indexByName = new Map(city.areas.map((area) => [area.name, area.index]));
  const names = read(city.id) || [];
  return new Set(names.map((name) => indexByName.get(name)).filter((index) => index !== undefined));
}

export function saveVisited(city, visited) {
  write(
    city.id,
    [...visited].map((index) => city.areas[index].name),
  );
  // Having a look at another city doesn't replace the one to continue with.
  if (visited.size || read('last')?.id === city.id) {
    write('last', { id: city.id, name: city.name, n: visited.size });
  }
}

/** The city to continue with: the last one with something unlocked. */
export function lastCity() {
  const last = read('last');
  return last?.n ? { id: last.id, name: last.name } : null;
}

/**
 * The recipe for a city that was built live, so it opens at once next time.
 * `s` and `c` are the names these two had in the first version. Keep them, or people lose maps.
 */
export function loadLivePlan(id) {
  const saved = read(`city:${id}`);
  if (!saved) return null;
  const { name, lat, lon, s: sites, c: counts } = saved;
  return { id, name, lat, lon, sites, counts };
}

export function saveLivePlan({ id, name, lat, lon, sites, counts }) {
  write(`city:${id}`, { id, name, lat, lon, s: sites, c: counts });
}
