import assert from 'node:assert/strict';
import test from 'node:test';
import { recordPaths, tagName, toRows, toXml } from '../site/xml.mjs';

/** The few DOM members that the converter reads, so the tests need no browser. */
function el(nodeName, attributes, ...children) {
  const node = { nodeType: 1, nodeName, parentNode: null };
  node.attributes = Object.entries(attributes).map(([name, value]) => ({ name, value }));
  node.childNodes = children.map((c) => (typeof c === 'string' ? { nodeType: 3, nodeValue: c } : c));
  node.childNodes.forEach((c) => (c.parentNode = node));
  node.contains = (other) => other === node || node.childNodes.some((c) => c.contains?.(other));
  return node;
}
const order = (id, name, ...items) => el('order', { id }, el('customer', {}, el('name', {}, name)), ...items.map((x) => el('item', { sku: x }, el('qty', {}, '1'))));
const shop = () => el('shop', { country: 'US', xmlns: 'urn:x' }, '\n', order('1', 'Ada', 'A', 'B'), order('2', 'Leo', 'C'));

test('finds the elements that repeat, outer ones first', () => {
  assert.deepEqual(recordPaths(shop()).map((p) => [p.path, p.count]), [['shop/order', 2], ['shop/order/item', 3]]);
  assert.deepEqual(recordPaths(el('a', {}, el('b', {}, 'x'))).map((p) => p.path), ['a']);
});

test('attributes, nested elements and lists become columns', () => {
  assert.deepEqual(toRows(shop(), 'shop/order'), [
    ['@id', 'customer.name', 'item.@sku', 'item.qty'],
    ['1', 'Ada', 'A; B', '1; 1'],
    ['2', 'Leo', 'C', '1'],
  ]);
});

test('repeats the values of the parents in every row', () => {
  assert.deepEqual(toRows(shop(), 'shop/order/item', { parents: true }), [
    ['order.@id', 'order.customer.name', 'shop.@country', '@sku', 'qty'],
    ['1', 'Ada', 'US', 'A', '1'],
    ['1', 'Ada', 'US', 'B', '1'],
    ['2', 'Leo', 'US', 'C', '1'],
  ]);
});

test('keeps prefixed names apart and fills gaps', () => {
  const feed = el('feed', {}, el('e', {}, el('title', { lang: 'en' }, 'One'), el('media:title', {}, 'Two')), el('e', {}, el('title', {})));
  assert.deepEqual(toRows(feed, 'feed/e'), [['title.@lang', 'title', 'media:title'], ['en', 'One', 'Two'], ['', '', '']]);
});

test('writes XML with valid tags and escaped values', () => {
  assert.equal(tagName('unit price'), 'unit_price');
  assert.equal(tagName('2026'), '_2026');
  assert.equal(tagName('Straße'), 'Straße');
  assert.equal(tagName(' '), 'column');
  assert.equal(toXml([['a b', ''], ['1 < 2 & 3']], 'my list', 'xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<my_list>\n  <_xml>\n    <a_b>1 &lt; 2 &amp; 3</a_b>\n    <column2></column2>\n  </_xml>\n</my_list>\n');
});
