import assert from "node:assert/strict";
import test from "node:test";
import { toLinkedTables } from "../site/linked-tables.mjs";

test("inner lists get their own table with the parent's id", () => {
  assert.deepEqual(toLinkedTables([{ id: 1, to: { city: "Berlin" }, items: [{ sku: "a" }, { sku: "b" }] }, { id: 2, to: {}, items: [] }]), [
    { name: "records", rows: [{ id: 1, "to.city": "Berlin" }, { id: 2, to: "{}" }] },
    { name: "items", rows: [{ "records.id": 1, sku: "a" }, { "records.id": 1, sku: "b" }] },
  ]);
});

test("a wrapper object gives its list and an info table", () => {
  const tables = toLinkedTables({ page: 1, orders: [{ name: "x", lines: [{ n: 1, taxes: [{ r: 5 }, { r: 18 }] }, { n: 1, taxes: [{ r: 5 }] }] }] });
  assert.deepEqual(tables, [
    { name: "info", rows: [{ page: 1 }] },
    { name: "orders", rows: [{ name: "x" }] },
    { name: "orders.lines", rows: [{ row: 1, "orders.name": "x", n: 1 }, { row: 2, "orders.name": "x", n: 1 }] },
    { name: "orders.lines.taxes", rows: [{ "orders.lines.row": 1, r: 5 }, { "orders.lines.row": 1, r: 18 }, { "orders.lines.row": 2, r: 5 }] },
  ]);
});

test("a repeated or missing id is not used as the key", () => {
  const [records, items] = toLinkedTables([{ id: 1, items: [{ a: 1 }] }, { id: 1, items: [{ a: 2 }] }]);
  assert.deepEqual(records.rows, [{ row: 1, id: 1 }, { row: 2, id: 1 }]);
  assert.deepEqual(items.rows, [{ "records.row": 1, a: 1 }, { "records.row": 2, a: 2 }]);
  assert.equal(toLinkedTables([{ paid: true, orderId: "z", list: [{}] }])[1].rows[0]["records.orderId"], "z");
  assert.deepEqual(toLinkedTables(["a", 2]), [{ name: "records", rows: [{ value: "a" }, { value: 2 }] }]);
  assert.deepEqual(toLinkedTables({ a: 1 }), [{ name: "records", rows: [{ a: 1 }] }]);
});
