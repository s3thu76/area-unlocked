/**
 * Links that carry a whole map, such as #nyc.AAEgQA. There is no server to look anything up on, so
 * the link itself holds one bit per area: 1 if you've been there. That's why areas in a built-in
 * city must never change position.
 */

/** @returns {string} the part of the address after "#" */
export function encodeMap(city, visited) {
  const bytes = new Uint8Array(Math.ceil(city.areas.length / 8));
  for (const index of visited) bytes[index >> 3] |= 1 << (index & 7);
  const base64 = btoa(String.fromCharCode(...bytes));
  return `${city.id}.${base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

/** @returns {{cityId: string, bits: string} | null} */
export function readHash(hash) {
  const match = /^#([a-z]+)\.([\w-]+)$/.exec(hash);
  return match && { cityId: match[1], bits: match[2] };
}

/** @returns {Set<number> | null} null if the link is damaged or empty */
export function decodeMap(city, bits) {
  let bytes;
  try {
    bytes = atob(bits.replace(/-/g, '+').replace(/_/g, '/'));
  } catch {
    return null;
  }
  const isSet = (index) => ((bytes.charCodeAt(index >> 3) || 0) >> (index & 7)) & 1;
  const visited = new Set(city.areas.map((area) => area.index).filter(isSet));
  return visited.size ? visited : null;
}
