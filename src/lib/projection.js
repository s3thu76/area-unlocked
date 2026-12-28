/**
 * Map maths. Everything on the map is measured in "map units": pixels of a web map at zoom 12,
 * counted from the middle of the city. Units are small enough to stay exact and the same in every
 * direction, so distances inside one city need no further conversion.
 */

/** The width of the whole world in map units, which is 256-pixel tiles at zoom 12. */
export const WORLD = 256 * 4096;
export const BASE_ZOOM = 12;

export const longitudeToX = (longitude) => ((longitude + 180) / 360) * WORLD;

export function latitudeToY(latitude) {
  const sine = Math.sin((latitude * Math.PI) / 180);
  return (0.5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI)) * WORLD;
}

/** How many metres one map unit covers at this latitude. */
export const metresPerUnit = (latitude) =>
  (156543.03392 * Math.cos((latitude * Math.PI) / 180)) / 4096;

/** Screen pixels per map unit at this zoom. */
export const scaleAt = (zoom) => 2 ** (zoom - BASE_ZOOM);
