/** Short messages on top of the map: a cheer, a note with a button, and a tooltip for the mouse. */
import { UNKNOWN, kindOf } from '../kinds.js';
import { byId, wideScreen } from '../lib/dom.js';

let toastTimer = 0;

/** The area's name in large letters for a moment, with its kind or another line underneath. */
export function showToast(area, line) {
  const kind = kindOf(area);
  byId('toast-name').textContent = area.name;
  const tag = byId('toast-tag');
  tag.textContent = line || kind.area;
  tag.style.background = kind.colour;
  tag.style.color = kind.ink;

  const toast = byId('toast');
  toast.classList.remove('visible');
  void toast.offsetWidth; // start the animation again if one is already showing
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, line ? 3200 : 1500);
}

export const hideToast = () => byId('toast').classList.remove('visible');

/** A message that stays until it's answered. */
export function showNote(text, buttonLabel, onClick) {
  byId('note-text').textContent = text;
  const button = byId('note-button');
  button.textContent = buttonLabel;
  button.onclick = onClick;
  byId('note').hidden = false;
}

export function hideNote() {
  byId('note').hidden = true;
}

/** Follows the mouse and names what's under it. Phones have no use for it. */
export function showTooltip(area, isVisited, [x, y], map) {
  if (!wideScreen.matches) return;
  const invitation = isVisited ? 'Click to lock it again' : "Click if you've been";
  byId('tooltip-name').textContent = area.name;
  byId('tooltip-line').textContent =
    area.kind === UNKNOWN ? invitation : `${kindOf(area).area}. ${invitation}`;

  const tooltip = byId('tooltip');
  tooltip.classList.add('visible');
  const { width, height } = tooltip.getBoundingClientRect();
  const left = Math.min(x + 16, map.width - width - 10);
  const top = y + 18 + height > map.height ? y - height - 14 : y + 18;
  tooltip.style.transform = `translate(${left}px, ${top}px)`;
}

export const hideTooltip = () => byId('tooltip').classList.remove('visible');
