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

## 在庫を戻す操作を一つ減らす

この例では入荷済みの総数から有効な引当の合計を引いて販売可能数を求めます。解除時に在庫カウンターを加算する必要がありません。二つの処理は同じ状態列を、まだ有効な場合にだけ書き換えます。

Python 3.13 での実行例です。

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

## 100件を一度に処理するとき

別の実装では、期限切れ100件についてローカルD1への呼び出しを最大101回から2回に減らし、再実行と取消との競合も確認しました。件数分の更新をアプリから発行する前に、期限を条件にした一括更新で十分か調べてください。

在庫を別テーブルに保持するなら、解除された行だけを使って在庫へ反映する仕組みが必要です。更新前の一覧を先に取得して全件を戻すと、途中でキャンセルされた行まで含みます。解除と在庫変更を一つのトランザクションに収め、決済済みの行もテストに加えましょう。

## 参考資料

- [D1のクエリとバッチ実行](https://developers.cloudflare.com/d1/worker-api/d1-database/)
- [SQLiteのRETURNING句](https://www.sqlite.org/lang_returning.html)
- [注文後の状態照合](/insights/commerce-state-readback/)
