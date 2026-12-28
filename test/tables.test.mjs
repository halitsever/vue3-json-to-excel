import assert from 'node:assert/strict';
import test from 'node:test';
import { delimiterOf, excelChange, readDelimited, readTable, toCsv, toMarkdown } from '../site/tables.mjs';

test('reads quotes, line breaks and any delimiter', () => {
  assert.deepEqual(readDelimited('\uFEFFa,b\r\n"x, ""y""","1\n2"\r\n'), [['a', 'b'], ['x, "y"', '1\n2']]);
  assert.equal(delimiterOf('"a,b,c";d;e'), ';');
  assert.deepEqual(readDelimited('a\tb\n5" pipe\tc'), [['a', 'b'], ['5" pipe', 'c']]);
});

test('CSV survives a round trip', () => {
  const rows = [['name', 'note'], ['Globex, Inc.', 'say "hi"'], [' space ', 'two\nlines'], ['', '007']];
  for (const d of [',', ';', '\t']) assert.deepEqual(readDelimited(toCsv(rows, d), d), rows);
  assert.equal(toCsv([['a', 'b'], ['1']]), 'a,b\r\n1,\r\n');
  assert.equal(toCsv([['a']], ',', true), '"a"\r\n');
});

test('writes and reads Markdown tables', () => {
  const md = toMarkdown([['Name', 'Qty'], ['a|b', '5'], ['two\nlines', '10']], ['left', 'right']);
  assert.equal(md, ['| Name         | Qty |', '| :----------- | --: |', '| a\\|b         |   5 |', '| two<br>lines |  10 |'].join('\n'));
  assert.deepEqual(readTable(md), { rows: [['Name', 'Qty'], ['a|b', '5'], ['two\nlines', '10']], aligns: ['left', 'right'] });
  assert.equal(toMarkdown([['a', 'b'], ['1']], [], false), '| a | b |\n| --- | --- |\n| 1 |  |');
});

test('names the values Excel changes', () => {
  for (const v of ['00742', '1234567890123456', '123456789012', '1E5', '3-4', 'MAR1', 'SEPT2', '=A1', '-x']) assert.ok(excelChange(v), v);
  for (const v of ['0', '0.5', '-5', '12.50', '2026-12-28', 'Marble', '+1', 'Berlin', 'May', '1/2/2026']) assert.equal(excelChange(v), '', v);
});
