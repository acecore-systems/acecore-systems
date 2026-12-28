---
title: Vectorize 검색에 오래된 기사를 표시하지 않기. D1 공개 버전과 대조하는 방법
description: Vectorize 후보를 D1 공개 원장과 대조하여 철회한 기사나 개정 전 발췌문을 제외하는 방법을 작은 데이터로 테스트합니다.
date: "2026-12-28T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-cloudflare-site-architecture-cover-v2.webp
tags:
  - Vectorize
  - Cloudflare D1
  - 사이트 내 검색
processFigure:
  eyebrow: 구성도
  title: 검색 후보에서 공개 결과로
  steps:
    - title: 인덱스
      description: 버전이 포함된 ID 반환
      icon: i-lucide-inbox
    - title: 공개 원장
      description: 문서 ID와 버전으로 대조
      icon: i-lucide-settings
    - title: 검색 화면
      description: 공개 중인 본문만 표시
      icon: i-lucide-check
---

기사를 비공개로 전환한 직후에는 검색 결과에 이전 발췌문이 남아 있을 수 있습니다. 검색용 인덱스와 공개 설정이 별도로 업데이트되는 구성에서는 인덱스 업데이트를 기다리는 동안에도 검색이 실행되기 때문입니다.

Vectorize로 기사 검색을 구축하는 사람은 검색 순위를 유지하면서 비공개 기사와 이전 버전을 제거하는 처리를 구현합니다.

확인일 2026년12월21일

## 건수가 일치해도 오래된 ID를 가져오는 예시

기사 ID와 버전 번호를 쌍으로 구성합니다. 인덱스는 후보 ID만 반환하고, 표시할 문자열은 대조 후 공개용 원장에서 가져옵니다. 다음 예시에서는 둘 다 3건이지만, 실제로 표시할 수 있는 것은 1건입니다.

Python 3.13에서 다음 코드를 `example.py`에 저장하고 `python example.py`를 실행합니다.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE live(doc TEXT PRIMARY KEY,rev INT,title TEXT)")
db.executemany("INSERT INTO live VALUES(?,?,?)",
               [("a",2,"改訂後"),("b",1,"手順"),("d",1,"新着")])
hits = [("a",1), ("c",1), ("b",1)]
expected = set(db.execute("SELECT doc,rev FROM live"))
print("missing", sorted(expected-set(hits)))
print("stale", sorted(set(hits)-expected))
def show():
    return [title for key in hits for title, in db.execute(
        "SELECT title FROM live WHERE doc=? AND rev=?", key)]
assert show() == ["手順"]
db.execute("DELETE FROM live WHERE doc='b'")
assert show() == []
print("after removal", show())
```

실행 결과

```text
missing [('a', 2), ('d', 1)]
stale [('a', 1), ('c', 1)]
after removal []
```

a의 이전 버전과 비공개 c는 제외되고, b를 철회한 후에는 비어 있게 됩니다. 오래된 제목을 숨겨도 인덱스의 발췌문을 그대로 반환하면 의미가 없습니다. 하이라이트나 자동 완성 제안에도 동일한 대조를 적용합니다.

사양 확인에는 [Vectorize 메타데이터 필터링](https://developers.cloudflare.com/vectorize/reference/metadata-filtering/)을 사용합니다.

## 후보 대조와 인덱스 전체 대조를 분리하기

전체 검사에서는 공개용 D1의 883건과 전용 인덱스 ID를 대조하여, 이전 버전 2건을 검색 결과에서 제외했습니다. 위의 집합 차분은 모든 ID가 준비될 때만 사용할 수 있습니다. 유사 검색의 상위 몇 건만 보고 나머지가 등록되지 않았다고 판단해서는 안 됩니다.

프로덕션 환경에서는 후보를 한꺼번에 조회하고 원래 순위로 재정렬합니다. 메타데이터 기반 사전 필터링은 불필요한 가져오기를 줄여 주지만, 비공개 전환 직후까지 고려한다면 배포 측의 공개 판정이 필요합니다. 대조할 수 없을 때는 오래된 본문을 반환하지 말고 검색을 일시 중지합니다.

[D1 쿼리 및 배치 실행](https://developers.cloudflare.com/d1/worker-api/d1-database/)도 참조하세요.

## 검색 결과를 한 번의 SQL로 공개 데이터에 다시 연결하기

인덱스 ID를 기사와 버전의 조합으로 고정합니다. Worker에서 const { matches } = await env.INDEX.query(embedding, { topK: 8 })로 얻은 배열을 전달하는 것으로 가정합니다. 임베딩은 등록 때와 동일한 모델을 사용합니다. 아래에서는 그 응답만 고정하고, 공개 전용 테이블을 로컬 D1에 준비합니다.

[Vectorize 초기 설정](https://developers.cloudflare.com/vectorize/get-started/intro/), [D1 자리 표시자](https://developers.cloudflare.com/d1/worker-api/prepared-statements/)에서 사용할 기능의 사양을 확인할 수 있습니다.

빈 폴더에서 `npm init -y`, `npm install --save-exact miniflare@4.20260722.0`을 순서대로 실행합니다. Node.js 24에서 다음 코드를 `lab.mjs`에 저장하고 `node lab.mjs`로 로컬 환경을 시작합니다. Cloudflare에 배포할 필요는 없습니다.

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
    "CREATE TABLE live(doc TEXT PRIMARY KEY, vector_id TEXT UNIQUE, title TEXT)",
  ).run();
  await sql("INSERT INTO live VALUES('a','a:2','A'),('b','b:1','B')").run();
  async function hydrate(matches) {
    const ids = [...new Set(matches.map((m) => m.id))];
    if (!ids.length) return [];
    const marks = ids.map(() => "?").join(",");
    const { results } = await sql(
      "SELECT vector_id,title FROM live WHERE vector_id IN (" + marks + ")",
    )
      .bind(...ids)
      .all();
    const lookup = new Map(results.map((r) => [r.vector_id, r.title]));
    return ids.filter((id) => lookup.has(id)).map((id) => lookup.get(id));
  }
  const hits = ["c:1", "b:1", "a:1", "b:1", "a:2"].map((id) => ({ id }));
  assert.deepEqual(await hydrate(hits), ["B", "A"]);
  await sql("DELETE FROM live WHERE doc='b'").run();
  assert.deepEqual(await hydrate([]), []);
  console.log(await hydrate(hits));
} finally {
  await mf.dispose();
}
```

검증 결과

```text
[ 'A' ]
```

B가 사라지고 A만 남습니다. IN 절의 반환 순서는 신뢰하지 말고, 후보의 순서로부터 결과를 구성합니다. 공개 테이블을 먼저 교체하고, 새 버전의 인덱스 등록이 완료될 때까지는 검색 누락을 허용하는 설계입니다. 공개 취소 시에는 검색 캐시도 삭제합니다. 회원 전용인 경우에는 공개 테이블과 분리하고, 열람 권한을 SQL 조건에 추가하세요.

관련 문서 [Vectorize 검색 도입](/insights/cloudflare-vectorize-implementation-guide/)
