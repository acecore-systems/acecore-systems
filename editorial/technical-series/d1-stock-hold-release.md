---
title: "D1で在庫の仮押さえを解除する。期限切れとキャンセルが重なっても二重に戻さないSQL"
description: "期限切れとキャンセルで在庫を二重に戻さないため、条件付き更新と引当合計を使い、処理順を変えた3ケースをSQLiteで検証します。"
date: "{{PUBLISH_DATE}}"
author: gui
image: /images/insights/covers/cloudflare-payment-event-boundaries-cover-v1.webp
tags: ["Cloudflare D1", "SQL", "EC"]
processFigure:
  eyebrow: 構成図
  title: "二つの解除経路と在庫"
  steps:
    - title: "注文画面・定期処理"
      description: "同じ引当を解除"
      icon: i-lucide-inbox
    - title: "条件付き更新"
      description: "有効な行だけを変更"
      icon: i-lucide-settings
    - title: "在庫表示"
      description: "残った引当から計算"
      icon: i-lucide-check
---

残り1個の商品がキャンセルされた瞬間に、期限切れのジョブも動く。両方が在庫を1個ずつ戻すと、存在しない2個目を販売できます。

カートに在庫を仮確保するECを作る人向けです。引当を集計する方式と、在庫の残数を保持する方式を試し、失敗後の再実行で残数を壊さないことを確かめます。

確認日　2026年12月21日

## 在庫を戻す操作を一つ減らす

この例では入荷済みの総数から有効な引当の合計を引いて販売可能数を求めます。解除時に在庫カウンターを加算する必要がありません。二つの処理は同じ状態列を、まだ有効な場合にだけ書き換えます。

Python 3.13 で、次のコードを `example.py` に保存し、`python example.py` を実行します。

```python
import sqlite3
for order in ("CE", "EC", "EE"):
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE hold(id INTEGER PRIMARY KEY, qty, until_s, state)")
    db.executemany("INSERT INTO hold VALUES(?,?,?,?)",
                   [(1, 1, 10, "held"), (2, 2, 20, "held")])
    changed = []
    for action in order:
        test = "id=?" if action == "C" else "until_s<=?"
        param = 1 if action == "C" else 10
        sql = "UPDATE hold SET state=? WHERE state='held' AND " + test
        changed.append(db.execute(sql, (action, param)).rowcount)
    free = db.execute("""SELECT 3-COALESCE(SUM(qty),0)
                         FROM hold WHERE state='held'""").fetchone()[0]
    assert changed == [1, 0] and free == 1
    print(order, changed, free)
```

実行結果

```text
CE [1, 0] 1
EC [1, 0] 1
EE [1, 0] 1
```

Cはキャンセル、Eは期限切れです。どの順番でも最初だけ1行が変わり、次は0行。期限が20の引当は残ります。これは書き込み順を変えた試験です。同時に起動したWorker間の待ち時間までは測っていません。

仕様の確認には[D1のクエリとバッチ実行](https://developers.cloudflare.com/d1/worker-api/d1-database/)を使います。

## 100件を一度に処理するとき

別の実装では、期限切れ100件についてローカルD1への呼び出しを最大101回から2回に減らし、再実行と取消との競合も確認しました。件数分の更新をアプリから発行する前に、期限を条件にした一括更新で十分か調べてください。

在庫を別テーブルに保持するなら、解除された行だけを使って在庫へ反映する仕組みが必要です。更新前の一覧を先に取得して全件を戻すと、途中でキャンセルされた行まで含みます。解除と在庫変更を一つのトランザクションに収め、決済済みの行もテストに加えましょう。

[SQLiteのRETURNING句](https://www.sqlite.org/lang_returning.html)も参照してください。

## 在庫カウンターを維持する場合は引当の状態遷移に連動させる

ここではカウンターが必要な店舗を想定します。初期残数は0で、2個と1個を取り置き中です。期限切れかキャンセルで held を抜ける更新だけをトリガーで捕まえます。販売が確定した sold には戻しません。

[D1の作成と接続](https://developers.cloudflare.com/d1/get-started/)、[SQLiteのトリガー構文](https://www.sqlite.org/lang_createtrigger.html)で、利用する機能の仕様を確認できます。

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
  await sql(
    "CREATE TABLE stock(sku TEXT PRIMARY KEY, free INTEGER NOT NULL)",
  ).run();
  await sql("INSERT INTO stock VALUES('x',0)").run();
  await sql(
    "CREATE TABLE hold(id INTEGER PRIMARY KEY, sku TEXT REFERENCES stock(sku), qty INT, until_s INT, state TEXT)",
  ).run();
  await sql(
    "INSERT INTO hold VALUES(1,'x',2,10,'held'),(2,'x',1,20,'held')",
  ).run();
  await sql(`CREATE TRIGGER release AFTER UPDATE OF state ON hold
    WHEN OLD.state='held' AND NEW.state IN ('cancel','expired')
    BEGIN UPDATE stock SET free=free+OLD.qty WHERE sku=OLD.sku; END`).run();
  const expire = sql(
    "UPDATE hold SET state='expired' WHERE state='held' AND until_s<=?",
  ).bind(10);
  const cancel = sql(
    "UPDATE hold SET state='cancel' WHERE state='held' AND id=?",
  ).bind(1);
  const read = sql("SELECT free FROM stock WHERE sku='x'");
  await db.batch([cancel, expire, expire]);
  assert.equal(await read.first("free"), 2);
  await sql("UPDATE hold SET state='sold' WHERE id=2").run();
  await sql("UPDATE hold SET state='expired' WHERE state='held'").run();
  assert.equal(await read.first("free"), 2);
  console.log("free", await read.first("free"));
} finally {
  await mf.dispose();
}
```

検証結果

```text
free 2
```

合格条件は残数2です。最後の売却済み1個を戻して3になれば条件が広すぎます。実際のカートでは引当中の数量変更も別の遷移として扱い、確保時には free >= 数量 の条件付き更新を使います。更新0件なら確保失敗です。トリガー方式は別の処理が同じ加算をしていないことが導入条件です。

関連記事　[注文後の状態照合](/insights/commerce-state-readback/)
