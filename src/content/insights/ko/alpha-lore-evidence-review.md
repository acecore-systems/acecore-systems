---
title: "AI가 기록과 모순되는지 살펴보기: 미기재와 별개의 사건을 구분하는 정사 심사"
description: "생성한 문장을 기록과 대조할 때 미기재, 모순, 별개의 장면을 어떻게 구분할까요? 알파군의 고정 31개 사례 평가와 한계를 소개합니다."
date: "2026-11-17T12:00:00+09:00"
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
image: /images/insights/covers/ai-reply-capability-guardrails-cover-v1.webp
tags: ["AI", "검증", "운영"]
processFigure:
  title: "참석 인원"
  steps:
    - title: "입력"
      description: "diary"
      icon: i-lucide-inbox
    - title: "검사"
      description: "참석 인원"
      icon: i-lucide-settings
    - title: "결과"
      description: "guests match"
      icon: i-lucide-check
articleKind: implementation
---

AI가 기존 이야기나 업무 기록에 따라 문장을 생성할 때, 기록에 쓰여 있지 않은 내용을 모두 모순으로 판정하면 새로운 표현까지 기각할 수 있습니다. 반대로 같은 사건에 대해 명시된 내용을 뒤집는 문장은 놓치고 싶지 않습니다. 알파군의 정사 후보 심사를 예로 들어 판정 근거와 평가 범위를 정리합니다.

<figure class="article-diagram" data-layout="flow" data-tone="violet" data-count="3" aria-labelledby="diagram-lore">
  <figcaption><strong id="diagram-lore">후보를 기록과 대조하기</strong><span>대상, 사건, 시점이 같은지 확인한 뒤 판정합니다.</span></figcaption>
  <ol class="article-diagram__nodes">
    <li><strong>기록 확인</strong><span>후보와 관련된 원문과 대상을 찾습니다.</span></li>
    <li><strong>장면 대조</strong><span>같은 사건과 시점을 가리키는 근거를 살펴봅니다.</span></li>
    <li><strong>이유 구분</strong><span>명시적 모순, 범위 초과, 미기재를 구분합니다.</span></li>
  </ol>
</figure>

## 미기재와 모순은 다르다

예를 들어 기록에 “산책하면서 흰 구름을 보았다”라고만 쓰여 있다면, 그 산책에서 본 꽃의 색은 미기재 상태입니다. 기록에 없다는 사실만으로 꽃을 보지 않았다고 단정할 수는 없습니다. 반면 같은 산책에서 “비가 오지 않았다”라고 명시되어 있다면 “그때 비가 왔다”라는 후보와 모순됩니다. 이는 판단의 차이를 보여 주는 가상의 예입니다.

비슷한 단서가 있더라도 다른 날의 산책일 수 있습니다. 대상, 사건, 시점이 같다는 근거를 확인하고, “비가 오면 돌아간다”라는 조건문도 실제로 비가 왔다는 기록으로 취급하지 않도록 합니다. 시점이 명시적으로 확정되지 않은 장면에 후보가 반대 결과를 부여한 경우에는 단순한 모순과 구별해 범위 초과로 처리합니다.

## 상대적인 날짜의 기준점

2023년에 쓴 가상의 일기에서 ‘3년 전 여름’은 2026년에 번역해도 2020년 여름입니다. 정확한 날짜까지는 알 수 없습니다.

[알파의 그림일기](https://asv.acecore.net/ko/alpha-diary/) 157편을 9개 언어로 대조했습니다. 일기 날짜, 몇 년 전인지, 글만으로 알 수 없는 내용을 구분합니다. 다른 언어로도 같은 시기를 찾을 수 있는지, 뒷이야기의 답을 미리 밝히지는 않았는지 살펴봅니다.

## 고정 사례로 개선 비교하기

사내 심사 변경 기록에서는 기존 고정 사례 29건과 합성 대조 사례 2건, 총 31건을 실제 운영과 같은 모델 설정으로 평가했습니다. v13은 31건 모두에서 예상한 채택 여부와 이유에 일치했으며, 잘못된 모순 판정으로 인한 재생성은 0건이었습니다. 이는 고정 세트에서의 결과이며, 모든 문장에 대한 정확도나 실제 운영에서 자연스럽게 발생한 정사 추가의 성공을 증명하는 것은 아닙니다.

기대값과 입력을 고정해 이전 버전과 새 버전을 비교하고, 실패 사례를 추가해 회귀 여부를 살펴봅니다. 이때 기록의 인용문과 후보의 주장을 연결할 수 없는 경우에는 근거 부족으로 분류해 사람이 확인할 수 있도록 하는 것이 중요합니다. AI 평가 세트를 작성할 때는 [OpenAI의 평가 모범 사례](https://platform.openai.com/docs/guides/evaluation-best-practices)도 참고할 수 있습니다.

우선 실제로 공개할 수 있는 기록과 가상 대조 사례를 소수 준비하고, “같은 장면”, “별개의 장면”, “미기재”, “명시적 모순”에 대한 예상 판정을 사람이 직접 작성해 보세요. 확인일: 2026년 11월 17일.

## 참석 인원 — 로컬 검증

빈 폴더에 코드를 `check.mjs` 파일로 저장하고 `node check.mjs` 명령을 실행합니다. Node.js 24.24.0 기본 기능만 사용합니다.

```js
const diary = new Map([
  ["weather", "rain"],
  ["guests", 0],
]);
for (const [key, value] of [
  ["guests", 0],
  ["weather", "sun"],
  ["food", "rice"],
]) {
  console.log(
    key,
    !diary.has(key)
      ? "unknown"
      : diary.get(key) === value
        ? "match"
        : "conflict",
  );
}
```

**실행 결과 (2026-12-21)**

```text
guests match
weather conflict
food unknown
```

0명도 유효한 기록입니다. 날짜와 장소가 같은 행사만 골라 인원을 비교하세요.
