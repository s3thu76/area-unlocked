/**
 * The map on screen.
 *
 * Painting a whole city takes too long to do sixty times a second, so it's painted once, a little
 * larger than the screen, and that picture is slid and scaled while you move. When you stop, it's
 * painted again in full detail. Names, the pulse around your position and the outline under the
 * mouse live on a second canvas on top, because those do change every frame.
 */
import { contains } from '../cities/area.js';
import { clamp } from '../lib/maths.js';
import { scaleAt } from '../lib/projection.js';
import { drawNames } from './labels.js';
import { paintMap } from './paint.js';
import { COLOURS } from './palette.js';
import { shapesOf } from './shapes.js';
import { StreetTiles } from './street-tiles.js';
import { NO_PADDING, sameView, toMap, toScreen, viewFitting } from './view.js';

const OVERSCAN = 0.22; // how much is painted beyond each edge of the screen
const CLOSEST_ZOOM = 17;
const REVEAL_TIME = 620; // ms for daylight to spread over an area
const PULSE_FOR = 9000; // ms that your position keeps pulsing

export class MapView {
  /** The city to draw and what's unlocked in it. Null until the first call to `show`. */
  city = null;
  visited = new Set();

  /** Off behind the start screen: no names, no streets, no gestures. */
  interactive = false;

  /** Where the visitor is standing: {x, y, since}, or null. */
  here = null;

  view = { x: 0, y: 0, zoom: 12 };
  width = 0;
  height = 0;

  /** True while a finger or the mouse button is down. */
  held = false;

  #density = 1;
  #calm;
  #canvas;
  #overlay;
  #measureStage;
  #paddingNow;
  #home = null;
  #obstacles = [];
  #hovered = null;

  #painted = blankPicture();
  #previous = blankPicture();
  #stale = true;
  #frame = 0;
  #settling = 0;
  #reveal = null;
  #flight = null;

  /**
   * @param {object} options
   * @param {HTMLCanvasElement} options.canvas
   * @param {HTMLCanvasElement} options.overlay
   * @param {() => DOMRect} options.measureStage
   * @param {() => object} options.padding   how much of each edge is covered by the interface
   * @param {boolean} options.calm           skip every animation
   */
  constructor({ canvas, overlay, measureStage, padding, calm }) {
    this.#canvas = canvas;
    this.#overlay = overlay;
    this.#measureStage = measureStage;
    this.#paddingNow = padding;
    this.#calm = calm;
    this.tiles = new StreetTiles(() => this.invalidate());
  }

  get isCalm() {
    return this.#calm;
  }

  get isRevealing() {
    return this.#reveal !== null;
  }

  // ---- What to show ----

  /** Switch to a city, looking at its middle. */
  show(city, visited) {
    this.city = city;
    this.visited = visited;
    this.here = null;
    this.#hovered = null;
    this.#reveal = null;
    this.#flight = null;
    this.#home = city.home;
    this.resize();
    this.view = this.fitting(city.home);
    this.#painted.view = null;
    this.invalidate();
  }

  /** Something changed, so the map needs painting again. */
  invalidate() {
    this.#stale = true;
    this.requestFrame();
  }

  requestFrame() {
    if (!this.#frame) this.#frame = requestAnimationFrame((now) => this.#draw(now));
  }

  /** Match the size of the page. Turning a phone starts again from the middle of the city. */
  resize() {
    const stage = this.#measureStage();
    if (!stage.width) return;
    const widthChanged = this.width !== stage.width;
    this.width = stage.width;
    this.height = stage.height;
    this.#density = Math.min(window.devicePixelRatio || 1, 2);
    for (const canvas of [this.#canvas, this.#overlay]) {
      canvas.width = Math.round(this.width * this.#density);
      canvas.height = Math.round(this.height * this.#density);
    }
    if (this.city && widthChanged) this.view = this.fitting(this.#home);
    this.invalidate();
  }

  /** Parts of the screen that names should stay clear of, as [left, top, right, bottom]. */
  set obstacles(boxes) {
    this.#obstacles = boxes;
    this.requestFrame();
  }

  get hovered() {
    return this.#hovered;
  }

  set hovered(area) {
    if (area === this.#hovered) return;
    this.#hovered = area;
    this.requestFrame();
  }

  // ---- Unlocking ----

  /** Daylight spreads out from where you tapped, or from the middle of the area. */
  unlock(area, from = [area.x, area.y]) {
    if (this.#calm || !this.#painted.view) {
      this.visited.add(area.index);
      this.invalidate();
      return;
    }
    // The animation needs a sharp picture from just before and one from just after.
    if (this.#reveal || this.#stale || !sameView(this.#painted.view, this.view)) {
      this.#reveal = null;
      this.#paint();
    }
    [this.#painted, this.#previous] = [this.#previous, this.#painted];
    this.visited.add(area.index);
    this.#paint();

    const [left, top, right, bottom] = area.box;
    const corners = [
      [left, top],
      [right, top],
      [left, bottom],
      [right, bottom],
    ];
    const farthest = Math.max(...corners.map(([x, y]) => Math.hypot(x - from[0], y - from[1])));
    const glow = 30 / scaleAt(this.view.zoom);
    this.#reveal = { area, from, radius: farthest + glow, startedAt: performance.now() };
    this.requestFrame();
  }

  lock(area) {
    this.visited.delete(area.index);
    this.#reveal = null;
    this.invalidate();
  }

  // ---- Moving around ----

  /** The view that fits a box between the parts of the interface that cover the map. */
  fitting(box) {
    return viewFitting(box, this.width, this.height, this.#paddingNow(this) || NO_PADDING);
  }

  toMap(screenX, screenY) {
    return toMap(this.view, this.width, this.height, screenX, screenY);
  }

  /** Glide to another view. Anything left out of `target` stays as it is. */
  flyTo(target, milliseconds = 700, then = () => {}) {
    const to = { ...this.view, ...target };
    if (this.#calm) {
      this.view = to;
      this.#flight = null;
      this.invalidate();
      then();
      return;
    }
    this.#flight = { from: this.view, to, startedAt: performance.now(), milliseconds, then };
    this.requestFrame();
  }

  stopFlying() {
    this.#flight = null;
    clearTimeout(this.#settling);
  }

  /** Zoom while the spot under a finger or the mouse stays put. */
  zoomAt(screenX, screenY, zoom) {
    const [x, y] = this.toMap(screenX, screenY);
    const wanted = this.limitZoom(zoom);
    const scale = scaleAt(wanted);
    this.view = {
      x: x - (screenX - this.width / 2) / scale,
      y: y - (screenY - this.height / 2) / scale,
      zoom: wanted,
    };
    this.#keepInside();
    this.requestFrame();
  }

  /** Drag the map along by this many pixels. */
  panBy(pixelsX, pixelsY) {
    const scale = scaleAt(this.view.zoom);
    this.view = {
      ...this.view,
      x: this.view.x - pixelsX / scale,
      y: this.view.y - pixelsY / scale,
    };
    this.#keepInside();
    this.requestFrame();
  }

  limitZoom(zoom) {
    const wholeCity = Math.min(this.fitting(this.city.bounds).zoom, 11) - 0.7;
    return clamp(zoom, wholeCity, CLOSEST_ZOOM);
  }

  /** The closest position to this one from which the city is still in sight. */
  limitPosition(x, y) {
    const [left, top, right, bottom] = this.city.bounds;
    const margin = 60;
    return {
      x: clamp(x, left - margin, right + margin),
      y: clamp(y, top - margin, bottom + margin),
    };
  }

  fitCity(milliseconds) {
    this.flyTo(this.fitting(this.city.bounds), milliseconds);
  }

  #keepInside() {
    this.view = { ...this.view, ...this.limitPosition(this.view.x, this.view.y) };
  }

  /** The area at a spot on screen, or the one whose name is closest within `slack` pixels. */
  areaAt(screenX, screenY, slack = 0) {
    const [x, y] = this.toMap(screenX, screenY);
    const exact = this.city.areas.find((area) => contains(area, x, y));
    if (exact || !slack) return exact || null;
    let nearest = null;
    let best = slack / scaleAt(this.view.zoom);
    for (const area of this.city.areas) {
      const distance = Math.hypot(area.x - x, area.y - y);
      if (distance < best) {
        best = distance;
        nearest = area;
      }
    }
    return nearest;
  }

  // ---- Drawing ----

  #paint(quick = false) {
    if (!this.city || !this.width) return;
    const width = Math.round(this.width * (1 + 2 * OVERSCAN));
    const height = Math.round(this.height * (1 + 2 * OVERSCAN));
    const tiles = this.interactive
      ? this.tiles.covering(this.city, this.view, width, height, { fetchMissing: !quick })
      : [];
    this.#painted.hasStreets = paintMap(this.#painted.canvas, {
      city: this.city,
      visited: this.visited,
      view: this.view,
      width,
      height,
      density: quick ? Math.max(1, this.#density * 0.6) : this.#density,
      tiles,
      quick,
    });
    Object.assign(this.#painted, { view: this.view, width, height, at: performance.now() });
    this.#stale = quick; // a quick one still needs its detail
  }

  #draw(now) {
    this.#frame = 0;
    if (!this.city || !this.width) return;
    if (this.#flight) this.#advanceFlight(now);
    this.#repaintIfNeeded(now);

    const context = this.#canvas.getContext('2d');
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = this.#painted.hasStreets ? COLOURS.land : COLOURS.water;
    context.fillRect(0, 0, this.#canvas.width, this.#canvas.height);
    if (this.#reveal) this.#drawReveal(context, now);
    else this.#place(context, this.#painted);
    this.#drawOverlay(now);
  }

  #advanceFlight(now) {
    const { from, to, startedAt, milliseconds, then } = this.#flight;
    const progress = clamp((now - startedAt) / milliseconds, 0, 1);
    const eased = 1 - (1 - progress) ** 3;
    this.view = {
      x: from.x + (to.x - from.x) * eased,
      y: from.y + (to.y - from.y) * eased,
      zoom: from.zoom + (to.zoom - from.zoom) * eased,
    };
    if (progress === 1) {
      this.#flight = null;
      then();
    } else this.requestFrame();
  }

  #repaintIfNeeded(now) {
    const { view, at } = this.#painted;
    if (!view || (this.#stale && !this.held && !this.#flight && !this.#reveal)) {
      this.#paint();
      return;
    }
    if (this.#reveal || (!this.#stale && sameView(view, this.view))) return;

    // Moving. Slide the picture until its edge comes into sight or it gets too blurry.
    const scale = scaleAt(this.view.zoom);
    const stretch = 2 ** (this.view.zoom - view.zoom);
    const outOfPicture =
      Math.abs(view.x - this.view.x) * scale > this.width * OVERSCAN * 0.95 ||
      Math.abs(view.y - this.view.y) * scale > this.height * OVERSCAN * 0.95 ||
      stretch < 0.74 ||
      stretch > 1.9;
    if (outOfPicture && now - at > 140) this.#paint(this.held || this.#flight !== null);
    clearTimeout(this.#settling);
    this.#settling = setTimeout(() => {
      if (!this.held && !this.#flight) this.invalidate();
    }, 110);
  }

  /** Put a painted picture on screen, wherever the view has moved to since. */
  #place(context, picture) {
    const scale = scaleAt(this.view.zoom);
    const stretch = 2 ** (this.view.zoom - picture.view.zoom);
    const width = picture.width * stretch;
    const height = picture.height * stretch;
    const left = (this.width - width) / 2 + (picture.view.x - this.view.x) * scale;
    const top = (this.height - height) / 2 + (picture.view.y - this.view.y) * scale;
    const density = this.#density;
    context.drawImage(
      picture.canvas,
      left * density,
      top * density,
      width * density,
      height * density,
    );
  }

  #drawReveal(context, now) {
    const { from, radius, startedAt } = this.#reveal;
    const progress = clamp((now - startedAt) / REVEAL_TIME, 0, 1);
    const eased = progress < 0.5 ? 2 * progress ** 2 : 1 - (2 - 2 * progress) ** 2 / 2;

    this.#place(context, this.#previous);
    context.save();
    this.#useMapUnits(context);
    context.beginPath();
    context.arc(from[0], from[1], Math.max(0.01, radius * eased), 0, 7);
    context.clip();
    context.setTransform(1, 0, 0, 1, 0, 0);
    this.#place(context, this.#painted);
    context.restore();

    this.#reveal.progress = progress;
    this.requestFrame();
  }

  #drawOverlay(now) {
    const context = this.#overlay.getContext('2d');
    const density = this.#density;
    const usePixels = () => context.setTransform(density, 0, 0, density, 0, 0);
    usePixels();
    context.clearRect(0, 0, this.width, this.height);
    const pixel = 1 / scaleAt(this.view.zoom);
    const shapes = shapesOf(this.city);
    context.lineJoin = 'round';

    if (this.#hovered && this.interactive) {
      this.#useMapUnits(context);
      context.strokeStyle = COLOURS.text;
      context.lineWidth = 2.4 * pixel;
      context.stroke(shapes.areas[this.#hovered.index]);
    }
    if (this.#reveal) {
      const { area, progress } = this.#reveal;
      this.#useMapUnits(context);
      context.strokeStyle = '#fff';
      context.globalAlpha = 1 - progress;
      context.lineWidth = (3 + progress * 16) * pixel;
      context.stroke(shapes.areas[area.index]);
      context.globalAlpha = 1;
      if (progress === 1) this.#reveal = null;
    }

    usePixels();
    if (!this.interactive) return;
    const { x, y } = this.here || {};
    const dot = this.here && toScreen(this.view, this.width, this.height, x, y);
    drawNames(context, {
      city: this.city,
      visited: this.visited,
      view: this.view,
      width: this.width,
      height: this.height,
      hovered: this.#hovered,
      occupied: dot
        ? [...this.#obstacles, [dot[0] - 11, dot[1] - 11, dot[0] + 11, dot[1] + 11]]
        : this.#obstacles,
    });
    if (dot) this.#drawPosition(context, dot, now);
  }

  /** You are here: a dot that pulses for a while after the city opens. */
  #drawPosition(context, [x, y], now) {
    const isPulsing = !this.#calm && now - this.here.since < PULSE_FOR;
    const beat = isPulsing ? (now % 2200) / 2200 : 0.45;
    const circle = (radius, colour, strength = 1) => {
      context.globalAlpha = strength;
      context.fillStyle = colour;
      context.beginPath();
      context.arc(x, y, radius, 0, 7);
      context.fill();
    };
    circle(8 + beat * 20, '#fff', (1 - beat) * 0.5);
    circle(8, '#fff');
    circle(4.5, COLOURS.water);
    const isOnScreen = x > -30 && x < this.width + 30 && y > -30 && y < this.height + 30;
    if (isPulsing && isOnScreen) this.requestFrame();
  }

  #useMapUnits(context) {
    const scale = scaleAt(this.view.zoom) * this.#density;
    context.setTransform(
      scale,
      0,
      0,
      scale,
      (this.width / 2) * this.#density - this.view.x * scale,
      (this.height / 2) * this.#density - this.view.y * scale,
    );
  }
}

const blankPicture = () => ({
  canvas: document.createElement('canvas'),
  view: null,
  width: 0,
  height: 0,
  at: 0,
  hasStreets: false,
});
