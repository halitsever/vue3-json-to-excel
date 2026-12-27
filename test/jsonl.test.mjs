import assert from 'node:assert/strict';
import test from 'node:test';
import { asRecord, fitCells, readJsonl } from '../site/jsonl.mjs';

test('keeps line numbers across empty and broken lines', () => {
  const r = readJsonl('\uFEFF{"a":1}\r\n\r\n{"a":2},\n{"a":3}\n');
  assert.deepEqual(r.lines.map((l) => l.number), [1, 4]);
  assert.equal(r.blank, 1);
  assert.equal(r.errors[0].number, 3);
  assert.match(r.errors[0].hint, /comma/);
});

test('names the common mistakes', () => {
  const hint = (line) => readJsonl(`{"ok":1}\n${line}`).errors[0].hint;
  assert.match(hint('{"a":1}{"b":2}'), /Two records/);
  assert.match(hint("{'a': 1}"), /double quotes/);
  assert.match(hint('{"a": NaN}'), /null/);
  assert.match(hint('{"a": 1, "b": "cut of'), /too early/);
  assert.match(hint('"a": 1'), /several lines/);
});

test('takes a normal JSON array or object as well', () => {
  assert.equal(readJsonl('[\n {"a":1},\n {"a":2}\n]').lines.length, 2);
  assert.equal(readJsonl('{\n "a": 1\n}').wasJson, true);
  assert.equal(readJsonl('{"a":1}').wasJson, false);
  assert.equal(readJsonl('[1,2]\n[3,4]').lines.length, 2);
});

test('gives plain values a column and fits long cells', () => {
  assert.deepEqual(asRecord('[1,2]'), { value: '[1,2]' });
  assert.deepEqual(asRecord('5'), { value: 5 });
  const r = fitCells([{ a: 'x'.repeat(40000), b: 1 }]);
  assert.equal(r.cut, 1);
  assert.equal(r.rows[0].a.length, 32767);
});
