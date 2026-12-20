import { test } from "node:test";
import assert from "node:assert/strict";
import {
  due,
  plan,
  validate,
  publishOnce,
  matches,
} from "../scripts/series-release.mjs";
const key = validate(plan);
const x = plan.items[0];
const when = new Date(x.date + "T00:00:00Z");
const html =
  '<link rel="canonical" href="' +
  x.url +
  '"><h1>' +
  x.title +
  '</h1><meta property="article:published_time" content="' +
  x.date +
  'T00:00:00.000Z">検証結果';
test("当日9時から正午前の承認済み1本のみ", () => {
  for (const item of plan.items) {
    const time = new Date(item.date + "T00:00:00Z");
    assert.equal(due(plan, key, time), item);
    assert.equal(due(plan, key, new Date(time.getTime() - 1)), undefined);
    assert.equal(
      due(plan, key, new Date(time.getTime() + 10800000)),
      undefined,
    );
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
  for (const str of [x.url, x.date, x.title, "検証結果"])
    assert.ok(!matches(x, html.replace(str, "-")));
  assert.ok(!matches(x, html + '<meta name="robots" content="noindex">'));
});
function mock() {
  const calls = [];
  const ops = {
    identity: async () => ({ username: plan.account }),
    production: async () => html,
    claim: async () => {
      if (calls.length) throw new Error("済");
      calls.push("claim");
    },
    send: async (text) => {
      calls.push(text);
      return { id: "111" };
    },
    record: async (_, id) => calls.push(id),
  };
  return { ops, calls };
}
test("別アカウント・本番反映待ちでは送らない", async () => {
  const { ops, calls } = mock();
  await assert.rejects(
    publishOnce(x, { ...ops, identity: async () => ({ username: "other" }) }),
  );
  await assert.rejects(publishOnce(x, { ...ops, production: async () => "" }));
  assert.deepEqual(calls, []);
});
test("送信前の記録・本文・投稿IDを順に確認し重複を止める", async () => {
  const { ops, calls } = mock();
  await publishOnce(x, ops);
  await assert.rejects(publishOnce(x, ops));
  assert.deepEqual(calls, ["claim", x.text, "111"]);
});
test("通信結果不明のとき再送しない", async () => {
  const { ops, calls } = mock();
  await assert.rejects(
    publishOnce(x, {
      ...ops,
      send: async () => {
        throw new Error("timeout");
      },
    }),
  );
  await assert.rejects(publishOnce(x, ops));
  assert.deepEqual(calls, ["claim"]);
});
