import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { omissions } from "../scripts/validate-implementation.mjs";
const sample = readFileSync(
  new URL(
    "../editorial/technical-series/durable-objects-sql-index.md",
    import.meta.url,
  ),
  "utf8",
);
test("実装記事の要素を本文とコードで区別する", () => {
  assert.deepEqual(omissions(sample), []);
  for (const [pattern, key] of [
    [/^processFigure:/m, "構成図"],
    [/確認日/g, "確認日"],
    [/https:/g, "外部資料"],
    [/```text/g, "結果"],
    [/```(python|javascript)/g, "コード"],
    [/`(python|node|npm) /g, "実行コマンド"],
  ]) {
    assert.ok(omissions(sample.replace(pattern, "")).includes(key), key);
  }
});
