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

通話終了イベントをCRMへ連携する人が、組織をまたぐ同じ番号と確定直前の候補追加を扱います。

確認日　2026年12月21日

## 完了通知は複数回来るものとして試す

通話IDを一意にし、候補が一人のときだけ登録します。下書きの削除が遅れても、確定済みの通話を下書き一覧から除くようにします。ここでは一つの組織の架空データに限定します。

Python 3.13 で、次のコードを `example.py` に保存し、`python example.py` を実行します。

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

仕様の確認には[SQLiteのUPSERT](https://www.sqlite.org/lang_upsert.html)を使います。

## 送信直前に照合し直す理由

実装では通話中の下書きと終了後の確定を分け、削除処理に失敗しても確定済みの下書きを表示しない経路を確認しました。実通話での受入は別工程です。

本番では画面から渡された候補を信用せず、サーバー側で組織、閲覧範囲、現在の顧客候補を再取得して同じ取引で判定します。組織ごとに通話IDが重なるなら、主キーと照合条件の両方に組織IDを入れます。

[SQLiteのトランザクション](https://www.sqlite.org/lang_transaction.html)も参照してください。

## 候補数の確認と確定を一つのSQLにする

通話側で確認した組織IDを使い、候補がちょうど1人のときだけ登録します。自動連携に同意した顧客だけを載せる対応表を想定しています。録音や要約はサンプルに入れません。

[PostgreSQLのトランザクション分離](https://www.postgresql.org/docs/current/transaction-iso.html)で、利用する機能の仕様を確認できます。

空の作業フォルダで次のコードを `lab.py` に保存し、Python 3.13 で `python lab.py` を実行します。

```python
import sqlite3
db=sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE contact(org INT,phone TEXT,id INT,PRIMARY KEY(org,phone,id));
CREATE TABLE calls(org INT,call TEXT,phone TEXT,PRIMARY KEY(org,call));
CREATE TABLE note(org INT,call TEXT,customer INT,PRIMARY KEY(org,call));
INSERT INTO contact VALUES(1,'00',7),(2,'00',8);
INSERT INTO calls VALUES(1,'a','00'),(1,'b','00'),(2,'a','00');
""")
def save(org,key):
    with db:
        return db.execute("""
        INSERT INTO note
        SELECT c.org,c.call,min(p.id) FROM calls c
        JOIN contact p ON p.org=c.org AND p.phone=c.phone
        WHERE c.org=? AND c.call=?
        GROUP BY c.org,c.call HAVING count(*)=1
        ON CONFLICT(org,call) DO NOTHING""",(org,key)).rowcount
assert save(1,"a")==1 and save(1,"a")==0
db.execute("INSERT INTO contact VALUES(1,'00',9)")
assert save(1,"b")==0 and save(2,"a")==1
print(db.execute("SELECT * FROM note ORDER BY org").fetchall())
```

検証結果

```text
[(1, 'a', 7), (2, 'a', 8)]
```

minは1件に絞った後の値を返します。HAVINGを外すと小さいIDを勝手に選んでしまいます。追加0件なら同じ組織と通話IDでnoteを再取得し、既存なら完了、なければ手動確認に振り分けます。確認画面で担当者が選んだときにも権限と候補を再照合し、選択者と理由を記録します。

関連記事　[AIに任せる判断の範囲](/insights/ai-reply-capability-guardrails/)
