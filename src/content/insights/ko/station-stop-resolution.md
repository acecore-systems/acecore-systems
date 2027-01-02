---
title: 후나바시역을 검색했는데 먼 곳의 버스 정류장이 나온다. 역명은 어디까지 정규화해야 할까?
description: 역과 같은 이름의 버스 정류장이 경로 검색에 섞이는 사례를 통해 문자 폭이나 노선명, 교통 종별을 고려하여 후보를 좁히는 JavaScript를 소개합니다.
date: "2027-01-01T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-seo-and-structured-data-cover-v2.webp
tags:
  - 경로 검색
  - Unicode
  - JavaScript
processFigure:
  eyebrow: 구성도
  title: 검색어에서 역을 선택하는 흐름
  steps:
    - title: 검색란
      description: 공백과 문자 폭을 정리하기
      icon: i-lucide-inbox
    - title: 후보 좁히기
      description: 교통 종별과 이름을 대조하기
      icon: i-lucide-settings
    - title: 역 그룹
      description: 하나뿐이면 선택·여러 개이면 제시
      icon: i-lucide-check
---

‘JR 후나바시역’을 검색했더니 다른 지역의 ‘후나바시’ 버스 정류장까지 후보에 올랐습니다. 검색 전에 ‘역’을 떼어 내면 사용자가 철도를 지정했다는 단서도 사라집니다.

역명 후보 선택을 구현하는 사람은 동명의 역을 그대로 남겨둔 채 현재 위치에 가까운 순으로 정렬하는 처리를 만듭니다.

확인일　2026년12월21일

## 정규화 전에 남길 정보를 결정하기

아래 표는 가상의 인덱스입니다. 동일한 역의 노선별 레코드는 그룹 ID로 묶습니다. 반면 다른 지역의 동명역은 서로 다른 ID로 남겨둡니다. 이는 JR 접두사만 다루는 간략한 예시입니다.

Node.js 24에서의 실행 예시입니다. 다음 코드를 `example.mjs`에 저장하고 `node example.mjs`를 실행합니다.

```javascript
import assert from "node:assert/strict";
const rows = [
  ["船橋", "rail", "R1", "JR"],
  ["船橋", "rail", "R1", "私鉄"],
  ["船橋", "bus", "B1", "市内"],
  ["船橋", "bus", "B2", "郊外"],
  ["中央", "rail", "R2", "JR"],
  ["中央", "rail", "R3", "JR"],
];
function search(raw) {
  let q = raw.normalize("NFKC").replace(/\s+/gu, "");
  const jr = q.startsWith("JR");
  const rail = jr || q.endsWith("駅");
  q = q.replace(/^JR/u, "").replace(/駅$/u, "");
  const hits = rows.filter(
    ([name, kind, id, op]) =>
      name === q && (!rail || kind === "rail") && (!jr || op === "JR"),
  );
  return [...new Set(hits.map((r) => r[2]))];
}
assert.deepEqual(search("ＪＲ　船橋駅"), ["R1"]);
for (const q of ["船橋", "船橋駅", "中央駅"])
  console.log(q, search(q).join(","));
```

실행 결과

```text
船橋 R1,B1,B2
船橋駅 R1
中央駅 R2,R3
```

‘후나바시’의 검색 결과는 3개, ‘후나바시역’은 1개, ‘주오역’은 철도역만 해도 2개입니다. 하나로 좁히기 어려울 때는 지역과 노선을 함께 표시합니다. 사용자가 다시 선택할 때 입력을 반복하지 않도록 원래 검색어도 유지합니다.

사양 확인에는 [JavaScript 문자열 정규화](https://developer.mozilla.org/ja/docs/Web/JavaScript/Reference/Global_Objects/String/normalize)를 사용합니다.

## 실제 데이터에서 놓치기 쉬운 예

실제 운영에서는 멀리 떨어진 동명의 버스 정류장 2곳 때문에 역을 특정하기 어려웠습니다. 실제 데이터에는 정류장 이름 자체가 ‘역’으로 끝나는 경우도 있으므로 공식 명칭과 정확히 일치하는지 먼저 확인하고 화면에서 교통수단을 지정할 수 있게 합니다.

NFKC는 문자 폭 이외도 변환합니다. 원본을 덮어쓰지 않고 검색 열을 분리하며, 입력과 인덱스에 동일한 규칙을 적용합니다. 역 그룹을 만들 때도 이름의 일치만으로 결정하지 않아야 한다는 점이 중요합니다.

[Python Unicode 정규화](https://docs.python.org/ja/3/library/unicodedata.html)도 참조하시기 바랍니다.

## 현재 위치는 후보 정렬에만 사용하기

이름과 교통 종별로 좁힌 뒤의 후보를 사용합니다. 그룹 ID는 환승 가능한 역의 대응표에서 가져옵니다. 좌표는 설명을 위한 가상의 값이며, 위도와 경도를 도 단위로 전달합니다.

[Set 중복 제거](https://developer.mozilla.org/ja/docs/Web/JavaScript/Reference/Global_Objects/Set)로 사용하는 기능의 사양을 확인할 수 있습니다.

Node.js 24에서 다음 코드를 `lab.mjs`에 저장하고 `node lab.mjs`로 실행합니다.

```javascript
import assert from "node:assert/strict";
const rows = [
  { group: "R2", stop: "a", lat: 35.01, lon: 140 },
  { group: "R2", stop: "b", lat: 35.02, lon: 140 },
  { group: "R3", stop: "c", lat: 35.3, lon: 140 },
];
function rank(hits, origin) {
  const groups = new Map();
  for (const h of hits) {
    const k = Math.PI / 180;
    const d = origin
      ? 6371000 *
        k *
        Math.hypot(
          h.lat - origin.lat,
          (h.lon - origin.lon) * Math.cos(origin.lat * k),
        )
      : null;
    const old = groups.get(h.group);
    if (!old || d < old.d) groups.set(h.group, { ...h, d });
  }
  return [...groups.values()].sort(
    (a, b) => a.d - b.d || a.group.localeCompare(b.group),
  );
}
const near = rank(rows, { lat: 35.29, lon: 140 });
assert.deepEqual(
  near.map((x) => x.group),
  ["R3", "R2"],
);
assert.equal(rank(rows, null).length, 2);
console.log(near.map((x) => [x.stop, Math.round(x.d)]));
```

검증 결과

```text
[ [ 'c', 1112 ], [ 'b', 30023 ] ]
```

가까운 R3을 맨 앞에 배치해도 R2은 그대로 남습니다. R2의 표시 거리에는 가까운 쪽의 승강장 b를 사용합니다. 이는 근거리용 근사 직선 거리이며 도보 시간은 알 수 없습니다. 위치 정보가 없으면 거리를 표시하지 않고 노선명이나 시·구·군을 함께 표시하여 선택하게 합니다. 선택한 뒤에 전달하는 것은 표시 문자열이 아니라 대응표의 ID입니다.
