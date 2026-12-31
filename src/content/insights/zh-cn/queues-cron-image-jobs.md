---
title: 使用 Cloudflare Queues 与 Cron 预约图像生成：应对最后一票之后再无人到来的设计
description: 仅靠每次投票时启动，即使超过期限也不会运行的图像生成，将通过定期判定与队列来推进。还会测试同时启动时的重复情况。
date: "2026-12-31T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-ai-contact-chat-cover-v2.webp
tags:
  - Cloudflare Queues
  - Cron
  - 图像生成
processFigure:
  eyebrow: 结构图
  title: 时刻与投票的生成路径
  steps:
    - title: 投票与时刻的到达
      description: 调用相同的判定函数
      icon: i-lucide-inbox
    - title: 生成台账
      description: 按候选对象与世代保证唯一性
      icon: i-lucide-settings
    - title: Queue 的订阅端
      description: 若已完成则结束
      icon: i-lucide-check
---

即使每次接受投票时都检查“公开后是否已过去1周”，如果在第6天才收到最后一张1票，之后就再也不会有人来进行判定了。对于条件会随经过时间而变化的处理，还需要由时钟来触发。

制作通过投票选择生成对象的 Worker 时，需要结合定时触发与可承受重复投递的执行权获取机制。

核查日期　2026年12月21日

## 当投票与 Cron 同时满足条件时

假设通常所需票数为5票，并将其设计为在24小时后达到5票、或在168小时后达到1票即可生成。如果将触发来源纳入任务键中，投票与 Cron 便会分别发出生成请求。

在 Python 3.13 中，将以下代码保存到 `example.py`，然后运行 `python example.py`。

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

执行结果

```text
[0, 0, 1, 0]
[('a', 2, 'running')]
```

即使只推进时钟，在有效票数为零时也不会运行。只要有1票，就会注册1件，同一世代的第2次则为0件。切换到实际运行环境时，我们确认了44张图像的生成与发布，该处理未产生重复生成。

有关规格确认，请使用[Cloudflare Queues 的投递保证](https://developers.cloudflare.com/queues/reference/delivery-guarantees/)。

## 填补交付队列后的空白

在写入台账与发送到队列之间也可能发生停止。请确保能够定期捞取未发送的行，并向 Queue 传递候选对象与世代。投递重复由接收方的条件更新来吸收。

示例中，如果在 running 状态下失败，便无法重新开始。实际运行时，还应记录处理开始时间与外部请求 ID，并在一定时间后向生成方查询，以避免在图像已经生成的情况下再次发出会产生费用的请求。

也请参阅 [Cloudflare Queues 的重试](https://developers.cloudflare.com/queues/configuration/batching-retries/)。

## 构造 Worker 在记录发送成功前崩溃的场景

在 Wrangler 中为 D1 添加数据库，为 Queues 的生产者添加名为 JOBS 的 binding，并注册同一队列的消费者。在 triggers.crons 中例如设置 ["*/5 * * * *"]。下方的数组代替队列，due 表示公开后 7 天的秒数。

通过 [Cron Triggers 的配置](https://developers.cloudflare.com/workers/configuration/cron-triggers/)与[Queues 的发送端和接收端](https://developers.cloudflare.com/queues/get-started/)，可以确认所使用功能的规格。

在空文件夹中依次执行 `npm init -y`、`npm install --save-exact miniflare@4.20260722.0`。在 Node.js 24 中，将以下代码保存到 `lab.mjs`，并通过 `node lab.mjs` 启动本地环境。无需部署到 Cloudflare。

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

验证结果

```text
messages 2 claims 1
```

这2条是放入数组的模拟消息。通过 `Promise.all` 并行启动2条的获取处理，条件更新成功的只有1条。我们未测量实际 Queues 的投递顺序或重新投递所需的时间。尝试将 `scan(10, send, true)` 的第3个参数设为 `false` 时，会留下已发送的记录，因此下一次巡回不会再次发送。

从 scheduled 调用 scan(Math.floor(event.scheduledTime/1000), j => env.JOBS.send(j))。在 queue 中，通过各 message.body 执行 claim，只有实际更改了1行的处理才会进入生成。即使消息先被投递，也能从 ready 获取，且不会被后续的 queued 更新回滚。世代交替时，请取消旧世代的待处理行。向生成请求传递相同的 id 与 gen；如果回复情况不明，请保留为等待查询的状态。
