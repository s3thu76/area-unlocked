/** The first thing people see: use my location, pick a city, or type any other one. */
import { MADE_BY } from '../config.js';
import { byId } from '../lib/dom.js';
import { escapeHtml } from '../lib/text.js';

/**
 * @param {object} on
 * @param {() => void} on.locate
 * @param {() => void} on.resume                carry on with the last city
 * @param {(cityId: string) => void} on.pick
 * @param {(text: string) => void} on.search
 * @param {() => void} on.close
 */
export function initStartScreen(on) {
  byId('locate-button').addEventListener('click', on.locate);
  byId('resume-button').addEventListener('click', on.resume);
  byId('close-start').addEventListener('click', on.close);
  byId('city-list').addEventListener('click', (event) => {
    const button = event.target.closest('[data-city]');
    if (button) on.pick(button.dataset.city);
  });
  byId('search-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const input = byId('search-input');
    const text = input.value.trim();
    if (!text) return;
    input.blur(); // puts the phone keyboard away
    on.search(text);
  });

  const sayHi = MADE_BY.link ? ` <a href="${escapeHtml(MADE_BY.link)}">Say hi</a>.` : '';
  byId('credits').innerHTML =
    `${escapeHtml(MADE_BY.line)}${sayHi} Map © <a href="https://www.openmaptiles.org/">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>.`;
}

/**
 * @param {object} choices
 * @param {{id: string, name: string}[]} choices.cities
 * @param {string} [choices.currentId]
 * @param {{name: string} | null} choices.last   the city to offer to continue with
 */
export function renderChoices({ cities, currentId, last }) {
  const resume = byId('resume-button');
  resume.hidden = !last;
  if (last) resume.textContent = `Continue ${last.name}`;
  byId('city-list').innerHTML = cities
    .map(({ id, name }) => {
      const current = id === currentId ? ' aria-current="true"' : '';
      return `<button data-city="${id}"${current}>${escapeHtml(name)}</button>`;
    })
    .join('');
}

/** A line of news under the buttons. Pass nothing to clear it. */
export const say = (text = '') => {
  byId('start-message').textContent = text;
};

export const setBusy = (isBusy) => document.body.classList.toggle('busy', isBusy);

export function showStart({ canClose }) {
  byId('start').hidden = false;
  byId('close-start').hidden = !canClose;
  document.body.classList.add('choosing');
  say();
}

export function hideStart() {
  byId('start').hidden = true;
  document.body.classList.remove('choosing');
  setBusy(false);
  say();
}
