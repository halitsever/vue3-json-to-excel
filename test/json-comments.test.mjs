import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clean, stripComments } from '../site/json-comments.mjs';

test('removes every kind of comment and keeps strings', () => {
  const result = clean('// top\n{\n  "url": "https://halit.org/#a", // link\n  /* two\n     lines */\n  "text": "a /* b */ \\" // c", # note\n  "n": 1\n}');
  assert.equal(result.ok, true);
  assert.deepEqual(JSON.parse(result.text), { url: 'https://halit.org/#a', text: 'a /* b */ " // c', n: 1 });
  assert.deepEqual(result.comments.map((c) => c.line), [1, 3, 4, 6]);
  assert.equal(result.text.split('\n').length, 5);
});

test('takes out trailing commas, also when a comment follows', () => {
  const result = clean('{"a": [1, 2, /* x */ ], "b": {"c": "}", // y\n},\n}');
  assert.equal(result.ok, true);
  assert.deepEqual(JSON.parse(result.text), { a: [1, 2], b: { c: '}' } });
  assert.equal(result.removedCommas.length, 3);
  assert.equal(clean('{"a": 1,}', { commas: false }).ok, false);
});

test('leaves other mistakes to the parser', () => {
  for (const bad of ['[,]', '{,}', '{"a":1,,}', '{"a":,}', '{"a" 1}']) assert.equal(clean(bad).ok, false, bad);
  assert.equal(clean("{'a': 1}").json5, true);
  assert.equal(clean('{a: 1}').json5, true);
  assert.equal(clean('{"a: b": 1 2}').json5, false);
});

test('reports an open comment and can keep # lines', () => {
  assert.match(clean('{\n "a": 1 /* oops\n}').error, /line 2/);
  assert.equal(clean('{ "a": 1 # x\n}', { hash: false }).ok, false);
});

test('plain JSON passes through and errors keep their line', () => {
  const plain = '{\n\n  "a": 1\n}';
  assert.equal(clean(plain).text, plain);
  assert.equal(stripComments('/* a\nb */\r\n{ "x" }').text.split('\n').length, 3);
});
