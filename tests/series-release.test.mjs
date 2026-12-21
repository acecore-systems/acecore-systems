import { test } from "node:test";
import assert from "node:assert/strict";
import { due, plan, validate, matches } from "../scripts/series-release.mjs";
const key = validate(plan);
const x = plan.items[0];
const when = new Date(x.date + "T02:30:00Z");
const html =
  '<link rel="canonical" href="' +
  x.url +
  '"><h1>' +
  x.title +
  '</h1><meta property="article:published_time" content="' +
  x.date +
  'T02:30:00.000Z">検証結果';
test("当日11時30分から正午前の承認済み1本のみ", () => {
  for (const item of plan.items) {
    const time = new Date(item.date + "T02:30:00Z");
    assert.equal(due(plan, key, time), item);
    assert.equal(due(plan, key, new Date(time.getTime() - 1)), undefined);
    const noon = new Date(item.date + "T12:00:00+09:00");
    assert.equal(due(plan, key, new Date(noon.getTime() - 1)), item);
    assert.equal(due(plan, key, noon), undefined);
  }
  assert.throws(() => due(plan, "", when));
  for (const field of ["date", "text", "url", "slug", "title", "sha256"]) {
    const p = structuredClone(plan);
    p.items[0][field] += "x";
    assert.throws(() => due(p, key, when));
  }
  assert.throws(() => validate({ ...plan, account: "other" }));
  assert.throws(() => validate({ ...plan, items: [x, x] }));
});
test("canonical・公開日時・タイトル・本文を照合", () => {
  assert.ok(matches(x, html));
  assert.ok(!matches(x, html.replace("02:30", "00:00")));
  for (const str of [x.url, x.date, x.title, "検証結果"])
    assert.ok(!matches(x, html.replace(str, "-")));
  assert.ok(!matches(x, html + '<meta name="robots" content="noindex">'));
});
import { readFileSync } from "node:fs";
test("毎日11時30分の起動と承認時刻が一致", () => {
  assert.throws(() => validate({ ...plan, start: "09:00" }));
  const workflow = readFileSync(
    new URL("../.github/workflows/series-release.yml", import.meta.url),
    "utf8",
  );
  assert.ok(workflow.includes('cron: "30 2 * * *"'));
});
test("記事公開がXの認証や外部投稿を使わない", () => {
  for (const path of [
    "../.github/workflows/series-release.yml",
    "../scripts/series-release.mjs",
  ]) {
    const content = readFileSync(new URL(path, import.meta.url), "utf8");
    assert.doesNotMatch(
      content,
      /api\.x\.com|X_(CLIENT|ACCESS|API|REFRESH)|verify.auth|series-posted/,
    );
  }
});
