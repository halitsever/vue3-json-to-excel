import assert from "node:assert/strict";
import test from "node:test";
import { hasNestedLists, isGstReturn, sheetNames, toTables, withGstLabels } from "../site/json-tables.mjs";

const gst = {
  gstin: "27AAAAA0000A1Z5",
  fp: "112026",
  b2b: [
    {
      ctin: "27BBBBB0000B1Z5",
      inv: [
        { inum: "1", val: 30, itms: [{ num: 1, itm_det: { rt: 18, txval: 10 } }, { num: 2, itm_det: { rt: 5, txval: 20 } }] },
        { inum: "2", val: 5, itms: [{ num: 1, itm_det: { rt: 5, txval: 5 } }] },
      ],
    },
  ],
  hsn: { data: [{ hsn_sc: "8471", txval: 35 }] },
};

test("a list inside an object becomes rows on its own sheet", () => {
  assert.deepEqual(toTables({ total: 2, data: [{ id: 1 }, { id: 2 }] }, true), [
    { name: "data", rows: [{ id: 1 }, { id: 2 }] },
    { name: "Info", rows: [{ total: 2 }] },
  ]);
});

test("nested lists give one row per innermost item and repeat the parent fields", () => {
  const [b2b, hsn, info] = toTables(gst, true);
  assert.equal(b2b.rows.length, 3);
  assert.deepEqual(b2b.rows[1], {
    ctin: "27BBBBB0000B1Z5", "inv.inum": "1", "inv.val": 30, "inv.itms.num": 2, "inv.itms.itm_det.rt": 5, "inv.itms.itm_det.txval": 20,
  });
  assert.equal(hsn.name, "hsn.data");
  assert.deepEqual(info.rows, [{ gstin: "27AAAAA0000A1Z5", fp: "112026" }]);
});

test("sibling lists go to separate sheets and rows with an empty list are kept", () => {
  const tables = toTables([{ id: 1, a: [{ x: 1 }], b: [{ y: 1 }, { y: 2 }] }, { id: 2, a: [], b: [] }], true);
  assert.deepEqual(tables.map((t) => [t.name, t.rows.length]), [["Sheet1.a", 1], ["Sheet1.b", 2], ["Sheet1", 1]]);
});

test("mixed arrays keep every item and lists off keeps the old output", () => {
  assert.deepEqual(toTables([{ a: [{ x: 1 }] }, "text"], true)[0].rows, [{ "a.x": 1 }, { value: "text" }]);
  assert.deepEqual(toTables({ a: [{ x: 1 }] }, false)[0].rows, [{ a: '[{"x":1}]' }]);
  assert.equal(hasNestedLists([{ a: ["x"] }]), false);
  assert.equal(hasNestedLists({ data: [{ a: 1 }] }), true);
});

test("GST column names are readable and never merge two columns", () => {
  assert.equal(isGstReturn(gst), true);
  const row = withGstLabels(toTables(gst, true)[0].rows)[0];
  assert.deepEqual(Object.keys(row), ["Customer GSTIN", "Invoice number", "Total value", "Line", "Rate (%)", "Taxable value"]);
  assert.deepEqual(withGstLabels([{ "a.val": 1, "b.val": 2 }]), [{ "a.val": 1, "b.val": 2 }]);
});

test("sheet names fit Excel's rules", () => {
  const names = sheetNames(["a/b", "A b", "x".repeat(40), "x".repeat(41), "[]"]);
  assert.deepEqual(names.slice(0, 2), ["a b", "A b 2"]);
  assert.equal(new Set(names).size, 5);
  assert.ok(names.every((name) => name && name.length <= 31));
});
