/** The words and charts of the analysis, as HTML. No page needed, so tests can read them. */
import { FIRST_VERDICT } from '../analysis/explorer-type.js';
import { REPOSITORY } from '../config.js';
import { KINDS, kindOf } from '../kinds.js';
import { capitalise, escapeHtml, percent } from '../lib/text.js';

export function analysisHtml({ city, analysis, isGuest, labelsSetByHand }) {
  const hasVerdict = analysis.visited >= FIRST_VERDICT;
  return [
    explorer(analysis),
    hasVerdict && city.hasCounts && mix(city, analysis),
    hasVerdict && city.hasCounts && touristOrLocal(city, analysis),
    hasVerdict && analysis.suggestions.length > 0 && suggestions(city, analysis),
    analysis.visited > 0 && analysis.regions.length > 1 && regions(analysis),
    isGuest ? guestActions() : actions(city, analysis),
    city.hasCounts && legend(),
    about(city, labelsSetByHand),
  ]
    .filter(Boolean)
    .join('');
}

const explorer = ({ explorer: { title, line } }) => `
  <section id="explorer">
    <h2>${escapeHtml(title)}</h2>
    <p>${escapeHtml(line)}</p>
  </section>`;

function mix(city, { mix: shares, strongest, lacking, explorer: { kind: headline } }) {
  const cityName = escapeHtml(city.name);
  const longest = Math.max(...shares.map((share) => Math.max(share.yours, share.city)));
  const rows = shares.map(({ kind, yours, city: everyone, count }) => {
    const { name, colour } = KINDS[kind];
    return `
      <li>
        <span>${name}</span>
        <span class="track"><i style="width:${(yours / longest) * 100}%;background:${colour}"></i><b style="left:${(everyone / longest) * 100}%"></b></span>
        <span class="count">${count}</span>
      </li>`;
  });

  const remarks = [];
  // The headline already covers the strongest kind if it named the explorer type.
  if (strongest && headline === undefined) {
    remarks.push(
      `<strong>${capitalise(KINDS[strongest.kind].areas)}</strong> are ${percent(strongest.yours)} of your map, against ${percent(strongest.city)} of ${cityName}.`,
    );
  }
  if (lacking.length) {
    const [least] = lacking;
    const share = least.count ? `but only ${percent(least.yours)}` : 'and none';
    remarks.push(
      `<strong>${capitalise(KINDS[least.kind].areas)}</strong> are ${percent(least.city)} of ${cityName} ${share} of your map.`,
    );
  }
  return `
  <section>
    <h3>What kind of areas you go to</h3>
    <p>${remarks.join(' ') || `Your mix is close to ${cityName} as a whole.`}</p>
    <ul class="mix">${rows.join('')}</ul>
    <p class="mix-legend"><b></b>The line marks ${cityName} as a whole. The numbers count your areas.</p>
  </section>`;
}

function touristOrLocal(city, { touristScore, touristAreas, visited }) {
  const cityName = escapeHtml(city.name);
  const position = touristScore * 100;
  let verdict = 'You mix the famous parts with the ordinary ones.';
  if (touristScore > 0.66) verdict = 'You mostly go where visitors go.';
  else if (touristScore < 0.4) verdict = "You mostly go where visitors don't.";

  const fifth = `the fifth of ${cityName} with the most hotels and sights compared with ordinary shops and services`;
  const count = touristAreas
    ? `<strong>${touristAreas} of your ${visited}</strong> areas ${touristAreas === 1 ? 'is' : 'are'} in ${fifth}.`
    : `None of your ${visited} areas is in ${fifth}.`;
  return `
  <section>
    <h3>Tourist or local</h3>
    <p>${verdict} ${count}</p>
    <div class="slider" role="img" aria-label="${Math.round(position)} out of 100 towards tourist"><i style="left:${position}%"></i></div>
    <div class="slider-ends"><span>Local</span><span>Tourist</span></div>
  </section>`;
}

function suggestions(city, { suggestions: list, lacking }) {
  const missing = lacking.slice(0, 2).map(({ kind }) => `<strong>${KINDS[kind].areas}</strong>`);
  const intro = missing.length
    ? `You're light on ${missing.join(' and ')}. Try these next.`
    : 'Nothing obvious. These are close by, though.';
  const buttons = list.map(({ area, reason }) => {
    const region = city.live ? '' : `${escapeHtml(area.region)}. `;
    return `
      <button data-area="${area.index}">
        <i style="background:${kindOf(area).colour}"></i>
        <b>${escapeHtml(area.name)}</b>
        <span>${region}${escapeHtml(reason)}</span>
      </button>`;
  });
  return `
  <section>
    <h3>What you keep missing</h3>
    <p>${intro}</p>
    <div class="suggestions">${buttons.join('')}</div>
  </section>`;
}

function regions({ regions: list }) {
  const rows = list.map(
    ({ name, visited, total }) => `
      <li>${escapeHtml(name)}<span>${visited} of ${total}</span><div class="meter"><i style="width:${(visited / total) * 100}%"></i></div></li>`,
  );
  return `
  <section>
    <h3>Ground covered</h3>
    <ul class="regions">${rows.join('')}</ul>
  </section>`;
}

const guestActions = () => `
  <section class="actions">
    <button class="button primary" data-action="start-own">Start my own map</button>
  </section>`;

function actions(city, { visited }) {
  const disabled = visited ? '' : 'disabled';
  const copyLink = `<button class="button" data-action="copy-link" ${disabled}>Copy my map link</button>`;
  const clear = '<button class="text-button" data-action="clear">Clear this map</button>';
  return `
  <section class="actions">
    <button class="button primary" data-action="picture" ${disabled}>Make my picture</button>
    ${city.live ? '' : copyLink}
    <button class="button ${city.live ? 'full' : ''}" data-action="list">Pick from a list</button>
    ${visited ? clear : ''}
  </section>`;
}

function legend() {
  const items = KINDS.map(
    ({ name, colour }) => `<li><i style="background:${colour}"></i>${name}</li>`,
  );
  return `
  <section>
    <h3>What the colours mean</h3>
    <ul class="legend">${items.join('')}</ul>
  </section>`;
}

function about(city, labelsSetByHand) {
  const cityName = escapeHtml(city.name);
  const when = city.live ? 'looked up when you opened this city' : 'December 2026';
  const counts = city.hasCounts
    ? `Each neighbourhood is labelled by what it has unusually much of for ${cityName}: shops, places to eat, bars, culture, offices, everyday services or parkland. The counts come from OpenStreetMap, ${when}, and are close estimates. Some cities are mapped more fully than others, so everything is compared within one city, never between two.`
    : "The place counts for this city couldn't be loaded, so this map only tracks where you've been.";
  const byHand = city.live
    ? ''
    : ` ${labelsSetByHand} labels across the nine built-in cities are set by hand where the counts missed the obvious, such as Canary Wharf as an office area.`;
  const lookup = city.live
    ? ' To build this city, its rough position, to about a kilometre, was sent to a public OpenStreetMap search service.'
    : '';
  return `
  <section>
    <details>
      <summary>About the data</summary>
      <p>${counts}</p>
      <p>${escapeHtml(city.credit)}${byHand}</p>
      <p>Your map and your exact location stay in this browser. To draw the streets, the page asks OpenFreeMap for the part of the city you're looking at.${lookup}</p>
      <p>Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>. Streets by <a href="https://openfreemap.org">OpenFreeMap</a>, © <a href="https://www.openmaptiles.org/">OpenMapTiles</a>. Place search by <a href="https://qlever.dev">QLever</a>. Every source and the code are <a href="${REPOSITORY}">on GitHub</a>.</p>
    </details>
  </section>`;
}
