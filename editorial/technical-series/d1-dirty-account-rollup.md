---
title: "D1のポイント集計を差分更新にする。訂正と再実行で残高をずらさない方法"
description: "台帳の訂正や会員の付け替えを拾い、変更があった人の残高だけを再計算します。トリガーと集計SQLを手元で試せます。"
date: "{{PUBLISH_DATE}}"
author: gui
image: /images/insights/covers/private-dashboard-access-and-aggregation-cover-v1.webp
tags: ["Cloudflare D1", "SQLite", "集計"]
processFigure:
  eyebrow: 構成図
  title: "変更行から残高まで"
  steps:
    - title: "台帳の変更"
      description: "変更した会員を記録"
      icon: i-lucide-inbox
    - title: "再集計ジョブ"
      description: "対象会員の明細を合計"
      icon: i-lucide-settings
    - title: "残高テーブル"
      description: "差分を足さず置き換える"
      icon: i-lucide-check
---

昨日の付与を10点から7点に訂正しました。増えた行だけを読む方式では、このマイナス3点を拾えません。変更のあった会員だけを選び、その会員の残高を作り直す方法を試します。

すでにポイント台帳があり、過去の付与を訂正できるサービス向けです。全件の合計を基準値にして、変更された会員だけを計算した結果と照合します。

確認日　2026年12月21日

## 古い残高に足すと、同じジョブを再実行しにくい

未集計の会員IDを主キーにして、訂正が何度届いても対象は一行にします。下の例はSQLiteのトリガーで台帳の変更と対象の登録を一緒に行います。

Python 3.13 で、次のコードを `example.py` に保存し、`python example.py` を実行します。

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE entry(id INTEGER PRIMARY KEY, member INTEGER, points INTEGER);
CREATE INDEX by_member ON entry(member);
CREATE TABLE dirty(id INTEGER PRIMARY KEY);
CREATE TABLE balance(id INTEGER PRIMARY KEY, total INTEGER);
""")
for event, refs in [("INSERT", ["NEW"]), ("DELETE", ["OLD"]),
                    ("UPDATE", ["OLD", "NEW"])]:
    body = "".join(f"INSERT OR IGNORE INTO dirty VALUES({r}.member);" for r in refs)
    db.execute(f"CREATE TRIGGER on_{event} AFTER {event} ON entry BEGIN {body} END")
def sync():
    with db:
        db.execute("""INSERT OR REPLACE INTO balance
           SELECT d.id, COALESCE(SUM(e.points),0) FROM dirty d
           LEFT JOIN entry e ON e.member=d.id GROUP BY d.id""")
        return db.execute("DELETE FROM dirty").rowcount
db.execute("INSERT INTO entry VALUES(1,10,10)")
assert sync() == 1
db.execute("UPDATE entry SET points=7, member=20 WHERE id=1")
assert sync() == 2 and sync() == 0
print(db.execute("SELECT * FROM balance ORDER BY id").fetchall())
```

実行結果

```text
[(10, 0), (20, 7)]
```

付け替え前の10番は0点、20番は7点です。変更前の会員IDも対象に入れる理由がここにあります。明細が消えた人を0にするため、集計の起点は dirty 側にしました。

仕様の確認には[D1のクエリとバッチ実行](https://developers.cloudflare.com/d1/worker-api/d1-database/)を使います。

## 履歴が増えたときに見る数字

別途ローカルD1で合成履歴を100件から1,000件に増やした試験では、同期対象なしで3行、ありで38行の読み取りでした。1人の明細だけが10倍になると、その人を再計算する費用は増えます。会員数と1人当たりの明細数を別々に増やして比べてください。

D1へ移す際は集計と処理済み削除を同一の batch に含めます。分割処理では選んだIDに両方のSQLを限定してください。未処理の印を一括で消すと次の実行で拾えません。

[D1の読み取り行数と実行結果](https://developers.cloudflare.com/d1/worker-api/return-object/)も参照してください。

## D1のbatchで同じ対象だけを更新して消す

一回のジョブで全員を処理しきれないときは、処理対象を決めた後で未処理の印が増える場合を考えます。次のコードは未処理の先頭1人を選ぶ条件を2文で共有し、同じbatchで順番に実行します。最初の文では dirty を変更しません。

[D1のプレースホルダー](https://developers.cloudflare.com/d1/worker-api/prepared-statements/)で、利用する機能の仕様を確認できます。

空のフォルダで `npm init -y`、`npm install --save-exact miniflare@4.20260722.0` を順に実行します。Node.js 24 で次のコードを `lab.mjs` に保存し、`node lab.mjs` でローカル環境を起動します。Cloudflareへのデプロイは不要です。

```javascript
import { Miniflare } from "miniflare";
import assert from "node:assert/strict";
const mf = new Miniflare({
  modules: true,
  script: "export default {fetch(){return new Response()}}",
  compatibilityDate: "2025-06-01",
  d1Databases: ["DB"],
});
try {
  const db = await mf.getD1Database("DB");
  const sql = (text) => db.prepare(text);
  await sql("CREATE TABLE entry(member INTEGER, points INTEGER)").run();
  await sql("CREATE INDEX by_member ON entry(member)").run();
  await sql("CREATE TABLE dirty(id INTEGER PRIMARY KEY)").run();
  await sql("CREATE TABLE balance(id INTEGER PRIMARY KEY,total INTEGER)").run();
  await sql("INSERT INTO entry VALUES(5,10),(5,-3),(7,4)").run();
  await sql("INSERT INTO dirty VALUES(5),(7)").run();
  const one = "SELECT id FROM dirty ORDER BY id LIMIT 1";
  async function advance() {
    const [_, removed] = await db.batch([
      sql(`INSERT OR REPLACE INTO balance
        SELECT d.id,COALESCE(SUM(e.points),0) FROM (${one}) d
        LEFT JOIN entry e ON e.member=d.id GROUP BY d.id`),
      sql(`DELETE FROM dirty WHERE id IN (${one})`),
    ]);
    return removed.meta.changes;
  }
  assert.equal(await advance(), 1);
  assert.equal(await sql("SELECT id FROM dirty").first("id"), 7);
  assert.equal(await advance(), 1);
  assert.equal(await advance(), 0);
  const totals = await sql("SELECT total FROM balance ORDER BY id").raw();
  assert.deepEqual(totals, [[7], [4]]);
  console.log(JSON.stringify(totals));
} finally {
  await mf.dispose();
}
```

検証結果

```text
[[7],[4]]
```

1回目の終了後にも7番は未処理のままです。2回目で空になり、3回目の削除件数は0になります。実データに移すときは最初の例のトリガーか、台帳と同じ書き込み単位で dirty を登録してください。全員が毎回更新される業務ではキューを管理する負担が増えるので、全件集計と同じ期間で比較します。

関連記事　[支払いイベントの重複処理](/insights/cloudflare-payment-event-boundaries/)
