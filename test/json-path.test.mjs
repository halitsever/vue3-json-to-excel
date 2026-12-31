import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { search, toJavaScript, toJq, toJsonPath, toPostgres, toPython, walk } from "../site/json-path.mjs";

const data = {
  orders: [{ id: 1, "zip code": "02116", "it's": { and: true, "a\\b": null, 'q"x': [[7]] } }],
  "": 0,
  $ref: "x",
  "1st": "y",
  "çay": "z",
  "line\nbreak": 5,
};

test("every JavaScript path leads back to its value", () => {
  for (const { path, value } of walk(data)) {
    for (const code of [toJavaScript(path), toJavaScript(path, true)]) assert.deepEqual(new Function("data", `return ${code}`)(data), value, code);
  }
  assert.equal(new Function("data", `return ${toJavaScript(["a", 0, "b"], true)}`)({}), undefined);
});

test("JSONPath follows RFC 9535", () => {
  assert.equal(toJsonPath([]), "$");
  assert.equal(toJsonPath(["orders", 0, "zip code"]), "$.orders[0]['zip code']");
  assert.equal(toJsonPath(["orders", 0, "it's", "a\\b"]), "$.orders[0]['it\\'s']['a\\\\b']");
  assert.equal(toJsonPath(["$ref"]), "$['$ref']");
  assert.equal(toJsonPath(["line\nbreak", "\u0001"]), "$['line\\nbreak']['\\u0001']");
  assert.equal(toJsonPath(["orders", 0, "items", 2, "sku"], true), "$.orders[*].items[*].sku");
});

test("Python, jq and PostgreSQL quote odd keys", () => {
  assert.equal(toPython(["a", 0, "b c"]), 'data["a"][0]["b c"]');
  assert.equal(toJq([]), "jq '.' data.json");
  assert.equal(toJq([0, "a", "and", "it's"]), `jq '.[0].a["and"]["it'\\''s"]' data.json`);
  assert.equal(toJq(["zip code"]), `jq '.["zip code"]' data.json`);
  assert.equal(toJq(["a", 1, "b"], true), "jq '.a[].b' data.json");
  assert.equal(toPostgres(["a", 0, "it's"], "x"), "data -> 'a' -> 0 ->> 'it''s'");
  assert.equal(toPostgres(["a"], {}), "data -> 'a'");
});

test("search looks at keys and plain values", () => {
  assert.equal(search(data, "", 3).rows.length, 3);
  assert.equal(search(data, "ZIP", 10).total, 1);
  assert.equal(search(data, "02116", 10).total, 1);
  assert.equal(search(data, "nothing", 10).total, 0);
});

const has = (cmd) => {
  try {
    execFileSync(cmd, ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};

test("jq and Python return the same value", { skip: !has("jq") || !has("python3") }, () => {
  for (const { path, value } of walk(data)) {
    const input = JSON.stringify(data);
    const jq = execFileSync("sh", ["-c", toJq(path).replace(" data.json", " -c")], { input, encoding: "utf8" });
    assert.deepEqual(JSON.parse(jq), value, toJq(path));
    const py = execFileSync("python3", ["-c", `import json,sys\ndata = json.load(sys.stdin)\nprint(json.dumps(${toPython(path)}))`], { input, encoding: "utf8" });
    assert.deepEqual(JSON.parse(py), value, toPython(path));
  }
});
