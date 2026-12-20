---
title: "Durable ObjectsのSQLが読みすぎるとき、商品ごとの最新履歴を索引で引く"
description: "SQLiteの検索計画を索引の追加前後で比べます。477商品の合成データで読み取りが減った理由と、Durable Objectsで測定する箇所を解説します。"
date: "{{PUBLISH_DATE}}"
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

## LIMIT 1 でも探す行は減らない

商品別に連番が増える台帳を考えます。欲しいのは、ある商品の最大の連番に付いた値です。検索条件の先頭に商品ID、その次に並べ替えのキーを置きます。まずローカルで、返ってくる値と検索計画を別々に確認しましょう。

Python 3.13 での実行例です。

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

## 参考資料

- [SQLiteの検索計画](https://www.sqlite.org/eqp.html)
- [Durable ObjectsのSQLiteストレージAPI](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)
- [検索データの同期](/insights/cloudflare-vectorize-safe-implementation/)
