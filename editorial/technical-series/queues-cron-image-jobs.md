---
title: "Cloudflare QueuesとCronで画像生成を予約する。最後の投票から誰も来ない場合の設計"
description: "投票のたびに起動するだけでは期限を過ぎても動かない画像生成を、定期判定とキューで進めます。同時起動の重複もテストします。"
date: "{{PUBLISH_DATE}}"
author: gui
image: /images/insights/covers/astro-ai-contact-chat-cover-v2.webp
tags: ["Cloudflare Queues", "Cron", "画像生成"]
processFigure:
  eyebrow: 構成図
  title: "時刻と投票からの生成経路"
  steps:
    - title: "投票・時刻の到来"
      description: "同じ判定関数を呼ぶ"
      icon: i-lucide-inbox
    - title: "生成台帳"
      description: "候補と世代で一意にする"
      icon: i-lucide-settings
    - title: "Queueの購読側"
      description: "完了済みなら終了"
      icon: i-lucide-check
---

投票を受け付けるたびに「公開から1週間たったか」を調べても、6日目に最後の1票が入れば、その後は誰も判定してくれません。経過時間で条件が変わる処理には、時計からの起動も必要です。

## 投票とCronが同時に条件を満たすとき

通常の必要票数を架空の5票とし、24時間後に5票、または168時間後に1票で生成できるようにします。起動元をジョブのキーに含めると、投票とCronが別々の生成を依頼してしまいます。

Python 3.13 での実行例です。

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE job(candidate, generation, state, PRIMARY KEY(candidate,generation))")
def schedule(age, votes):
    if not ((age >= 24 and votes >= 5) or (age >= 168 and votes >= 1)):
        return 0
    return db.execute("INSERT OR IGNORE INTO job VALUES('a',2,'ready')").rowcount
print([schedule(h,v) for h,v in [(144,1),(168,0),(168,1),(168,2)]])
def claim():
    return db.execute("""UPDATE job SET state='running'
        WHERE candidate='a' AND generation=2 AND state='ready'""").rowcount
assert [claim(),claim()] == [1,0]
print(db.execute("SELECT * FROM job").fetchall())
```

実行結果

```text
[0, 0, 1, 0]
[('a', 2, 'running')]
```

時計だけを進めても有効票ゼロでは動きません。1票あれば1件を登録し、同じ世代の2回目は0件です。実運用の切り替え時には44枚の生成と公開を確認し、この処理で重複生成はありませんでした。

## キューに渡した後の空白を埋める

台帳への登録とキュー送信の間にも停止できます。未送信の行を定期的に拾えるようにし、Queueには候補と世代を渡します。配信の重複は受け手の条件付き更新で吸収します。

サンプルでは running のまま落ちると再開できません。実運用では処理開始時刻と外部の依頼IDも記録し、一定時間後に生成先へ照会します。画像が完成しているのに再度料金の発生する依頼を出すのを避けるためです。

## 参考資料

- [Cloudflare Queuesの配信保証](https://developers.cloudflare.com/queues/reference/delivery-guarantees/)
- [Cloudflare Queuesの再試行](https://developers.cloudflare.com/queues/configuration/batching-retries/)
- [モデルによる判定処理](/insights/openai-decisions-api-adoption/)
