/** What people type when they mean one of the built-in cities. */
import { plain } from '../lib/text.js';

const ALIASES = {
  nyc: [
    'nyc',
    'ny',
    'new york',
    'new york city',
    'manhattan',
    'brooklyn',
    'queens',
    'bronx',
    'the bronx',
  ],
  lon: ['london'],
  sin: ['singapore'],
  bom: ['mumbai', 'bombay'],
  maa: ['chennai', 'madras'],
  sf: ['san francisco', 'sf'],
  la: ['los angeles', 'la'],
  chi: ['chicago'],
  rdu: ['durham', 'durham nc'],
};

/** @returns {string | undefined} the id of a built-in city */
export function builtInIdFor(text) {
  const typed = plain(text).replace(/[.,]/g, '');
  return Object.keys(ALIASES).find((id) => ALIASES[id].includes(typed));
}
