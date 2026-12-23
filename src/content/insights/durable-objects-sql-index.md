---
title: "Durable ObjectsのSQLが読みすぎるとき、商品ごとの最新履歴を索引で引く"
description: "SQLiteの検索計画を索引の追加前後で比べます。477商品の合成データで読み取りが減った理由と、Durable Objectsで測定する箇所を解説します。"
date: "2026-12-23T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-performance-tuning-cover-v2.webp
tags: ["Cloudflare", "SQLite", "Durable Objects"]
processFigure:
  eyebrow: 構成図
  title: "商品ごとの同期判定"
  steps:
    - title: "同期処理"
      description: "商品IDを一つ渡す"
      icon: i-lucide-inbox
    - title: "履歴テーブル"
      description: "商品IDと連番で検索"
      icon: i-lucide-settings
    - title: "送信判定"
      description: "直近の確定版を比較"
      icon: i-lucide-check
---

毎分動かす商品同期を477商品の合成データで再現すると、履歴検索の読み取りが一千万行を超えました。商品ごとに「最後に送ったのはどの版か」を調べるたび、増え続ける確定履歴を読み直していたためです。

商品別の同期をSQLiteバックエンドのDurable Objectsで動かしている開発者向けです。手元のオブジェクトに同じ検索を2回投げ、返却値を変えずに読み取り行数を減らせるか判定します。

確認日　2026年12月21日

## LIMIT 1 でも探す行は減らない

商品別に連番が増える台帳を考えます。欲しいのは、ある商品の最大の連番に付いた値です。検索条件の先頭に商品ID、その次に並べ替えのキーを置きます。まずローカルで、返ってくる値と検索計画を別々に確認しましょう。

Python 3.13 で、次のコードを `example.py` に保存し、`python example.py` を実行します。

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE log(item INTEGER, rev INTEGER, value TEXT)")
db.executemany("INSERT INTO log VALUES(?,?,?)",
               [(i, n, f"{i}-{n}") for n in range(40) for i in range(477)])
q = "SELECT value FROM log WHERE item=? ORDER BY rev DESC LIMIT 1"
def read():
    plan = db.execute("EXPLAIN QUERY PLAN " + q, (42,))
    print([row[3] for row in plan])
    return db.execute(q, (42,)).fetchone()
before = read()
db.execute("CREATE UNIQUE INDEX latest ON log(item, rev DESC)")
assert read() == before == ("42-39",)
assert db.execute(q, (999,)).fetchone() is None
print(before[0])
```

実行結果

```text
['SCAN log', 'USE TEMP B-TREE FOR ORDER BY']
['SEARCH log USING INDEX latest (item=?)']
42-39
```

最初の計画には SCAN、作成後には SEARCH と索引名が出ます。どちらも答えは 42-39 です。計画の表示名はSQLiteの版で変わるため、ここでは値だけを自動判定しています。

仕様の確認には[SQLiteの検索計画](https://www.sqlite.org/eqp.html)を使います。

## Durable Objectsに持ち込む前に

SQLiteバックエンドのオブジェクトでは、同じSELECTを ctx.storage.sql.exec に渡してカーソルの rowsRead を記録します。初回起動時の索引作成と、平常時の読み取りは分けて測ります。商品ごとに処理を繰り返す場合は、1周分を合計してください。

以下は組み込み用の抜粋です。上の実行結果には含みません。

```javascript
// SQLite バックエンドの Durable Object 内で、上と同じ表を使う例
const cursor = ctx.storage.sql.exec(
  "SELECT value FROM log WHERE item=? ORDER BY rev DESC LIMIT 1",
  itemId,
);
const row = cursor.toArray()[0];
console.log({ rowsRead: cursor.rowsRead, found: Boolean(row) });
```

別途、Workerdで477商品の同期を再現した試験では、履歴検索が10,011,276行から43,880行に減りました。約99.56%はこの検索についての数字です。上の小さな台帳は検索計画を観察するための教材で、請求額や本番全体の削減率を示すものではありません。

既存台帳で同じ連番が重複していれば一意索引の作成は失敗します。時刻しかない台帳なら、同時刻の順序を決めるIDを先に選んでください。

[Durable ObjectsのSQLiteストレージAPI](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)も参照してください。

## 実際のDurable Objectで行数を測る

次はオブジェクトを一つ作り、同じインスタンスで索引の作成前後を測ります。ローカル専用に毎回空の領域で開始します。商品IDと連番の組を一意にしたいので、移行前に重複がないか GROUP BY item, rev HAVING COUNT(*) > 1 で確認してください。

[Durable Objectsの作成](https://developers.cloudflare.com/durable-objects/get-started/)で、利用する機能の仕様を確認できます。

空のフォルダで `npm init -y`、`npm install --save-exact miniflare@4.20260722.0` を順に実行します。Node.js 24 で次のコードを `lab.mjs` に保存し、`node lab.mjs` でローカル環境を起動します。Cloudflareへのデプロイは不要です。

```javascript
import { Miniflare } from "miniflare";
import assert from "node:assert/strict";
const mf = new Miniflare({
  modules: true,
  compatibilityDate: "2025-06-01",
  durableObjects: { LOG: { className: "Log", useSQLite: true } },
  script: `
    export class Log {
      constructor(ctx) { this.sql = ctx.storage.sql; }
      async fetch() {
        const sql = this.sql;
        sql.exec("CREATE TABLE IF NOT EXISTS log(item INTEGER,rev INTEGER)");
        if (!sql.exec("SELECT 1 FROM log LIMIT 1").toArray().length) {
          for (let i=0;i<1000;i++)
            sql.exec("INSERT INTO log VALUES (?,?)",i%50,Math.floor(i/50));
        }
        function measure() {
          const c = sql.exec("SELECT rev FROM log WHERE item=? ORDER BY rev DESC LIMIT 1", 7);
          const rev = c.toArray()[0].rev;
          return {rev,read:c.rowsRead};
        }
        const before = measure();
        sql.exec("CREATE UNIQUE INDEX IF NOT EXISTS latest ON log(item,rev DESC)");
        return Response.json([before,measure()]);
      }
    }
    export default {fetch(req,env) {
      return env.LOG.get(env.LOG.idFromName("trial")).fetch(req);
    }}`,
});
try {
  const [a, b] = await (await mf.dispatchFetch("https://local.test/")).json();
  assert.equal(a.rev, 19);
  assert.equal(b.rev, a.rev);
  assert.ok(b.read < a.read);
  console.log(a.rev, a.read, b.read);
} finally {
  await mf.dispose();
}
```

検証結果

```text
19 1020 1
```

出力は最新の連番、索引なしの行数、索引ありの行数です。二度目に同じオブジェクトを使うと既に索引があり、改善幅を比較できません。計測用プロセスを終了して作り直します。本番では表の作成と初期データ投入はリクエスト処理から外し、まず一つのオブジェクトで書き込み時間と読み取りを両方比較します。

関連記事　[検索データの同期](/insights/cloudflare-vectorize-safe-implementation/)
