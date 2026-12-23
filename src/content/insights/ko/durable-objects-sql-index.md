---
title: Durable Objects의 SQL이 과도하게 읽을 때, 상품별 최신 이력을 인덱스로 조회하기
description: SQLite 검색 계획을 인덱스 추가 전후로 비교합니다. 477상품의 합성 데이터로 읽기가 줄어든 이유와, Durable Objects에서 측정할 부분을 설명합니다.
date: "2026-12-23T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-performance-tuning-cover-v2.webp
tags:
  - Cloudflare
  - SQLite
  - Durable Objects
processFigure:
  eyebrow: 구성도
  title: 상품별 동기 판정
  steps:
    - title: 동기 처리
      description: 상품 ID 하나 전달
      icon: i-lucide-inbox
    - title: 이력 테이블
      description: 상품 ID와 일련번호로 검색
      icon: i-lucide-settings
    - title: 전송 판정
      description: 최신 확정본 비교
      icon: i-lucide-check
---

매분 실행되는 상품 동기화를 477개 상품의 합성 데이터로 재현해 보니 이력 검색 시 읽기량이 천만 행을 초과했습니다. 상품마다 "마지막으로 전송한 버전이 무엇인지" 조회할 때마다 계속 늘어나는 확정 이력을 다시 읽고 있었기 때문입니다.

상품별 동기화를 SQLite 백엔드의 Durable Objects로 실행 중인 개발자를 위한 글입니다. 로컬 객체에 같은 조회를 2회 실행해 반환값을 바꾸지 않고 읽은 행 수를 줄일 수 있는지 판단합니다.

확인일　2026년 12월 21일

## LIMIT 1로도 탐색하는 행은 줄어들지 않습니다

상품별로 일련번호가 늘어나는 원장을 생각해 봅시다. 원하는 것은 특정 상품의 최대 일련번호에 연결된 값입니다. 검색 조건의 맨 앞에 상품 ID를 두고, 그다음에 정렬 키를 배치합니다. 먼저 로컬에서 반환되는 값과 검색 계획을 각각 확인해 봅시다.

Python 3.13으로 다음 코드를 `example.py`에 저장하고, `python example.py`를 실행합니다.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE log(item INTEGER, rev INTEGER, value TEXT)")
db.executemany("INSERT INTO log VALUES(?,?,?)",
               [(i, n, f"{i}-{n}") for n in range(40) for i in range(477)])
q = "SELECT value FROM log WHERE item=? ORDER BY rev DESC LIMIT 1"
def read():
    plan = db.execute("EXPLAIN QUERY PLAN " + q, (42,))
    print([row[3] for row in plan])
    return db.execute(q, (42,)).fetchone()
before = read()
db.execute("CREATE UNIQUE INDEX latest ON log(item, rev DESC)")
assert read() == before == ("42-39",)
assert db.execute(q, (999,)).fetchone() is None
print(before[0])
```

실행 결과

```text
['SCAN log', 'USE TEMP B-TREE FOR ORDER BY']
['SEARCH log USING INDEX latest (item=?)']
42-39
```

첫 번째 계획에는 SCAN이, 생성 후에는 SEARCH와 인덱스명이 표시됩니다. 두 경우 모두 답은 42-39입니다. 계획의 표시명은 SQLite 버전에 따라 달라지므로, 여기서는 값만 자동 판정합니다.

사양 확인에는 [SQLite의 검색 계획](https://www.sqlite.org/eqp.html)을 사용합니다.

## Durable Objects로 가져오기 전에

SQLite 백엔드 객체에서는 동일한 SELECT를 ctx.storage.sql.exec에 전달하고 커서의 rowsRead를 기록합니다. 최초 시작 시의 인덱스 생성과 평상시의 읽기는 분리하여 측정합니다. 상품별로 처리를 반복하는 경우에는 1회분을 합산해 주세요.

다음은 통합용 발췌본입니다. 위의 실행 결과에는 포함되지 않습니다.

```javascript
// SQLite バックエンドの Durable Object 内で、上と同じ表を使う例
const cursor = ctx.storage.sql.exec(
  "SELECT value FROM log WHERE item=? ORDER BY rev DESC LIMIT 1",
  itemId,
);
const row = cursor.toArray()[0];
console.log({ rowsRead: cursor.rowsRead, found: Boolean(row) });
```

별도로, Workerd에서 477상품의 동기화를 재현한 시험에서는 이력 조회가 10,011,276행에서 43,880행으로 줄었습니다. 약 99.56%는 이 조회에 대한 수치입니다. 위의 작은 원장은 검색 계획을 관찰하기 위한 예제로, 청구 금액이나 프로덕션 전체의 절감률을 나타내는 것은 아닙니다.

기존 원장에서 동일한 일련번호가 중복되어 있으면 고유 인덱스 생성이 실패합니다. 시간만 있는 원장이라면 동일 시각의 순서를 결정하는 ID를 먼저 선택해 주세요.

[Durable Objects의 SQLite 스토리지 API](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)도 참조해 주세요.

## 실제 Durable Object에서 행 수를 측정하기

이제 객체를 하나 만들어 동일한 인스턴스에서 인덱스 생성 전후를 측정합니다. 로컬 전용으로 매번 빈 영역에서 시작합니다. 상품 ID와 일련번호 쌍을 고유하게 만들려므로, 마이그레이션 전에 중복이 없는지 GROUP BY item, rev HAVING COUNT(*) > 1으로 확인해 주세요.

[Durable Objects 만들기](https://developers.cloudflare.com/durable-objects/get-started/)에서 사용하는 기능의 사양을 확인할 수 있습니다.

빈 폴더에서 `npm init -y`, `npm install --save-exact miniflare@4.20260722.0`을 순서대로 실행합니다. Node.js 24으로 다음 코드를 `lab.mjs`에 저장하고, `node lab.mjs`로 로컬 환경을 시작합니다. Cloudflare에 배포할 필요는 없습니다.

```javascript
import { Miniflare } from "miniflare";
import assert from "node:assert/strict";
const mf = new Miniflare({
  modules: true,
  compatibilityDate: "2025-06-01",
  durableObjects: { LOG: { className: "Log", useSQLite: true } },
  script: `
    export class Log {
      constructor(ctx) { this.sql = ctx.storage.sql; }
      async fetch() {
        const sql = this.sql;
        sql.exec("CREATE TABLE IF NOT EXISTS log(item INTEGER,rev INTEGER)");
        if (!sql.exec("SELECT 1 FROM log LIMIT 1").toArray().length) {
          for (let i=0;i<1000;i++)
            sql.exec("INSERT INTO log VALUES (?,?)",i%50,Math.floor(i/50));
        }
        function measure() {
          const c = sql.exec("SELECT rev FROM log WHERE item=? ORDER BY rev DESC LIMIT 1", 7);
          const rev = c.toArray()[0].rev;
          return {rev,read:c.rowsRead};
        }
        const before = measure();
        sql.exec("CREATE UNIQUE INDEX IF NOT EXISTS latest ON log(item,rev DESC)");
        return Response.json([before,measure()]);
      }
    }
    export default {fetch(req,env) {
      return env.LOG.get(env.LOG.idFromName("trial")).fetch(req);
    }}`,
});
try {
  const [a, b] = await (await mf.dispatchFetch("https://local.test/")).json();
  assert.equal(a.rev, 19);
  assert.equal(b.rev, a.rev);
  assert.ok(b.read < a.read);
  console.log(a.rev, a.read, b.read);
} finally {
  await mf.dispose();
}
```

검증 결과

```text
19 1020 1
```

출력은 최신 일련번호, 인덱스 없는 경우의 행 수, 인덱스 있는 경우의 행 수입니다. 두 번째로 같은 객체를 사용하면 이미 인덱스가 있어 개선 폭을 비교할 수 없습니다. 측정용 프로세스를 종료하고 다시 만듭니다. 프로덕션에서는 테이블 생성과 초기 데이터 투입을 요청 처리에서 제외하고, 먼저 하나의 객체에서 쓰기 시간과 읽기를 모두 비교합니다.

관련 기사　[검색 데이터 동기화](/insights/cloudflare-vectorize-safe-implementation/)
