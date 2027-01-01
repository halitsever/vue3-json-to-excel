import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { LANGUAGES, readRows, script, toTable } from "../site/csv-script.mjs";
import { readDelimited } from "../site/tables.mjs";

const SAMPLES = {
  flat: '[{"id":1,"name":"Ada, B.","ok":true},{"id":2.5,"note":"said \\"hi\\"\\nand left","ok":false,"name":null}]',
  nested: '{"meta":{"page":1},"data":{"it\'s":[{"id":7,"to":{"city":"İzmir","geo":{"x":1}},"tags":["a",null,false,3],"items":[{"q":1}],"none":{},"empty":[]},{"id":8,"to":null}]}}',
  lines: '{"a":1,"b":"x;y"}\n\n{"a":2,"c":"t\\tt"}\n',
  single: '{"name":"Ada","address":{"city":"London"}}',
};
const has = (command) => {
  try {
    execFileSync(command, ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};

for (const [name, source] of Object.entries(SAMPLES))
  for (const language of Object.keys(LANGUAGES))
    for (const [delimiter, mark] of [[",", false], [";", true], ["\t", false]])
      test(`${language} writes the previewed table: ${name}, ${JSON.stringify(delimiter)}`, { skip: !has({ python: "python3", node: "node", jq: "jq" }[language]) }, () => {
        const folder = mkdtempSync(join(tmpdir(), "csv-"));
        const document = readRows(source);
        const code = script(language, document, { delimiter, mark });
        writeFileSync(join(folder, "data.json"), source);
        const file = LANGUAGES[language].file || "run.sh";
        writeFileSync(join(folder, file), code);
        execFileSync({ python: "python3", node: "node", jq: "sh" }[language], [file], { cwd: folder });
        const csv = readFileSync(join(folder, "data.csv"), "utf8");
        assert.equal(csv.startsWith("\uFEFF"), mark);
        const { columns, cells } = toTable(document.rows);
        assert.deepEqual(readDelimited(csv, delimiter), [columns, ...cells]);
      });

test("finds the rows and explains what cannot become a table", () => {
  assert.deepEqual(readRows(SAMPLES.nested).path, ["data", "it's"]);
  assert.equal(readRows(SAMPLES.single).path, null);
  assert.equal(readRows(SAMPLES.lines).lines, true);
  for (const bad of ["", "{", "[1,2]", "[]", "3"]) assert.ok(readRows(bad).error, bad);
});
