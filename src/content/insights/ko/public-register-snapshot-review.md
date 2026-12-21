---
title: "공개 대장을 CRM 후보로 활용하기: 출처와 차이를 남겨 사람이 확인하기"
description: "공개 데이터의 원본과 관측 시점을 분리하고, 후보의 중복·소실·변경을 기존 회사 정보에 자동 반영하지 않는 설계를 소개합니다."
date: "2026-11-17T12:00:00+09:00"
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
image: /images/insights/covers/private-dashboard-access-and-aggregation-cover-v1.webp
tags: ["데이터", "CRM", "운영"]
processFigure:
  title: "명부 가져오기"
  steps:
    - title: "입력"
      description: "seen"
      icon: i-lucide-inbox
    - title: "검사"
      description: "명부 가져오기"
      icon: i-lucide-settings
    - title: "결과"
      description: '["A",1] new'
      icon: i-lucide-check
articleKind: implementation
---

공개 대장에서 CRM 후보를 만들 때 이름이 같은 시설이 반드시 같은 사업자의 시설인 것은 아닙니다. 원본 데이터의 갱신이나 행의 소실을 기존 회사 정보의 갱신이나 폐업과 직접 연결하지 않고, 사람이 출처와 차이를 확인할 수 있도록 합니다.

<figure class="article-diagram" data-layout="flow" data-tone="blue" data-count="3" aria-labelledby="diagram-public-register-snapshot-review">
  <figcaption><strong id="diagram-public-register-snapshot-review">공개 대장을 CRM 후보로 활용하기: 출처와 차이를 남겨 사람이 확인하기</strong><span>공개 데이터의 원본과 관측 시점을 분리하고, 후보의 중복·소실·변경을 기존 회사 정보에 자동 반영하지 않는 설계를 소개합니다.</span></figcaption>
  <ol class="article-diagram__nodes">
    <li><strong>원본 저장</strong><span>출처와 기준일, 관측 시점을 기록합니다.</span></li>
    <li><strong>차이 확인</strong><span>동일한 원본은 재사용하고 중복된 이름은 보류합니다.</span></li>
    <li><strong>사람이 판단</strong><span>후보를 대조한 후 필요한 등록을 수행합니다.</span></li>
  </ol>
</figure>

## 원본과 관측을 별도로 보관하기

출처 URL, 이용 조건, 공개 기관의 기준일, 취득 시각을 기록합니다. 원본이 이전과 같더라도 다시 확인한 시각이나 공개 기관의 설명이 다를 수 있습니다. 파일 내용의 저장과 언제 무엇을 확인했는지에 대한 관측을 분리하면 동일한 파일을 재사용하면서 확인 이력을 남길 수 있습니다.

예를 들어 [후나바시시 데이터 카탈로그](https://www.city.funabashi.lg.jp/shisei/toukei/002/opendata.html)에서 공개 데이터와 이용 조건을 확인할 수 있습니다. 실제로 이용하는 데이터별 조건, 갱신일, 대상 범위도 확인하세요. 공개되어 있다는 사실만으로 모든 취득 방법이나 용도가 허용된다고 판단하지 않습니다.

## 변경과 소실을 판단 자료로 보여주기

사내 대장 대조에서는 이전과 이후의 모든 행을 비교하고, 유일하게 대응시킬 수 있는 이름의 항목 차이를 표시했습니다. 같은 이름이 여러 개 있으면 자동으로 연결하지 않고 보류합니다. 행의 소실은 데이터에서 보이지 않게 되었다는 관측일 뿐, 폐업이나 회사 삭제의 근거로 삼지 않습니다. 주소나 전화번호도 기존 회사 정보에 자동으로 덮어쓰지 않습니다.

가상 데이터로 동일 원본의 재사용, 항목의 변경·소실, 중복 이름의 보류, 부분 실패 후 재개를 검증했습니다. 실제 원본이나 영업 정보는 이 글에 포함하지 않았습니다. 데이터마다 갱신 방법과 식별자가 다르므로, 이 검증을 다른 사이트에서의 무제한 자동 취득을 보장하는 것으로 취급할 수 없습니다.

## 다시 실행했을 때 추가가 0건인 이유

2026년 11월 지자체 시설 목록에서 1건을 등록하고 폐지로 명시된 9건을 제외했습니다. 같은 달을 다시 처리하자 추가 전송은 0건이었습니다. 이후 월별 자동 실행은 확인하지 않았습니다.

열 이름이 바뀌어 한 줄도 읽지 못해도 0건입니다. 읽은 수, 제외한 수, 이미 등록된 수, 새로 전송한 수를 나눠 기록합니다. 지난번 신규 항목이 기존 항목으로 잡혀야 중복 방지와 가져오기 중단을 구분할 수 있습니다.

## 처음 시도하는 절차

작은 가상 CSV를 2개 버전으로 준비하고, 동일한 행, 변경된 행, 소실된 행, 이름이 같은 2개 행을 넣습니다. 원본과 관측 시각을 저장하고 후보만 표시하여 기존 데이터가 변경되지 않는지 확인합니다. 취득에 실패하거나 이용 조건이 변경되면 중지하고, 사람이 원본 데이터를 확인한 후 재개합니다. 보존 기간과 삭제 방법도 운영 전에 정하세요. 확인일: 2026년 11월 17일.

## 명부 가져오기 — 로컬 검증

빈 폴더에 코드를 `check.mjs` 파일로 저장하고 `node check.mjs` 명령을 실행합니다. Node.js 24.24.0 기본 기능만 사용합니다.

```js
const seen = new Map();
for (const [source, id, name] of [
  ["A", 1, "青空"],
  ["A", 1, "青空"],
  ["A", 1, "青空社"],
  ["B", 1, "青空"],
]) {
  const key = JSON.stringify([source, id]);
  if (seen.get(key) === name) continue;
  console.log(key, seen.has(key) ? "changed" : "new");
  seen.set(key, name);
}
```

**실행 결과 (2026-12-21)**

```text
["A",1] new
["A",1] changed
["B",1] new
```

출처와 고정 ID를 조합합니다. 정렬하면 행 번호가 바뀝니다. 합치기 전에 같은 회사인지 확인하세요.
