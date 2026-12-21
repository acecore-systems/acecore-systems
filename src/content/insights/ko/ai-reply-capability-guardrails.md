---
title: "AI 답변이 지킬 수 없는 약속을 하지 않게 하기"
description: "AI가 실행 불가능한 행동을 약속하지 않는 답변 설계. 대화·실측 인원·신선도·수집 실패, 인격 기반 공지·유사문 억제·전송 전 게이트를 설명합니다."
date: "2026-10-06T01:10:00+09:00"
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
image: /images/insights/covers/ai-reply-capability-guardrails-cover-v1.webp
tags: ["AI", "Security", "Web"]
callout:
  type: note
  title: "특정 대화를 공개하지 않는 일반화된 사례"
  text: "정책과 분류의 변경, 전송 전 검사, 테스트, 배포, 제한적인 운영 확인을 다룹니다. 다른 사람의 게시물이나 계정은 포함하지 않으며, 모든 표현에서 잘못된 약속을 방지할 수 있음을 입증하지 않습니다."
processFigure:
  title: "작업 접수증"
  steps:
    - title: "입력"
      description: "action + receipt"
      icon: i-lucide-inbox
    - title: "검사"
      description: "작업 접수증"
      icon: i-lucide-settings
    - title: "결과"
      description: "notify review"
      icon: i-lucide-check
articleKind: implementation
---

> 2026년 11월 업데이트: 원 작성자의 명시적 요청과 제안 문안 승인은 별도 단계입니다. 발송 전 상태와 중복을 확인하고 결과가 불확실하면 자동 재전송하지 말고 대조합니다. 승인과 실제 게시 성공도 다릅니다.

문의 안내나 지원 답변에 적용할 때는 공개 정보 설명, 담당자 인계, 실제 예약을 별개 능력으로 정의하세요. 허용 작업과 승인 설계는 [OWASP: Excessive Agency](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/)를 참고할 수 있습니다. 아래 내용은 답변의 경계에 한정하며 특정 매체의 자동 전송 절차를 다루지 않습니다.

안내용 답변이 자연스럽더라도 실제로 실행할 근거가 없다면 직원이 나중에 연락하거나 특정 시간에 참석한다고 약속해서는 안 됩니다. 이 글은 특정 플랫폼이나 대화를 밝히지 않고 내부 답변 흐름을 일반화합니다.

## AI가 설명할 수 있는 일과 실행할 수 있는 일 정의하기

공개 정보를 설명하는 일, 상대방의 희망을 확인하는 일, 실제로 연락하거나 참석하는 일은 서로 다른 능력입니다. 지침에 AI의 역할을 명시하고 최초 답변, 후속 답변, 전송 전 검사에서 같은 역할을 적용합니다. 추론 강도를 높이는 설정만으로 행동 권한이나 직원의 일정이 생기지는 않습니다.

## 키워드만 보지 말고 대화 상태 사용하기

원래 게시물, 확인된 최근 대화, 이미 안내했는지, 답이 필요한 질문이 남았는지, 대화가 끝났는지를 함께 전달합니다. 상대방이 다른 선호를 밝혔는데 단어가 일치한다는 이유만으로 참석 의사로 분류하지 않습니다. 이전 AI가 작성한 잘못된 약속도 누군가 실행할 계획이라는 근거가 아닙니다.

## 전송 전 화자와 의미 확인하기

“직원이 나중에 연락하겠습니다”는 실행 주체가 하는 약속입니다. 상대방 발언의 인용과 일반적인 행사 안내는 다른 의미입니다. 문자열만 일괄 금지하지 말고 역할, 대화 상태, 실행 근거를 확인합니다. 모호한 답변은 전송을 보류하고 필요하면 사람에게 넘깁니다. 자료 검색이 실패하거나 잘못된 응답을 반환했는데도 자료를 확인한 것처럼 생성이 계속되지 않도록 하는 경계도 필요합니다. 검색 단계의 중지 조건은 수정된 코드와 PR 검토에서만 확인했으며, 해당 경로의 프로덕션 운영은 확인되지 않았습니다.

## 비슷한 표현이나 다른 요청 유형을 혼동하지 않기

참가자를 모집하는 게시물과 참가 희망을 밝힌 사람의 발언을 구분합니다. 표현이 비슷해도 제품, 에디션, 이용 조건은 서로 바꿔 쓸 수 없으므로 다른 환경의 안내를 섞지 않습니다. 근거 없는 감사 표현이나 상대방을 이미 승인된 사람으로 취급하는 답변도 전송 전에 확인합니다. 답변을 우선 처리하더라도 요청 제한 시 대기 시간에 상한을 두고 중복을 막습니다. 대기하거나 답변을 생략한 것을 전송 성공으로 기록하지 않습니다.

## 안내 문구 그대로 답해 보기

Discord에서 게시에 동의하면 ‘`承認`’이라고 답해 달라고 했더니 따옴표까지 복사한 사람에게 다시 승인을 요청하는 일이 생겼습니다. 이제 따옴표가 있어도 처리하고 결과를 본인에게 알립니다.

`承認`, `「承認」`, `承認しません`(승인하지 않습니다)을 시험합니다. 두 글자만 찾으면 거절도 승인으로 오인합니다. 작성자와 답글 대상이 맞아도 게시 문안이 바뀌었다면 어느 원고에 대한 답인지 확인합니다.

## 오래된 초안도 최신 조건으로 다시 검사하기

생성 시점에 검사를 통과한 초안도 대화나 정책이 바뀌면 오래된 내용이 될 수 있습니다. 전송 직전에 최신 상태로 다시 검사하고 종료된 대화의 초안을 보내지 않습니다. 답변 생략과 대화 종료는 전송 성공과 구분해 감사 상태에 기록합니다. 불필요한 질문으로 대화를 늘리기보다 답변을 생략하는 선택도 둡니다.

## 실측 인원과 관측 시각으로 판단하기

인원 공지는 공개 음성 채팅의 사람 수와 모니터링 중인 Minecraft 전체 서버 동시 접속 합계를 별도 지표로 다룹니다. 이 사례는 어느 한쪽이 15명 이상이어야 하며 두 수를 합하지 않습니다. Minecraft는 모든 대상이 30초 이내, 음성 채팅은 120초 이내인 값만 사용합니다. 수집한 한쪽만 조건을 충족하면 그 지표만 설명합니다.

수집 실패·만료를 0명으로 보지 않습니다. 양쪽을 수집해 둘 다 기준 미만일 때만 다음 상승에 대비합니다. 같은 상승이 계속되면 다시 게시하지 않고 지난 전송 조작부터 최소 3시간을 둡니다. 인원만 확인하는 폴링에서는 AI를 호출하지 않습니다.

## 인격을 유지하고 거의 같은 공지는 건너뛰기

공유 인격·말투와 최근 20개 공지를 사용해 매번 생성하고 인원은 독립된 줄로 둡니다. 모델이 인원·시각을 작성하지 않으며 생성 뒤 새로 수집한 실측값을 넣습니다. 숫자만 바뀐 유사문은 한 번만 재생성하고 여전히 비슷하면 건너뜁니다. 생성 실패·사람 확인 필요·생성 전후 기준 충족 지표 변경이면 게시하지 않으며 고정문으로 되돌리지 않습니다.

문안 통과 후에도 계정·세션·제한·배타·클릭 직전 신선도를 재확인합니다. 전송 뒤 불확실하면 자동 재전송하지 않고 작성자·전체 본문·시각이 일치하는 공개 결과를 확인한 뒤 성공을 기록합니다. 구현·테스트·설정·제한된 운영 확인은 마쳤지만 조건 충족 뒤 실제 게시 성공은 이번 실증 범위가 아닙니다. 확인일: 2026년 10월 14일.

<figure class="article-diagram" data-layout="branches" data-tone="violet" data-count="3" aria-labelledby="diagram-ai-reply-capability-guardrails">
  <figcaption>
    <strong id="diagram-ai-reply-capability-guardrails">근거·신선도·전송 권한 확인</strong>
    <span>자연스러운 문안만으로 게시를 허용하지 않습니다. 미수집은 0이 아니며 전송 직전 재검사합니다.</span>
  </figcaption>
  <ol class="article-diagram__nodes">
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">1</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 3h10l4 4v14H5z"/><path d="M15 3v5h5M8 12h8M8 16h6"/></svg></span>
      <strong>문맥·실측값 읽기</strong>
      <span>화자·요구·인원·관측 시각 확인.</span>
    </li>
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">2</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5M8 10l2 2 3-4"/></svg></span>
      <strong>근거 안에서 생성·검사</strong>
      <span>능력·인격·유사문·최신 조건 대조.</span>
    </li>
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">3</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg></span>
      <strong>허용된 전송 또는 보류</strong>
      <span>세션·신선도·배타 검사. 불확실하면 재전송 금지.</span>
    </li>
  </ol>
</figure>

## 확인한 범위와 입증되지 않은 사항

분류와 전송 전 검사를 수정하고 회귀 테스트를 실행했으며 생성된 초안을 검토하고 배포 후 제한적으로 운영을 관찰했습니다. 모든 대화, 바꿔 쓴 표현, 모델 변경에서 안전하다는 뜻은 아닙니다. 외부 전송에는 콘텐츠 검사 외에도 운영 권한과 승인이 필요합니다. 위에서 설명한 검색 중지 조건은 코드와 PR에서 검토했으며, 프로덕션 운영 여부는 아직 검증되지 않았습니다.

검색 입력 경계는 [공개 HTML을 Vectorize와 안전하게 동기화하기](/ko/insights/cloudflare-vectorize-safe-implementation/), 표시 경계는 [AI 채팅 답변의 Markdown 링크를 안전하게 렌더링하기](/ko/insights/ai-chat-markdown-link-safety/)를 참고하세요.

## 작업 접수증 — 로컬 검증

빈 폴더에 코드를 `check.mjs` 파일로 저장하고 `node check.mjs` 명령을 실행합니다. Node.js 24.24.0 기본 기능만 사용합니다.

```js
const allowed = new Set(["notify"]);
for (const [action, receipt] of [
  ["notify", "N1"],
  ["notify", ""],
  ["refund", "R1"],
]) {
  console.log(action, allowed.has(action) && receipt ? "review" : "hold");
}
```

**실행 결과 (2026-12-21)**

```text
notify review
notify hold
refund hold
```

실행 서비스에서 접수 번호를 받습니다. 번호가 있어도 권한 밖의 작업은 보류합니다. review 단계에서는 전송 전에 사람이 확인해야 합니다.
