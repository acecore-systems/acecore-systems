---
title: "通話要約をCRMに自動登録する。顧客の取り違えと二重登録を防ぐデータ設計"
description: "通話の下書きと確定した対応履歴を分け、同じ番号に複数候補がある場合や終話通知の再送でも誤登録を防ぐ方法をSQLiteで試します。"
date: "{{PUBLISH_DATE}}"
author: gui
image: /images/insights/covers/ai-reply-capability-guardrails-cover-v1.webp
tags: ["CRM", "音声認識", "SQLite"]
processFigure:
  eyebrow: 構成図
  title: "要約が履歴になるまで"
  steps:
    - title: "通話終了"
      description: "通話IDと下書きを保持"
      icon: i-lucide-inbox
    - title: "顧客照合"
      description: "候補が一人なら確定へ"
      icon: i-lucide-settings
    - title: "対応履歴"
      description: "確定済みの下書きを除外"
      icon: i-lucide-check
---

代表番号を複数人で使っている会社では、電話番号だけで担当者が決まりません。要約文の精度が高くても、別の人の履歴に残れば業務で使えません。まず、記録を自動確定してよい条件を決めます。

## 完了通知は複数回来るものとして試す

通話IDを一意にし、候補が一人のときだけ登録します。下書きの削除が遅れても、確定済みの通話を下書き一覧から除くようにします。ここでは一つの組織の架空データに限定します。

Python 3.13 での実行例です。

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE draft(call TEXT PRIMARY KEY, body TEXT);
CREATE TABLE history(call TEXT PRIMARY KEY, customer INT, body TEXT);
INSERT INTO draft VALUES('c1','日程を再確認'),('c2','折り返し希望');
""")
def commit(call, candidates):
    if len(candidates) != 1:
        return "review"
    with db:
        db.execute("""INSERT INTO history SELECT call,?,body FROM draft
          WHERE call=? ON CONFLICT(call) DO NOTHING""",(candidates[0],call))
        actual = db.execute("SELECT customer FROM history WHERE call=?",(call,)).fetchone()
        return "saved" if actual == (candidates[0],) else "review"
assert commit("c1",[7]) == commit("c1",[7]) == "saved"
assert commit("c1",[9]) == commit("c2",[7,9]) == "review"
print(db.execute("SELECT call,customer FROM history").fetchall())
print(db.execute("""SELECT call FROM draft d WHERE NOT EXISTS
    (SELECT 1 FROM history h WHERE h.call=d.call)""").fetchall())
```

実行結果

```text
[('c1', 7)]
[('c2',)]
```

c1は7番の顧客に1件だけ残り、下書き一覧はc2だけです。同じ通知で顧客が変わったときも上書きしません。元の音声をもう一度処理して要約を改善するときには、上書きとは別に訂正の履歴を設けます。

## 送信直前に照合し直す理由

実装では通話中の下書きと終了後の確定を分け、削除処理に失敗しても確定済みの下書きを表示しない経路を確認しました。実通話での受入は別工程です。

本番では画面から渡された候補を信用せず、サーバー側で組織、閲覧範囲、現在の顧客候補を再取得して同じ取引で判定します。組織ごとに通話IDが重なるなら、主キーと照合条件の両方に組織IDを入れます。

## 参考資料

- [SQLiteのUPSERT](https://www.sqlite.org/lang_upsert.html)
- [SQLiteのトランザクション](https://www.sqlite.org/lang_transaction.html)
- [AIに任せる判断の範囲](/insights/ai-reply-capability-guardrails/)
