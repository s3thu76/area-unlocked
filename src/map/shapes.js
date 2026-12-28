/** Turns a city's borders into paths the browser can draw, once per city. */

const paths = new WeakMap();

/** @returns {{areas: Path2D[], background: Path2D}} area paths in the same order as city.areas */
export function shapesOf(city) {
  if (!paths.has(city)) {
    paths.set(city, {
      areas: city.areas.map((area) => trace(area.polygons)),
      background: trace(city.background),
    });
  }
  return paths.get(city);
}

function trace(polygons) {
  const path = new Path2D();
  for (const ring of polygons.flat()) {
    ring.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
    path.closePath();
  }
  return path;
}
