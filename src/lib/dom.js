export const byId = (id) => document.getElementById(id);

/** People who ask their device for less motion get none: no flying, no spreading light. */
export const prefersCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Wide screens show the analysis beside the map. Narrow ones show it in a sheet from below. */
export const wideScreen = matchMedia('(min-width: 900px)');

/** Play the short "pop" animation on an element, from the beginning. */
export function pop(element) {
  element.classList.remove('pop');
  void element.offsetWidth; // makes the browser notice the class was gone
  element.classList.add('pop');
}
