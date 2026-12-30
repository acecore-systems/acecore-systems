---
title: "Discord Botの巡回が止まったら、どのメッセージから読み直す？"
description: "巡回中に止まっても投稿を取りこぼさないように、メッセージ保存と取得位置を同時に更新し、返信結果が不明な場合を切り分けます。"
date: "2026-12-30T11:30:00+09:00"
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

Discordの履歴を保存するBotの開発者が、停止中に複数ページの投稿が増えても間を飛ばさない巡回処理を作ります。

確認日　2026年12月21日

## 返信する前に、再開できる場所を作る

取得済みの内容をローカルに保存できたところで進捗を進めます。返信は別の処理が引き取ります。ここではチャンネルを一つに限定し、連番を架空のメッセージIDにします。

Python 3.13 で、次のコードを `example.py` に保存し、`python example.py` を実行します。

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

仕様の確認には[Discord APIのリクエスト制限](https://docs.discord.com/developers/topics/rate-limits)を使います。

## 取得と送信で再試行を変える

運用中のBotでは返信をさかのぼるGETが重なり、429で巡回が約10分止まりました。参照回数を減らし、GETでは指定された時間を待って再試行するよう変更しました。返信の送信後に応答が途切れた場合は、すでに投稿されている可能性があります。送信前に処理中の印を残し、再起動時にはその印と送信履歴を照合します。

実際のIDは連番ではありません。チャンネルごとに取得位置を持ち、途中のページを飛ばさず、取得したIDをそのまま保存してください。

[SQLiteのトランザクション](https://www.sqlite.org/lang_transaction.html)も参照してください。

## 最新ページから過去へ戻り、前回の境界に届いてから確定する

GET /channels/{channel.id}/messages を最初はbeforeなしで呼び、次からページ内の最小IDをbeforeに指定します。テストでは1ページを2件に縮めています。IDは通信時には文字列で保持し、比較時だけPythonの整数にします。

[urllib.requestでのHTTP通信](https://docs.python.org/ja/3/library/urllib.request.html)で、利用する機能の仕様を確認できます。

空の作業フォルダで次のコードを `lab.py` に保存し、Python 3.13 で `python lab.py` を実行します。

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE inbox(ch TEXT,id TEXT,PRIMARY KEY(ch,id));
CREATE TABLE cursor(ch TEXT PRIMARY KEY,last TEXT);
INSERT INTO cursor VALUES('a','10');
""")
def page(before):
    return [str(n) for n in (91,73,41,25,10,2) if before is None or n<before][:2]
def poll(ch,fail=False):
    last = int(db.execute("SELECT last FROM cursor WHERE ch=?",(ch,)).fetchone()[0])
    before = None
    high = last
    while ids := page(before):
        low = min(map(int,ids))
        if before is not None and low >= before: raise ValueError("cursor")
        high = max(high,*map(int,ids))
        with db:
            db.executemany("INSERT OR IGNORE INTO inbox VALUES(?,?)",
                           [(ch,i) for i in ids if int(i)>last])
        if fail: return
        if low <= last: break
        before = low
    with db:
        db.execute("UPDATE cursor SET last=? WHERE ch=?",(str(high),ch))
poll("a",True)
assert db.execute("SELECT last FROM cursor").fetchone()[0]=="10"
poll("a")
ids = sorted(int(i) for i, in db.execute("SELECT id FROM inbox"))
assert ids == [25,41,73,91]
print(ids)
```

検証結果

```text
[25, 41, 73, 91]
```

1ページで停止しても前回位置は10です。91を先に保存してしまうと25と41を飛ばします。実際にはチャンネルごとに巡回を一つに絞り、途中の429や権限エラーを空の配列に変換しないでください。返信は巡回成功後、確定した範囲を古い順に処理します。削除済み投稿をこの方法で復元することはできません。

関連記事　[返信文の判定](/insights/ai-reply-capability-guardrails/)
