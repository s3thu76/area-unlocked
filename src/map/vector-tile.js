/**
 * A small reader for Mapbox vector tiles that only looks at what this map draws: water, parks and
 * streets. Everything else in a tile (labels, buildings, shops) is skipped without being read,
 * which is why this is faster than a general-purpose library as well as smaller.
 *
 * The format: https://github.com/mapbox/vector-tile-spec
 */

const LAYERS = ['water', 'park', 'landcover', 'transportation'];

// How a value is stored, from the Protocol Buffers format that tiles are written in.
const VARINT = 0;
const FIXED_64 = 1;
const LENGTH_DELIMITED = 2;
const FIXED_32 = 5;

// Kinds of shape, and the pen movements that draw them.
const LINE = 2;
const POLYGON = 3;
const MOVE_TO = 1;
const CLOSE_PATH = 7;

const STOP = Symbol('stop');

/**
 * @param {ArrayBuffer} buffer
 * @param {() => Path2D} newPath  replaced in tests, where there is no canvas
 * @returns one path for each thing to draw, in tile coordinates (0 to 4096)
 */
export function readTile(buffer, newPath = () => new Path2D()) {
  const paths = {
    water: newPath(),
    park: newPath(),
    highways: newPath(),
    roads: newPath(),
    streets: newPath(),
  };
  const reader = new Reader(buffer);
  reader.eachField(reader.length, (field, end) => {
    if (field === 3 && end) readLayer(reader, end, paths);
  });
  return paths;
}

function readLayer(reader, end, paths) {
  let name = '';
  const features = [];
  const keys = [];
  const values = [];
  reader.eachField(end, (field, fieldEnd) => {
    if (!fieldEnd) return undefined;
    if (field === 1) {
      name = reader.text(fieldEnd);
      if (!LAYERS.includes(name)) return STOP;
    } else if (field === 2) features.push([reader.position, fieldEnd]);
    else if (field === 3) keys.push(reader.text(fieldEnd));
    else if (field === 4) values.push(readTextValue(reader, fieldEnd));
    return undefined;
  });
  if (!LAYERS.includes(name)) return;

  for (const [start, featureEnd] of features) {
    reader.position = start;
    const feature = readFeature(reader, featureEnd, keys, values);
    const path = pathFor(name, feature, paths);
    if (path && feature.geometry) drawGeometry(reader, feature.geometry, path);
  }
}

/** Only text values matter here. Numbers and flags come back as null. */
function readTextValue(reader, end) {
  let text = null;
  reader.eachField(end, (field, fieldEnd) => {
    if (field === 1 && fieldEnd) text = reader.text(fieldEnd);
  });
  return text;
}

function readFeature(reader, end, keys, values) {
  const feature = { tags: {}, shape: 0, geometry: null };
  reader.eachField(end, (field, fieldEnd) => {
    if (field === 2 && fieldEnd) {
      while (reader.position < fieldEnd) {
        const key = keys[reader.varint()];
        feature.tags[key] = values[reader.varint()];
      }
    } else if (field === 3 && !fieldEnd) {
      feature.shape = reader.varint();
      return true;
    } else if (field === 4 && fieldEnd) {
      feature.geometry = [reader.position, fieldEnd];
    }
    return undefined;
  });
  return feature;
}

/** Which path a feature belongs to, if it's drawn at all. */
function pathFor(layer, { tags, shape }, paths) {
  const type = tags.class;
  if (shape === POLYGON) {
    if (layer === 'water') return type === 'swimming_pool' || type === 'pond' ? null : paths.water;
    if (layer === 'park') return paths.park;
    if (layer === 'landcover') return type === 'grass' || type === 'wood' ? paths.park : null;
  }
  if (shape === LINE && layer === 'transportation' && tags.brunnel !== 'tunnel') {
    if (type === 'motorway' || type === 'trunk') return paths.highways;
    if (type === 'primary' || type === 'secondary') return paths.roads;
    if (type === 'tertiary' || type === 'minor') return paths.streets;
  }
  return null;
}

/** Geometry is a list of pen movements, each step measured from the point before. */
function drawGeometry(reader, [start, end], path) {
  reader.position = start;
  let x = 0;
  let y = 0;
  while (reader.position < end) {
    const command = reader.varint();
    const action = command % 8;
    if (action === CLOSE_PATH) {
      path.closePath();
      continue;
    }
    for (let i = Math.floor(command / 8); i > 0; i--) {
      x += reader.signedVarint();
      y += reader.signedVarint();
      if (action === MOVE_TO) path.moveTo(x, y);
      else path.lineTo(x, y);
    }
  }
}

class Reader {
  #bytes;
  #decoder = new TextDecoder();
  position = 0;

  constructor(buffer) {
    this.#bytes = new Uint8Array(buffer);
  }

  get length() {
    return this.#bytes.length;
  }

  varint() {
    let value = 0;
    let weight = 1; // multiplied rather than shifted, because ids can be larger than 32 bits
    let byte;
    do {
      byte = this.#bytes[this.position++];
      value += (byte & 127) * weight;
      weight *= 128;
    } while (byte & 128);
    return value;
  }

  signedVarint() {
    const value = this.varint();
    return value % 2 ? -(value + 1) / 2 : value / 2;
  }

  text(end) {
    return this.#decoder.decode(this.#bytes.subarray(this.position, end));
  }

  /**
   * Walk through the fields of one message. `visit` gets the field number and, if the field holds
   * something nested, where that ends. For a plain number, it returns true if it has read it.
   * Returning STOP skips the rest of the message.
   */
  eachField(end, visit) {
    while (this.position < end) {
      const tag = this.varint();
      const field = Math.floor(tag / 8);
      const wireType = tag % 8;
      if (wireType === LENGTH_DELIMITED) {
        const size = this.varint();
        const fieldEnd = this.position + size;
        this.position = visit(field, fieldEnd) === STOP ? end : fieldEnd;
      } else if (!visit(field, 0)) {
        this.#skip(wireType);
      }
    }
  }

  #skip(wireType) {
    if (wireType === VARINT) this.varint();
    else if (wireType === FIXED_64) this.position += 8;
    else if (wireType === FIXED_32) this.position += 4;
    else throw new Error(`Unreadable tile: unknown wire type ${wireType}`);
  }
}
