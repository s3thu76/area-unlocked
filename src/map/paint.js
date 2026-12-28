/**
 * Paints the map: fog everywhere, daylight where you've been. Used for the map on screen and for
 * the picture people share, so it depends on nothing but what it's given.
 */
import { kindOf } from '../kinds.js';
import { clamp } from '../lib/maths.js';
import { scaleAt } from '../lib/projection.js';
import { fogTexture } from './fog.js';
import { COLOURS } from './palette.js';
import { shapesOf } from './shapes.js';

/** Rings of light around an unlocked area, widest and faintest first: [width, strength]. */
const GLOW = [
  [17, 0.1],
  [10, 0.14],
  [5, 0.2],
];
const QUICK_GLOW = [[10, 0.2]];

/**
 * @param {HTMLCanvasElement} canvas  resized to fit
 * @param {object} scene
 * @param {import('../cities/built-in.js').City} scene.city
 * @param {Set<number>} scene.visited
 * @param {{x: number, y: number, zoom: number}} scene.view  the middle of the picture
 * @param {number} scene.width     in CSS pixels
 * @param {number} scene.height
 * @param {number} scene.density   canvas pixels per CSS pixel
 * @param {object[]} [scene.tiles]    from StreetTiles.covering
 * @param {boolean} [scene.quick]     leave out the fine detail while the map is moving
 */
export function paintMap(canvas, scene) {
  const { city, visited, view, width, height, density, tiles = [], quick = false } = scene;
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);

  const context = canvas.getContext('2d');
  const scale = scaleAt(view.zoom) * density;
  const pixel = density / scale; // one CSS pixel, in map units
  const left = canvas.width / 2 - view.x * scale;
  const top = canvas.height / 2 - view.y * scale;
  const useMapUnits = () => context.setTransform(scale, 0, 0, scale, left, top);

  const shapes = shapesOf(city);
  const inView = city.areas.filter(({ box }) => {
    const halfWidth = (width / 2) * pixel;
    const halfHeight = (height / 2) * pixel;
    return (
      box[2] > view.x - halfWidth &&
      box[0] < view.x + halfWidth &&
      box[3] > view.y - halfHeight &&
      box[1] < view.y + halfHeight
    );
  });
  const lit = inView.filter((area) => visited.has(area.index));
  const dark = inView.filter((area) => !visited.has(area.index));

  /** Run `draw` for each tile, in that tile's own coordinates and clipped to its square. */
  const onEachTile = (draw) => {
    for (const tile of tiles) {
      const tileScale = scale * tile.scale;
      context.save();
      context.setTransform(tileScale, 0, 0, tileScale, left + tile.x * scale, top + tile.y * scale);
      context.beginPath();
      context.rect(0, 0, 4096, 4096);
      context.clip();
      draw(tile, density / tileScale);
      context.restore();
    }
  };
  const drawStreets = (streetColour, highwayColour) =>
    onEachTile((tile, tilePixel) => {
      const thickness = 2 ** clamp((view.zoom - 13) * 0.42, -0.6, 2) * tilePixel;
      context.lineCap = 'round';
      context.lineJoin = 'round';
      context.strokeStyle = streetColour;
      if (tile.zoom > 12 && !quick) {
        context.lineWidth = thickness;
        context.stroke(tile.paths.streets);
      }
      context.lineWidth = (tile.zoom > 11 ? 1.7 : 1.1) * thickness;
      context.stroke(tile.paths.roads);
      context.strokeStyle = highwayColour;
      context.lineWidth = 2.3 * thickness;
      context.stroke(tile.paths.highways);
    });

  // The ground. Without streets there is no water to draw either, so land has to stand out.
  const hasStreets = tiles.length > 0;
  context.fillStyle = hasStreets ? COLOURS.land : COLOURS.water;
  context.fillRect(0, 0, canvas.width, canvas.height);
  useMapUnits();
  context.lineJoin = 'round';
  if (!hasStreets) {
    context.fillStyle = COLOURS.land;
    context.fill(shapes.background, 'evenodd');
  }

  // Fog over every area you haven't been to. It keeps its size on screen as you zoom.
  const fog = context.createPattern(fogTexture(), 'repeat');
  fog.setTransform(new DOMMatrix([pixel * 2.5, 0, 0, pixel * 2.5, 0, 0]));
  context.fillStyle = fog;
  for (const { index } of dark) context.fill(shapes.areas[index], 'evenodd');

  onEachTile(({ paths }) => {
    context.fillStyle = COLOURS.park;
    context.globalAlpha = 0.55;
    context.fill(paths.park);
    context.globalAlpha = 1;
    context.fillStyle = COLOURS.water;
    context.fill(paths.water);
  });
  drawStreets(COLOURS.street, COLOURS.highway);
  useMapUnits();
  context.strokeStyle = COLOURS.border;
  context.lineWidth = 1.1 * pixel;
  for (const { index } of dark) context.stroke(shapes.areas[index]);

  if (lit.length) paintLitAreas();
  return hasStreets;

  function paintLitAreas() {
    for (const [glowWidth, strength] of quick ? QUICK_GLOW : GLOW) {
      context.lineWidth = glowWidth * pixel;
      context.globalAlpha = strength;
      for (const area of lit) {
        context.strokeStyle = kindOf(area).colour;
        context.stroke(shapes.areas[area.index]);
      }
    }
    context.globalAlpha = 1;

    const everythingLit = new Path2D();
    for (const area of lit) {
      context.fillStyle = kindOf(area).colour;
      context.fill(shapes.areas[area.index], 'evenodd');
      everythingLit.addPath(shapes.areas[area.index]);
    }

    if (hasStreets) {
      context.save();
      context.clip(everythingLit, 'evenodd');
      onEachTile(({ paths }) => {
        context.globalAlpha = 0.16;
        context.fillStyle = COLOURS.litPark;
        context.fill(paths.park);
        context.globalAlpha = 0.9;
        context.fillStyle = COLOURS.litWater;
        context.fill(paths.water);
        context.globalAlpha = 1;
      });
      drawStreets(COLOURS.litStreet, COLOURS.litHighway);
      context.restore();
    }

    useMapUnits();
    context.strokeStyle = COLOURS.water;
    context.lineWidth = 2.6 * pixel;
    for (const { index } of lit) context.stroke(shapes.areas[index]);
  }
}
