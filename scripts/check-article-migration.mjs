import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import {
  validateCorpus,
  verifyArticleMigration,
  VOYAGE_INDEX_NAME,
} from "./sync-vectorize.mjs";
const [oldFile, newFile] = process.argv.slice(2);
const [before, after] = await Promise.all(
  [oldFile, newFile].map(async (path) =>
    JSON.parse(await readFile(path, "utf8")),
  ),
);
for (const data of [before, after]) validateCorpus(data);
const urls = (c) => new Set(c.vectors.map((v) => v.metadata.url));
assert.deepEqual(urls(before), urls(after));
const ids = (c) => new Set(c.vectors.map((v) => v.id));
const oldIds = ids(before),
  expectedIds = ids(after);
const both = new Set([...oldIds, ...expectedIds]);
function check(
  phase,
  currentIds,
  version = after.version,
  indexName = VOYAGE_INDEX_NAME,
) {
  verifyArticleMigration({
    indexName,
    version,
    currentIds,
    expectedIds,
    phase,
  });
}
check("start", oldIds);
check("before-delete", both);
check("complete", expectedIds);
assert.throws(() => check("start", oldIds, "different"), /target differs/);
assert.throws(
  () => check("start", oldIds, after.version, "other"),
  /target differs/,
);
assert.throws(
  () => check("start", new Set([...oldIds, "extra"])),
  /removal set/,
);
assert.throws(() => check("before-delete", oldIds), /not confirmed/);
assert.throws(() => check("complete", both), /incomplete/);
const missing = new Set(both);
missing.delete([...expectedIds][0]);
assert.throws(() => check("before-delete", missing), /not confirmed/);
console.log("Verified article migration snapshots and rejection cases");
