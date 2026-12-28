const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Make any text safe to put inside HTML. City and area names come from the outside. */
export const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (character) => ENTITIES[character]);

export const capitalise = (text) => text[0].toUpperCase() + text.slice(1);

/** Lower case without accents, so "Zürich" and "zurich" match. */
export const plain = (text) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export const percent = (share) =>
  share > 0 && share < 0.01 ? 'under 1%' : `${Math.round(share * 100)}%`;

/** The same, short enough for large type. */
export const shortPercent = (share) =>
  share > 0 && share < 0.01 ? '<1%' : `${Math.round(share * 100)}%`;

export const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
