---
title: "Discord Botの巡回が止まったら、どのメッセージから読み直す？"
description: "巡回中に止まっても投稿を取りこぼさないように、メッセージ保存と取得位置を同時に更新し、返信結果が不明な場合を切り分けます。"
date: "{{PUBLISH_DATE}}"
author: gui
image: /images/insights/covers/ai-chat-markdown-link-safety-cover-v2.webp
tags: ["Discord", "Bot", "SQLite"]
processFigure:
  eyebrow: 構成図
  title: "巡回位置と返信の管理"
  steps:
    - title: "巡回処理"
      description: "古い順に取得"
      icon: i-lucide-inbox
    - title: "受信箱と進捗"
      description: "同じ取引で保存"
      icon: i-lucide-settings
    - title: "返信処理"
      description: "送達が不明なら照合"
      icon: i-lucide-check
---

Botが3件の投稿をまとめて取得し、2件目で止まりました。最後に見た3件目のIDから再開すると、2件目も3件目も処理されません。どこまでを「読んだ」と呼ぶか決めましょう。

## 返信する前に、再開できる場所を作る

取得済みの内容をローカルに保存できたところで進捗を進めます。返信は別の処理が引き取ります。ここではチャンネルを一つに限定し、連番を架空のメッセージIDにします。

Python 3.13 での実行例です。

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE inbox(id INTEGER PRIMARY KEY, body TEXT, state TEXT);
CREATE TABLE cursor(last INTEGER);
INSERT INTO cursor VALUES(0);
""")
def poll(fail):
    last, = db.execute("SELECT last FROM cursor").fetchone()
    for i in range(last+1, 4):
        with db:
            db.execute("INSERT INTO inbox VALUES(?,?,'new')",(i,str(i)))
            if i == fail:
                raise InterruptedError
            db.execute("UPDATE cursor SET last=?", (i,))
try:
    poll(2)
except InterruptedError:
    print("resume after", db.execute("SELECT last FROM cursor").fetchone()[0])
poll(None)
db.execute("UPDATE inbox SET state='unknown' WHERE id=2")
poll(None)
queued = db.execute("SELECT id FROM inbox WHERE state='new' ORDER BY id").fetchall()
assert queued == [(1,), (3,)]
print("send", queued)
```

実行結果

```text
resume after 1
send [(1,), (3,)]
```

2件目の保存中に止まると、受信箱への挿入も進捗も取り消されます。読み直した後、送信結果が不明な2件目を自動返信から外すと、残るのは1と3です。順序が重要な会話なら3も保留します。

## 取得と送信で再試行を変える

運用中のBotでは返信をさかのぼるGETが重なり、429で巡回が約10分止まりました。参照回数を減らし、GETでは指定された時間を待って再試行するよう変更しました。返信の送信後に応答が途切れた場合は、すでに投稿されている可能性があります。送信前に処理中の印を残し、再起動時にはその印と送信履歴を照合します。

実際のIDは連番ではありません。チャンネルごとに取得位置を持ち、途中のページを飛ばさず、取得したIDをそのまま保存してください。

## 参考資料

- [Discord APIのリクエスト制限](https://docs.discord.com/developers/topics/rate-limits)
- [SQLiteのトランザクション](https://www.sqlite.org/lang_transaction.html)
- [返信文の判定](/insights/ai-reply-capability-guardrails/)
