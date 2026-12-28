/** The picture people post: 1080 by 1350, the tallest shape a LinkedIn feed shows in full. */
import { FIRST_VERDICT } from '../analysis/explorer-type.js';
import { KINDS } from '../kinds.js';
import { byId } from '../lib/dom.js';
import { boxAround } from '../lib/maths.js';
import { capitalise, shortPercent } from '../lib/text.js';
import { drawNames, font } from '../map/labels.js';
import { paintMap } from '../map/paint.js';
import { COLOURS } from '../map/palette.js';
import { viewFitting } from '../map/view.js';

const WIDTH = 1080;
const HEIGHT = 1350;
const MAP_HEIGHT = 850;
const DENSITY = 1.9; // draws the map as if on a sharp phone screen, so names come out large
const CLOSEST_ZOOM = 14.2;
const FADE = 190; // px at the bottom of the map that melt into the text below
const MARGIN = 62;

const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

let previousUrl = null;

/** Draw the picture, then show it with buttons to share or save. */
export async function showPicture({ city, visited, analysis, tiles }) {
  const canvas = await drawPicture({ city, visited, analysis, tiles });
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  const file = new File([blob], 'area-unlocked.png', { type: 'image/png' });
  if (previousUrl) URL.revokeObjectURL(previousUrl);
  previousUrl = URL.createObjectURL(blob);

  const image = byId('picture-image');
  image.src = previousUrl;
  image.alt = `${analysis.explorer.title}. ${unlockedLine(city, analysis)}.`;
  const save = byId('picture-save');
  save.href = previousUrl;

  // Phones can hand the picture straight to another app. Most laptops can only save it.
  const canShare = Boolean(navigator.canShare?.({ files: [file] }));
  const share = byId('picture-share');
  share.hidden = !canShare;
  share.onclick = () => navigator.share({ files: [file] }).catch(() => {}); // closing it is fine
  save.classList.toggle('primary', !canShare);
  const dialog = byId('picture-dialog');
  if (!dialog.open) dialog.showModal();
}

const unlockedLine = (city, { visited, total }) =>
  `${visited} of ${total} ${city.name} neighbourhoods unlocked`;

async function drawPicture({ city, visited, analysis, tiles }) {
  await lettering();
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  context.fillStyle = COLOURS.water;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  await drawMap(context, { city, visited, tiles });
  drawHeadline(context, { city, analysis });
  factsAbout(analysis).forEach(([colour, text], i) => drawFact(context, colour, text, i));
  drawFooter(context);
  return canvas;
}

/** Wait for the fonts, but not forever. */
async function lettering() {
  const fonts = [headlineFont(100), font(30), font(30, 400)];
  const loaded = Promise.all(fonts.map((name) => document.fonts.load(name)));
  await Promise.race([loaded, pause(2500)]).catch(() => {});
}

async function drawMap(context, { city, visited, tiles }) {
  const width = WIDTH / DENSITY;
  const height = MAP_HEIGHT / DENSITY;
  const padding = { left: 26, right: 26, top: 26, bottom: 46 };
  const view = viewFitting(closeUp(city, visited), width, height, padding);
  view.zoom = Math.min(view.zoom, CLOSEST_ZOOM);

  const findTiles = () => tiles.covering(city, view, width, height, { fetchMissing: true });
  findTiles();
  for (let i = 0; i < 22 && tiles.waiting; i++) await pause(130);

  const scene = { city, visited, view, width, height };
  const map = document.createElement('canvas');
  paintMap(map, { ...scene, density: DENSITY, tiles: findTiles() });
  context.drawImage(map, 0, 0);
  context.save();
  context.scale(DENSITY, DENSITY);
  const fading = [0, height - FADE / 3 / DENSITY, width, height]; // no half-faded names
  drawNames(context, { ...scene, onlyVisited: true, largest: 16, occupied: [fading] });
  context.restore();

  const fade = context.createLinearGradient(0, MAP_HEIGHT - FADE, 0, MAP_HEIGHT);
  fade.addColorStop(0, 'rgba(11,43,51,0)');
  fade.addColorStop(1, COLOURS.water);
  context.fillStyle = fade;
  context.fillRect(0, MAP_HEIGHT - FADE, WIDTH, FADE + 1);
}

/** Frame the unlocked areas, ignoring the odd one far away from all the others. */
function closeUp(city, visited) {
  const around = (areas) => boxAround(areas.map((area) => area.box));
  const size = ([left, top, right, bottom]) => (right - left) * (bottom - top);
  let areas = city.areas.filter((area) => visited.has(area.index));

  for (let i = 0; i < areas.length * 0.12 && areas.length > 4; i++) {
    const without = areas
      .map((area) => areas.filter((other) => other !== area))
      .sort((a, b) => size(around(a)) - size(around(b)))[0];
    if (size(around(without)) > size(around(areas)) * 0.6) break;
    areas = without;
  }

  // One small area shouldn't fill the whole picture.
  const [left, top, right, bottom] = around(areas);
  const [homeLeft, homeTop, homeRight, homeBottom] = city.home;
  const smallest = 0.42 * Math.min(homeRight - homeLeft, homeBottom - homeTop);
  const growX = Math.max(0, smallest - (right - left)) / 2;
  const growY = Math.max(0, smallest - (bottom - top)) / 2;
  return [left - growX, top - growY, right + growX, bottom + growY];
}

const headlineFont = (size) =>
  `800 ${size}px "Sofia Sans Extra Condensed","Arial Narrow",Impact,sans-serif`;

function drawHeadline(context, { city, analysis }) {
  const baseline = 958;
  context.textBaseline = 'alphabetic';
  context.fillStyle = COLOURS.text;

  const share = shortPercent(analysis.coverage);
  context.font = headlineFont(210);
  context.textAlign = 'right';
  context.fillText(share, WIDTH - 60, baseline);
  const roomForTitle = WIDTH - 150 - context.measureText(share).width;

  const { title } = analysis.explorer;
  let size = 150;
  context.font = headlineFont(size);
  while (context.measureText(title).width > roomForTitle && size > 44) {
    size -= 4;
    context.font = headlineFont(size);
  }
  context.textAlign = 'left';
  context.fillText(title, 60, baseline);

  context.font = font(37, 600);
  context.fillStyle = COLOURS.quietText;
  context.fillText(unlockedLine(city, analysis), MARGIN, 1018);
}

/** Up to three lines: your thing, how touristy you are, and what you keep missing. */
function factsAbout(analysis) {
  const { visited, strongest, lacking, touristAreas, mix, regions } = analysis;
  if (!mix.length || visited < FIRST_VERDICT) {
    return regions
      .filter((region) => region.visited)
      .sort((a, b) => b.visited - a.visited)
      .slice(0, 3)
      .map((region) => [COLOURS.text, `${region.name}: ${region.visited} of ${region.total}`]);
  }
  const facts = [];
  if (strongest) {
    const { colour, areas } = KINDS[strongest.kind];
    facts.push([colour, `${capitalise(areas)}: ${strongest.count} of ${visited}`]);
  }
  const tourism = touristAreas
    ? `${touristAreas} of ${visited} in serious tourist territory`
    : 'Nowhere near the tourists';
  facts.push([COLOURS.text, tourism]);
  if (lacking.length) {
    const { colour, areas } = KINDS[lacking[0].kind];
    facts.push([colour, `Keeps missing: ${areas}`]);
  }
  return facts;
}

function drawFact(context, colour, text, index) {
  const y = 1096 + index * 58;
  context.fillStyle = colour;
  context.beginPath();
  if (context.roundRect) context.roundRect(MARGIN, y - 27, 28, 28, 7);
  else context.rect(MARGIN, y - 27, 28, 28);
  context.fill();
  context.fillStyle = COLOURS.text;
  context.font = font(38, 600);
  context.fillText(text, 110, y);
}

function drawFooter(context) {
  context.fillStyle = COLOURS.quietText;
  context.font = font(30);
  context.fillText('Area Unlocked', MARGIN, 1282);
  context.font = font(21, 400);
  context.fillText('Map © OpenMapTiles © OpenStreetMap contributors', MARGIN, 1314);

  const address = pageAddress();
  if (!address) return;
  context.font = font(28, 600);
  context.textAlign = 'right';
  context.fillText(address, WIDTH - 60, 1282);
}

/** Where to find this page, if it's on the web and not on someone's own computer. */
function pageAddress() {
  const { protocol, hostname, host, pathname } = location;
  if (!/^https?:$/.test(protocol) || /^(localhost$|127\.)/.test(hostname)) return '';
  const path = pathname.replace(/(index\.html)?$/, '').replace(/\/$/, '');
  return (host + path).slice(0, 46);
}
