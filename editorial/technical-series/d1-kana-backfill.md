---
title: "ふりがな検索を後付けする。Cloudflare D1で手入力を残す分割更新"
description: "読み仮名を検索用に追加するときの分割更新を1,001件で検証。辞書による補完と担当者が直した読みを両立させる方法を紹介します。"
date: "{{PUBLISH_DATE}}"
author: gui
image: /images/insights/covers/profile-import-draft-boundaries-cover-v1.webp
tags: ["Cloudflare D1", "日本語検索", "データ移行"]
processFigure:
  eyebrow: 構成図
  title: "手入力を守る補完処理"
  steps:
    - title: "登録・改名"
      description: "名前の変更を検知"
      icon: i-lucide-inbox
    - title: "辞書と補完ジョブ"
      description: "未処理の名前だけ読む"
      icon: i-lucide-settings
    - title: "検索用の読み"
      description: "手入力を優先する"
      icon: i-lucide-check
---

取引先の「東」を「あずま」と訂正した翌朝、自動補完で「ひがし」に戻ったら困ります。既存の名簿に読みを追加するときは、読みを誰が決めたかも保存しておきます。

## 辞書を引く前後に名前が変わる

自動で補った時点の名前を based_on に保存します。自動処理の途中で担当者が修正する場合に備え、書き込み時にも手動フラグと元の名前を確認します。

Python 3.13 での実行例です。

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE person(id INTEGER PRIMARY KEY,name,kana,based_on,manual)")
db.executemany("INSERT INTO person VALUES(?,?,NULL,NULL,0)",
               [(n, "東") for n in range(1001)])
def fill():
    rows = db.execute("""SELECT id,name FROM person WHERE manual=0
        AND based_on IS NOT name ORDER BY id LIMIT 1000""").fetchall()
    for key, name in rows:
        kana = {"東":"ひがし", "西":"にし"}.get(name)
        db.execute("""UPDATE person SET kana=?,based_on=?
            WHERE id=? AND name=? AND manual=0""", (kana,name,key,name))
    return len(rows)
print(fill(), fill(), fill())
db.execute("UPDATE person SET manual=1,kana='あずま' WHERE id=0")
db.execute("UPDATE person SET name='西' WHERE id=1")
assert fill() == 1
print(db.execute("SELECT kana FROM person ORDER BY id LIMIT 2").fetchall())
```

実行結果

```text
1000 1 0
[('あずま',), ('にし',)]
```

最初の3回は1,000件、1件、0件。改名後は1件だけ再処理し、手修正は「あずま」のままです。辞書にない名前も処理済みにするため、未登録の読みは別の一覧で確認します。辞書を更新したら辞書の版も条件に加えます。

## 本番で一度に何件処理するか

検証用D1では顧客と会社を各1,001件用意し、Cronの2回で補完できました。例の1,000件は境界を試す値です。実装では行ごとに通信せず、書き込みを小分けにまとめて実行時間を測ります。最後に検索欄で手入力と自動入力の両方を引き、未処理件数も確認します。

## 参考資料

- [D1のクエリとバッチ実行](https://developers.cloudflare.com/d1/worker-api/d1-database/)
- [D1の索引設計](https://developers.cloudflare.com/d1/best-practices/use-indexes/)
- [手入力を残すデータ取り込み](/insights/profile-import-draft-boundaries/)
