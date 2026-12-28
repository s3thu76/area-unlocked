import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decode, encode } from '../../src/lib/varint.js';

test('whole numbers survive the round trip', () => {
  const numbers = [0, 1, 31, 32, 1023, 1024, 19_999, 1_000_000];
  assert.deepEqual(decode(encode(numbers)), numbers);
});

test('signed numbers survive the round trip', () => {
  const numbers = [0, -1, 1, -16, 16, -19_999, 19_999];
  assert.deepEqual(decode(encode(numbers, { signed: true }), { signed: true }), numbers);
});

test('small numbers take a single character', () => {
  assert.equal(encode([0, 5, 31]).length, 3);
});

test('the text needs no escaping inside JSON', () => {
  const text = encode(Array.from({ length: 5000 }, (_, i) => i));
  assert.equal(JSON.stringify(text).replaceAll('\\\\', '\\').length, text.length + 2);
});

test('anything that cannot be stored is refused', () => {
  assert.throws(() => encode([-1]), RangeError);
  assert.throws(() => encode([1.5]), RangeError);
  assert.throws(() => encode([NaN]), RangeError);
});
