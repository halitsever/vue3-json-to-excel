import assert from 'node:assert/strict';
import test from 'node:test';
import { gridOf, toHtml, toJson } from '../site/html-table.mjs';

const cell = (text, colspan = 1, rowspan = 1) => ({ text, colspan, rowspan });

test('merged cells keep the later cells in their own column', () => {
  const rows = [[cell('City'), cell('2025', 2)], [cell('Oslo', 1, 2), cell('a'), cell('b')], [cell('c'), cell('d')]];
  assert.deepEqual(gridOf(rows), [['City', '2025', '2025'], ['Oslo', 'a', 'b'], ['Oslo', 'c', 'd']]);
  assert.deepEqual(gridOf(rows, false), [['City', '2025', ''], ['Oslo', 'a', 'b'], ['', 'c', 'd']]);
});

test('rowspan 0 and spans past the end stay inside the table', () => {
  assert.deepEqual(gridOf([[cell('x', 1, 0), cell('1')], [cell('2')]]), [['x', '1'], ['x', '2']]);
  assert.deepEqual(gridOf([[cell('x', 1, 9), cell('1')], [cell('2')]]), [['x', '1'], ['x', '2']]);
});

test('short rows are filled and empty rows are dropped', () => {
  assert.deepEqual(gridOf([[cell('a'), cell('b')], [cell('')], [cell('c')]]), [['a', 'b'], ['c', '']]);
});

test('html output escapes text and marks the header', () => {
  const html = toHtml([['a < b', 'c'], ['1 & 2', 'x\ny']]);
  assert.match(html, /<th scope="col">a &lt; b<\/th>/);
  assert.match(html, /<td>1 &amp; 2<\/td><td>x<br>y<\/td>/);
  assert.doesNotMatch(toHtml([['a']], false), /thead/);
});

test('json keeps values as text and makes repeated names unique', () => {
  assert.deepEqual(JSON.parse(toJson([['id', 'id', ''], ['007', '2', '3']])), [{ id: '007', 'id 2': '2', 'column 3': '3' }]);
});
