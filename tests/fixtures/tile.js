/** Writes small vector tiles by hand, so no test needs real map data. */

const varint = (value) => {
  const bytes = [];
  let rest = value;
  while (rest > 127) {
    bytes.push((rest % 128) + 128);
    rest = Math.floor(rest / 128);
  }
  return [...bytes, rest];
};
const signed = (value) => varint(value < 0 ? -value * 2 - 1 : value * 2);
const nested = (field, bytes) => [...varint(field * 8 + 2), ...varint(bytes.length), ...bytes];
const number = (field, value) => [...varint(field * 8), ...varint(value)];
const text = (field, value) => nested(field, [...new TextEncoder().encode(value)]);
const command = (action, count) => varint(count * 8 + action);

export function layer(name, features) {
  const keys = [];
  const values = [];
  const indexIn = (list, item) => {
    if (!list.includes(item)) list.push(item);
    return list.indexOf(item);
  };
  const written = features.flatMap(({ shape, tags, geometry }) => {
    const pairs = Object.entries(tags).flatMap(([key, value]) => [
      ...varint(indexIn(keys, key)),
      ...varint(indexIn(values, value)),
    ]);
    const id = number(1, 5_000_000_000); // larger than 32 bits, as real ones can be
    return nested(2, [...id, ...nested(2, pairs), ...number(3, shape), ...nested(4, geometry)]);
  });
  return nested(3, [
    ...number(15, 2),
    ...text(1, name),
    ...written,
    ...keys.flatMap((key) => text(3, key)),
    ...values.flatMap((value) => nested(4, text(1, value))),
    ...number(5, 4096),
  ]);
}

/** A rectangle near the corner of the tile. */
export const square = [
  ...command(1, 1),
  ...signed(10),
  ...signed(20),
  ...command(2, 2),
  ...signed(100),
  ...signed(0),
  ...signed(0),
  ...signed(-5),
  ...command(7, 1),
];
export const line = [
  ...command(1, 1),
  ...signed(0),
  ...signed(0),
  ...command(2, 1),
  ...signed(7),
  ...signed(9),
];
/** @returns {ArrayBuffer} */
export const tile = (...layers) => new Uint8Array(layers.flat()).buffer;
