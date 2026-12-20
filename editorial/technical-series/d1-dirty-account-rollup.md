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

## 古い残高に足すと、同じジョブを再実行しにくい

未集計の会員IDを主キーにして、訂正が何度届いても対象は一行にします。下の例はSQLiteのトリガーで台帳の変更と対象の登録を一緒に行います。

Python 3.13 での実行例です。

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

## 履歴が増えたときに見る数字

別途ローカルD1で合成履歴を100件から1,000件に増やした試験では、同期対象なしで3行、ありで38行の読み取りでした。1人の明細だけが10倍になると、その人を再計算する費用は増えます。会員数と1人当たりの明細数を別々に増やして比べてください。

D1へ移す際は集計と処理済み削除を同一の batch に含めます。分割処理では選んだIDに両方のSQLを限定してください。未処理の印を一括で消すと次の実行で拾えません。

## 参考資料

- [D1のクエリとバッチ実行](https://developers.cloudflare.com/d1/worker-api/d1-database/)
- [D1の読み取り行数と実行結果](https://developers.cloudflare.com/d1/worker-api/return-object/)
- [支払いイベントの重複処理](/insights/cloudflare-payment-event-boundaries/)
