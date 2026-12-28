/**
 * Numbers as text. Each number becomes one or more characters of five bits each, so small numbers
 * take a single character. This is what keeps nine cities of borders inside one small page.
 */

const FIRST_CHARACTER = 63; // "?", so every character that can come out is safe inside JSON
const CONTINUES = 32;

/** @param {number[]} numbers  whole numbers; pass `signed` if any can be below zero */
export function encode(numbers, { signed = false } = {}) {
  let text = '';
  for (const number of numbers) {
    let rest = signed ? (number << 1) ^ (number >> 31) : number;
    if (!Number.isInteger(number) || rest < 0) throw new RangeError(`Cannot encode ${number}`);
    while (rest >= CONTINUES) {
      text += String.fromCharCode((rest & 31) + CONTINUES + FIRST_CHARACTER);
      rest >>= 5;
    }
    text += String.fromCharCode(rest + FIRST_CHARACTER);
  }
  return text;
}

/** @returns {number[]} */
export function decode(text, { signed = false } = {}) {
  const numbers = [];
  let value = 0;
  let shift = 0;
  for (let i = 0; i < text.length; i++) {
    const bits = text.charCodeAt(i) - FIRST_CHARACTER;
    value |= (bits & 31) << shift;
    if (bits & CONTINUES) {
      shift += 5;
      continue;
    }
    if (signed) value = value & 1 ? ~(value >> 1) : value >> 1;
    numbers.push(value);
    value = 0;
    shift = 0;
  }
  return numbers;
}
