/** Fingers, mouse, wheel and arrow keys, turned into moves on the map. */

const TAP_SLACK = 8; // px a finger may wander and still count as a tap
const TAP_TIME = 700; // ms
const FINGER_SLACK = 20; // px around a name that also counts as touching it
const FLING_SPEED = 0.25; // px per ms
const PIXELS_PER_STEP = [1, 33, 400]; // mouse wheels report pixels, lines or whole pages

/**
 * @param {import('./map-view.js').MapView} map
 * @param {HTMLElement} surface
 * @param {object} on
 * @param {(area: object, spot: number[]) => void} on.tap
 * @param {(area: object | null, position?: number[]) => void} on.hover   mouse only
 */
export function listenForGestures(map, surface, on) {
  const pointers = new Map();
  let tap = null; // set while a touch could still turn out to be a tap
  let pinch = null;
  let last = null; // the latest position and time, to work out how fast the map is thrown
  let speed = [0, 0];

  const positionOf = (event) => {
    const box = surface.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  };
  const startTracking = (position) => {
    last = { position, time: performance.now() };
    speed = [0, 0];
  };

  surface.addEventListener('pointerdown', (event) => {
    if (!map.interactive) return;
    surface.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, positionOf(event));
    map.stopFlying();
    map.held = true;
    if (pointers.size === 1) {
      tap = { position: positionOf(event), time: performance.now() };
      startTracking(positionOf(event));
    } else {
      tap = null;
      const { middle, distance } = measurePinch(pointers);
      pinch = { middle, distance, zoom: map.view.zoom };
    }
  });

  surface.addEventListener('pointermove', (event) => {
    const position = positionOf(event);
    if (!pointers.has(event.pointerId)) {
      if (event.pointerType === 'mouse' && map.interactive) {
        const area = map.areaAt(...position);
        surface.classList.toggle('can-tap', area !== null);
        map.hovered = area;
        on.hover(area, position);
      }
      return;
    }

    const before = pointers.get(event.pointerId);
    pointers.set(event.pointerId, position);
    if (pointers.size === 1) drag(before, position);
    else if (pointers.size === 2 && pinch) {
      const { middle, distance } = measurePinch(pointers);
      map.panBy(middle[0] - pinch.middle[0], middle[1] - pinch.middle[1]);
      pinch.middle = middle;
      const zoomedBy = Math.log2(Math.max(distance, 10) / Math.max(pinch.distance, 10));
      map.zoomAt(...middle, pinch.zoom + zoomedBy);
    }
  });

  function drag(before, position) {
    if (tap && distanceBetween(position, tap.position) > TAP_SLACK) {
      tap = null;
      surface.classList.add('dragging');
      on.hover(null);
    }
    if (tap) return;
    map.panBy(position[0] - before[0], position[1] - before[1]);
    const time = performance.now();
    const elapsed = Math.max(1, time - last.time);
    speed = speed.map((v, i) => v * 0.6 + ((position[i] - last.position[i]) / elapsed) * 0.4);
    last = { position, time };
  }

  function lift(event) {
    if (!pointers.has(event.pointerId)) return;
    const position = pointers.get(event.pointerId);
    pointers.delete(event.pointerId);
    surface.classList.remove('dragging');
    if (pointers.size === 1) {
      // One finger left after a pinch: carry on dragging from there.
      pinch = null;
      tap = null;
      startTracking([...pointers.values()][0]);
      return;
    }
    if (pointers.size) return;

    map.held = false;
    pinch = null;
    const now = performance.now();
    if (tap && event.type === 'pointerup' && now - tap.time < TAP_TIME) {
      tap = null;
      const slack = event.pointerType === 'mouse' ? 0 : FINGER_SLACK;
      const area = map.areaAt(...position, slack);
      if (area) on.tap(area, map.toMap(...position));
    } else if (!map.isCalm && now - last.time < 60 && Math.hypot(...speed) > FLING_SPEED) {
      const [x, y] = map.toMap(map.width / 2 - speed[0] * 230, map.height / 2 - speed[1] * 230);
      map.flyTo(map.limitPosition(x, y), 520);
    } else {
      map.invalidate();
    }
  }
  surface.addEventListener('pointerup', lift);
  surface.addEventListener('pointercancel', lift);
  surface.addEventListener('pointerleave', () => {
    map.hovered = null;
    on.hover(null);
  });

  surface.addEventListener(
    'wheel',
    (event) => {
      if (!map.interactive) return;
      event.preventDefault();
      map.stopFlying();
      const pixels = event.deltaY * PIXELS_PER_STEP[event.deltaMode];
      const zoomPerPixel = event.ctrlKey ? 0.012 : 0.0028; // a trackpad pinch arrives as ctrl + wheel
      map.zoomAt(...positionOf(event), map.view.zoom - pixels * zoomPerPixel);
    },
    { passive: false },
  );

  window.addEventListener('keydown', (event) => {
    if (!map.interactive || isUsingAControl()) return;
    const steps = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const { width, height, view } = map;
    if (event.key in steps) {
      event.preventDefault();
      const [right, down] = steps[event.key];
      const [x, y] = map.toMap(width * (0.5 + right / 4), height * (0.5 + down / 4));
      map.flyTo({ x, y }, 220);
    } else if (event.key === '+' || event.key === '=') {
      map.zoomAt(width / 2, height / 2, view.zoom + 0.5);
    } else if (event.key === '-') {
      map.zoomAt(width / 2, height / 2, view.zoom - 0.5);
    }
  });
}

const distanceBetween = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function measurePinch(pointers) {
  const [a, b] = [...pointers.values()];
  return { middle: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], distance: distanceBetween(a, b) };
}

/** Arrow keys belong to a button, a text field or an open dialog first. */
const isUsingAControl = () =>
  document.querySelector('dialog[open]') !== null ||
  /^(INPUT|BUTTON|SUMMARY|A)$/.test(document.activeElement?.tagName);
