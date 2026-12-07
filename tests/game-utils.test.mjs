import test from 'node:test';
import assert from 'node:assert/strict';
import { rand } from '../game-utils.mjs';

test('rand returns the lower bound for a zero sample', () => {
  assert.equal(rand(4, 9, () => 0), 4);
});

test('rand returns a value inside the requested interval', () => {
  assert.equal(rand(-3, 7, () => 0.5), 2);
  assert.ok(rand(10, 20, () => 0.999) < 20);
});

test('rand supports equal bounds', () => {
  assert.equal(rand(5, 5, () => 0.7), 5);
});

test('rand rejects reversed or non-finite bounds', () => {
  assert.throws(() => rand(5, 4), RangeError);
  assert.throws(() => rand(Number.NaN, 4), RangeError);
  assert.throws(() => rand(0, Infinity), RangeError);
});

test('rand rejects an invalid random source', () => {
  assert.throws(() => rand(0, 1, () => 1), RangeError);
  assert.throws(() => rand(0, 1, () => Number.NaN), RangeError);
});
