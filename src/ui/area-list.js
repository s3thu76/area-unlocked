/** Every neighbourhood as a searchable list of checkboxes: the map without the map. */
import { KINDS, UNKNOWN, kindOf } from '../kinds.js';
import { byId } from '../lib/dom.js';
import { escapeHtml, plain } from '../lib/text.js';

let scene = null; // the city, what's unlocked in it, and whether this is someone else's map

/** @param {(area: object, isVisited: boolean) => void} onChange */
export function initAreaList(onChange) {
  byId('list-search').addEventListener('input', (event) => renderRows(event.target.value));
  byId('list-rows').addEventListener('change', ({ target }) => {
    const area = scene.city.areas[Number(target.dataset.area)];
    if (scene.isGuest) target.checked = scene.visited.has(area.index);
    else onChange(area, target.checked);
  });
}

export function openAreaList(newScene) {
  scene = newScene;
  byId('list-search').value = '';
  byId('list-dialog').showModal(); // first, because a closed list can't be scrolled to its top
  renderRows('');
}

function renderRows(search) {
  const { city, visited } = scene;
  const wanted = plain(search.trim());
  const groups = city.regions.map((region) => {
    const rows = city.areas
      .filter((area) => area.region === region && plain(area.name).includes(wanted))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((area) => row(area, visited.has(area.index)));
    return rows.length ? `<h3>${escapeHtml(region)}</h3>${rows.join('')}` : '';
  });
  const list = byId('list-rows');
  list.innerHTML = groups.join('') || '<p class="empty">No neighbourhood here matches that.</p>';
  list.scrollTop = 0;
}

const row = (area, isVisited) => `
  <label>
    <input type="checkbox" data-area="${area.index}" ${isVisited ? 'checked' : ''}>
    <i style="background:${kindOf(area).colour}"></i>
    ${escapeHtml(area.name)}
    <span>${area.kind === UNKNOWN ? '' : KINDS[area.kind].name}</span>
  </label>`;
