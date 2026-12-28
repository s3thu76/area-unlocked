/** The analysis beside the map, or in the sheet below it, and the title above it. */
import { FIRST_VERDICT } from '../analysis/explorer-type.js';
import { byId, pop } from '../lib/dom.js';
import { shortPercent } from '../lib/text.js';
import { analysisHtml } from './analysis-html.js';
import { isSheetOpen } from './sheet.js';

const SURE_FOR = 3500; // ms that "Tap again to clear" waits

/**
 * @param {object} on
 * @param {(action: string, button: HTMLElement) => void} on.action
 * @param {(index: number) => void} on.suggestion
 */
export function initPanel(on) {
  byId('panel-body').addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const { area, action } = button.dataset;
    if (area !== undefined) on.suggestion(Number(area));
    else if (action === 'clear' && !button.dataset.sure) askTwice(button);
    else if (action) on.action(action, button);
  });
}

/** Clearing a map can't be undone, so the first tap only asks. */
function askTwice(button) {
  const label = button.textContent;
  button.dataset.sure = 'yes';
  button.textContent = 'Tap again to clear';
  setTimeout(() => {
    delete button.dataset.sure;
    button.textContent = label;
  }, SURE_FOR);
}

export function renderPanel({ city, analysis, isGuest, labelsSetByHand }) {
  const { visited, total, coverage, explorer } = analysis;
  byId('city-name').textContent = city.name;
  byId('score').textContent = `${visited} of ${total} unlocked`;

  const handleType = byId('handle-type');
  const isNewType = handleType.textContent !== explorer.title;
  handleType.textContent = explorer.title;
  byId('handle-percent').textContent = shortPercent(coverage);
  renderHandleLine(analysis);

  const body = byId('panel-body');
  const scrolledTo = body.scrollTop;
  body.innerHTML = analysisHtml({ city, analysis, isGuest, labelsSetByHand });
  body.scrollTop = scrolledTo;

  if (isNewType && visited >= FIRST_VERDICT) {
    pop(handleType);
    pop(body.querySelector('h2'));
  }
}

/** The line on the closed sheet says what a tap will do. */
export function renderHandleLine({ visited, total }) {
  const score = `${visited} of ${total} neighbourhoods.`;
  let line = "Tap the places you've been to on the map.";
  if (visited) {
    line = isSheetOpen()
      ? `${score} Tap here to go back to the map.`
      : `${score} Tap here for the full story.`;
  }
  byId('handle-line').textContent = line;
}
