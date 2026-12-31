---
title: Cloudflare Queues와 Cron으로 이미지 생성 예약하기. 마지막 투표 이후에 아무도 찾아오지 않는 경우의 설계
description: 투표할 때마다 기동하는 것만으로는 기한이 지나도 동작하지 않는 이미지 생성을 주기적 판정과 큐를 이용해 진행합니다. 동시 기동으로 인한 중복도 테스트합니다.
date: "2026-12-31T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-ai-contact-chat-cover-v2.webp
tags:
  - Cloudflare Queues
  - Cron
  - 이미지 생성
processFigure:
  eyebrow: 구성도
  title: 시간과 투표에서 시작되는 생성 경로
  steps:
    - title: 투표·시간 도래
      description: 동일한 판정 함수를 호출합니다
      icon: i-lucide-inbox
    - title: 생성 장부
      description: 후보와 세대로 고유하게 지정합니다
      icon: i-lucide-settings
    - title: Queue의 구독 측
      description: 완료된 경우 종료합니다
      icon: i-lucide-check
---

투표를 받을 때마다 “공개 후 1주가 지났는지”를 확인해도, 6일째에 마지막 1표가 들어오면 이후에는 아무도 판단해 주지 않습니다. 경과 시간에 따라 조건이 달라지는 처리에는 시계로부터의 기동도 필요합니다.

투표로 생성 대상을 선택하는 Worker를 만드는 사람은 시간 기반 기동과 중복 전달을 견뎌 낼 수 있는 실행 권한 획득을 조합합니다.

확인일 2026년 12월 21일

## 투표와 Cron이 동시에 조건을 충족할 때

일반적인 필요 투표수는 가상의 5표로 설정하고, 24시간 후에는 5표, 또는 168시간 후에는 1표로 생성할 수 있도록 합니다. 기동 출처를 작업 키에 포함하면 투표와 Cron이 서로 다른 생성을 요청하게 됩니다.

Python 3.13에서 다음 코드를 `example.py`에 저장하고, `python example.py`를 실행합니다.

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

실행 결과

```text
[0, 0, 1, 0]
[('a', 2, 'running')]
```

시계만 진행해도 유효 투표가 없으면 동작하지 않습니다. 1표가 있으면 1건을 등록하고, 같은 세대의 2회차는 0건입니다. 실제 운영으로 전환할 때는 44장의 생성과 공개를 확인했으며, 이 처리로 인해 중복 생성은 없었습니다.

사양 확인에는 [Cloudflare Queues의 전달 보장](https://developers.cloudflare.com/queues/reference/delivery-guarantees/)을 사용합니다.

## 큐에 전달한 이후의 공백 메우기

장부에 등록하는 것과 큐로 전송하는 사이에도 중단될 수 있습니다. 미전송 행을 주기적으로 가져올 수 있도록 하고, Queue에는 후보와 세대를 전달합니다. 전달 중복은 수신 측의 조건부 업데이트로 흡수합니다.

샘플에서는 running인 채로 중단되면 재개할 수 없습니다. 실제 운영에서는 처리 시작 시각과 외부 요청 ID도 기록하고, 일정 시간 후에 생성처에 조회합니다. 이미지가 이미 완성되어 있는데 요금이 다시 발생하는 요청을 보내지 않기 위해서입니다.

[Cloudflare Queues의 재시도](https://developers.cloudflare.com/queues/configuration/batching-retries/)도 참조하세요.

## 전송 성공을 기록하기 전에 Worker가 중단되는 케이스 만들기

Wrangler에서 D1에 DB를, Queues의 producer에 JOBS라는 바인딩을 설정하고, 동일한 큐의 consumer를 등록합니다. triggers.crons에는 예를 들어 ["*/5 * * * *"]를 설정합니다. 아래 배열은 큐를 대신하는 역할을 하며, due는 공개 후 7일이 되는 시점을 초 단위로 나타낸 값입니다.

[Cron Triggers 설정](https://developers.cloudflare.com/workers/configuration/cron-triggers/), [Queues의 전송 측과 수신 측](https://developers.cloudflare.com/queues/get-started/)에서 사용할 기능의 사양을 확인할 수 있습니다.

빈 폴더에서 `npm init -y`와 `npm install --save-exact miniflare@4.20260722.0`을 순서대로 실행합니다. Node.js 24에서 다음 코드를 `lab.mjs`에 저장하고, `node lab.mjs`로 로컬 환경을 시작합니다. Cloudflare에 배포할 필요는 없습니다.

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

검증 결과

```text
messages 2 claims 1
```

이 2건은 배열에 넣은 모의 메시지입니다. `Promise.all`로 2건의 가져오기 처리를 병렬로 시작했으며, 조건부 업데이트에 성공한 것은 1건이었습니다. 실제 Queues의 전달 순서나 재전달까지의 시간은 측정하지 않았습니다. 시험 삼아 `scan(10, send, true)`의 제3인수를 `false`로 변경하면 전송 완료 기록이 남아 있으므로, 다음 순회에서는 재전송되지 않습니다.

scheduled에서 scan(Math.floor(event.scheduledTime/1000), j => env.JOBS.send(j))을 호출합니다. queue에서는 각 message.body로 claim하고, 1행이 변경된 처리만 생성으로 진행됩니다. 먼저 전달되어도 ready에서 가져올 수 있으며, 후속 queued 업데이트로 되돌아가지 않습니다. 세대 교체 시에는 이전 세대의 대기 행을 취소합니다. 생성 요청에는 동일한 id와 gen을 전달하고, 응답을 알 수 없는 경우에는 조회 대기 상태로 남겨 두세요.
