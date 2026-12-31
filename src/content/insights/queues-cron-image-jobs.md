---
title: "Cloudflare QueuesとCronで画像生成を予約する。最後の投票から誰も来ない場合の設計"
description: "投票のたびに起動するだけでは期限を過ぎても動かない画像生成を、定期判定とキューで進めます。同時起動の重複もテストします。"
date: "2026-12-31T11:30:00+09:00"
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

投票で生成対象を選ぶWorkerを作る人が、時刻での起動と重複配信に耐える実行権の取得を組み合わせます。

確認日　2026年12月21日

## 投票とCronが同時に条件を満たすとき

通常の必要票数を架空の5票とし、24時間後に5票、または168時間後に1票で生成できるようにします。起動元をジョブのキーに含めると、投票とCronが別々の生成を依頼してしまいます。

Python 3.13 で、次のコードを `example.py` に保存し、`python example.py` を実行します。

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

仕様の確認には[Cloudflare Queuesの配信保証](https://developers.cloudflare.com/queues/reference/delivery-guarantees/)を使います。

## キューに渡した後の空白を埋める

台帳への登録とキュー送信の間にも停止できます。未送信の行を定期的に拾えるようにし、Queueには候補と世代を渡します。配信の重複は受け手の条件付き更新で吸収します。

サンプルでは running のまま落ちると再開できません。実運用では処理開始時刻と外部の依頼IDも記録し、一定時間後に生成先へ照会します。画像が完成しているのに再度料金の発生する依頼を出すのを避けるためです。

[Cloudflare Queuesの再試行](https://developers.cloudflare.com/queues/configuration/batching-retries/)も参照してください。

## 送信成功の記録前にWorkerが落ちるケースを作る

WranglerでD1にDB、QueuesのproducerにJOBSというbindingを付け、同じキューのconsumerを登録します。triggers.cronsには例えば ["*/5 * * * *"] を設定します。下の配列がキューの代役で、dueは公開から7日後を表す秒です。

[Cron Triggersの設定](https://developers.cloudflare.com/workers/configuration/cron-triggers/)、[Queuesの送信側と受信側](https://developers.cloudflare.com/queues/get-started/)で、利用する機能の仕様を確認できます。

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
    "CREATE TABLE job(id TEXT,gen INTEGER,due INTEGER,state TEXT,PRIMARY KEY(id,gen))",
  ).run();
  await sql("INSERT INTO job VALUES('A',2,10,'ready')").run();
  const queue = [];
  async function scan(now, send, crash = false) {
    const { results } = await sql(
      "SELECT id,gen FROM job WHERE due<=? AND state='ready' LIMIT 20",
    )
      .bind(now)
      .all();
    for (const j of results) {
      await send(j);
      if (crash) return;
      await sql(
        "UPDATE job SET state='queued' WHERE id=? AND gen=? AND state='ready'",
      )
        .bind(j.id, j.gen)
        .run();
    }
  }
  async function claim(j) {
    const r = await sql(
      "UPDATE job SET state='running' WHERE id=? AND gen=? AND state IN ('ready','queued')",
    )
      .bind(j.id, j.gen)
      .run();
    return r.meta.changes;
  }
  const send = (j) => queue.push(j);
  await scan(9, send);
  assert.equal(queue.length, 0);
  await scan(10, send, true);
  await scan(11, send);
  const wins = await Promise.all(queue.map(claim));
  assert.equal(
    wins.reduce((a, b) => a + b),
    1,
  );
  console.log("messages", queue.length, "claims", wins.filter(Boolean).length);
} finally {
  await mf.dispose();
}
```

検証結果

```text
messages 2 claims 1
```

この2件は配列に入れた模擬メッセージです。`Promise.all` で2件の取得処理を並行して開始し、条件付き更新に成功したのは1件でした。実際のQueuesの配送順や再配信までの時間は測っていません。試しに `scan(10, send, true)` の第3引数を `false` にすると、送信済みの記録が残るので、次の巡回では再送されません。

scheduledからscan(Math.floor(event.scheduledTime/1000), j => env.JOBS.send(j))を呼びます。queueでは各message.bodyでclaimし、1行変わった処理だけ生成へ進みます。先に配信されてもreadyから取得でき、後続のqueued更新で巻き戻りません。世代交代時には旧世代の待機行を取り消します。生成依頼に同じidとgenを渡し、応答不明なら照会待ちとして残してください。
