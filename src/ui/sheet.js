/**
 * On a phone the analysis is a sheet that peeks out from the bottom of the screen. It opens with a
 * tap or a swipe. On a wide screen it's simply always there, and none of this shows.
 */
import { byId, wideScreen } from '../lib/dom.js';
import { clamp } from '../lib/maths.js';

const SWIPE = 6; // px of movement that make it a swipe instead of a tap

let onToggle = () => {};

export const isSheetOpen = () => byId('panel').classList.contains('open');

export function setSheetOpen(isOpen) {
  byId('panel').classList.toggle('open', isOpen);
  byId('sheet-handle').setAttribute('aria-expanded', isOpen);
  const body = byId('panel-body');
  body.inert = !isOpen && !wideScreen.matches; // out of sight, so out of reach for the keyboard
  if (!isOpen) body.scrollTop = 0;
  onToggle();
}

/** How much of the closed sheet is in view, in pixels. */
export const peekHeight = () =>
  parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--peek')) || 0;

/** @param {() => void} whenToggled */
export function initSheet(whenToggled) {
  onToggle = whenToggled;
  wideScreen.addEventListener?.('change', () => setSheetOpen(false));

  const handle = byId('sheet-handle');
  const panel = byId('panel');
  const lowest = () => panel.offsetHeight - peekHeight();
  let startY = null;
  let restingAt = 0;
  let moved = 0;

  handle.addEventListener('pointerdown', (event) => {
    startY = event.clientY;
    moved = 0;
    restingAt = isSheetOpen() ? 0 : lowest();
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointermove', (event) => {
    if (startY === null) return;
    moved = event.clientY - startY;
    if (Math.abs(moved) <= SWIPE) return;
    panel.classList.add('held');
    panel.style.transform = `translateY(${clamp(restingAt + moved, 0, lowest())}px)`;
  });

  const letGo = () => {
    if (startY === null) return;
    startY = null;
    panel.classList.remove('held');
    panel.style.transform = '';
    if (Math.abs(moved) <= SWIPE) return;
    const wasClosed = restingAt > 0;
    setSheetOpen(wasClosed ? moved < -50 : moved < 70);
  };
  handle.addEventListener('pointerup', letGo);
  handle.addEventListener('pointercancel', letGo);
  handle.addEventListener('click', () => {
    if (Math.abs(moved) <= SWIPE) setSheetOpen(!isSheetOpen());
    moved = 0;
  });
}
