/** Fetches and keeps the street tiles from OpenFreeMap. Without them the map is just plainer. */
import { SERVICES } from '../config.js';
import { clamp } from '../lib/maths.js';
import { WORLD, scaleAt } from '../lib/projection.js';
import { readTile } from './vector-tile.js';

const TILE_SIZE = 4096; // tile coordinates run from 0 to this
const MOST_KEPT = 220;
const RETRY_AFTER = 8_000;

/** One step coarser than usual: far less to download, and a calmer map. */
const tileZoomFor = (zoom) => clamp(Math.floor(zoom - 1.1), 8, 14);

export class StreetTiles {
  #template = null;
  #started = false;
  #tiles = new Map(); // oldest first, so the ones not used for longest are dropped first
  #waiting = 0;
  #announce;
  #timer = 0;

  /** @param {() => void} onChange  called when there is something new to draw */
  constructor(onChange) {
    this.#announce = onChange;
  }

  /** How many tiles are still on their way. */
  get waiting() {
    return this.#waiting;
  }

  /** Ask where the tiles are. Only the first call does anything, when the first city opens. */
  async start() {
    if (this.#started) return;
    this.#started = true;
    try {
      const response = await fetch(SERVICES.tiles);
      if (!response.ok) return;
      const [template] = (await response.json()).tiles;
      if (new URL(template).origin !== new URL(SERVICES.tiles).origin) return;
      this.#template = template;
      this.#announce();
    } catch {
      // Offline or blocked. The neighbourhoods are still there.
    }
  }

  /**
   * The tiles that cover a view and have arrived, each with its corner and scale in map units.
   * With `fetchMissing`, the others are requested.
   */
  covering(city, view, width, height, { fetchMissing = false } = {}) {
    if (!this.#template) return [];
    const zoom = tileZoomFor(view.zoom);
    const across = 2 ** zoom;
    const size = WORLD / across;
    const scale = scaleAt(view.zoom);
    const columnAt = (screenX) =>
      Math.floor((city.originX + view.x + (screenX - width / 2) / scale) / size);
    const rowAt = (screenY) =>
      Math.floor((city.originY + view.y + (screenY - height / 2) / scale) / size);

    const ready = [];
    const lastRow = Math.min(across - 1, rowAt(height));
    for (let row = Math.max(0, rowAt(0)); row <= lastRow; row++) {
      for (let column = columnAt(0); column <= columnAt(width); column++) {
        const wrapped = ((column % across) + across) % across;
        const key = `${zoom}/${wrapped}/${row}`;
        const tile = this.#tiles.get(key);
        if (!tile) {
          if (fetchMissing) this.#fetch(key);
          continue;
        }
        this.#tiles.delete(key); // back to the end of the line
        this.#tiles.set(key, tile);
        if (!tile.paths) continue;
        ready.push({
          paths: tile.paths,
          zoom,
          x: column * size - city.originX,
          y: row * size - city.originY,
          scale: size / TILE_SIZE,
        });
      }
    }
    return ready;
  }

  async #fetch(key) {
    const tile = { paths: null };
    this.#tiles.set(key, tile);
    this.#waiting++;
    while (this.#tiles.size > MOST_KEPT) this.#tiles.delete(this.#tiles.keys().next().value);
    try {
      const response = await fetch(this.#template.replace('{z}/{x}/{y}', key));
      const isEmpty = response.status === 204; // open sea
      if (response.ok && !isEmpty) tile.paths = readTile(await response.arrayBuffer());
    } catch {
      setTimeout(() => this.#tiles.delete(key), RETRY_AFTER);
    }
    this.#waiting--;
    // Tiles arrive in bursts, so wait a moment and draw them together.
    clearTimeout(this.#timer);
    this.#timer = setTimeout(this.#announce, this.#waiting ? 160 : 20);
  }
}
