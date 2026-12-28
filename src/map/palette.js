/**
 * Colours of the map itself. Bright colour is reserved for places you've been, and comes from
 * kinds.js. Everything here stays dark or pale so those stand out. The same values are in
 * styles/base.css for the rest of the page.
 */
export const COLOURS = {
  water: '#0b2b33',
  land: '#113a43',
  fog: '#1b4c55',
  border: '#34707b',
  text: '#eaf5f0',
  quietText: '#a9c8c5',
  park: '#17473f',
  street: '#2c636e',
  highway: '#3d7c88',

  // On top of a bright colour, the same things need to be darker or lighter.
  litWater: '#bfe6ec',
  litPark: '#0b5a3c',
  litStreet: 'rgba(11,43,51,.30)',
  litHighway: 'rgba(11,43,51,.46)',
};
