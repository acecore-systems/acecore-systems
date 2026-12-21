---
title: "Discord 회의 음성 처리하기: 녹음·문자 변환·중지 시 확인"
description: "음성 수신부터 문자 변환까지의 처리와 동의, 보관, 중지 시 완료 확인을 분리해 설계하는 방법을 소개합니다."
date: "2026-11-17T12:00:00+09:00"
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
image: /images/insights/covers/nextcloud-talk-operations-notifications-cover-v1.webp
tags: ["Discord", "음성", "운영"]
processFigure:
  title: "회의 결정"
  steps:
    - title: "입력"
      description: "lines"
      icon: i-lucide-inbox
    - title: "검사"
      description: "회의 결정"
      icon: i-lucide-settings
    - title: "결과"
      description: "review / ok"
      icon: i-lucide-check
articleKind: implementation
---

회의 음성으로 회의록을 만드는 시스템에서는 음성을 수신할 수 있는지뿐 아니라 참가자에게 제공할 설명, 음성 전송 대상, 중지 시 남아 있는 처리도 설계해야 합니다. 실제 대화나 음성을 공개하지 않고 검증한 처리 경계를 소개합니다.

<figure class="article-diagram" data-layout="flow" data-tone="blue" data-count="3" aria-labelledby="diagram-discord-audio-processing-boundaries">
  <figcaption><strong id="diagram-discord-audio-processing-boundaries">Discord 회의 음성 처리하기: 녹음·문자 변환·중지 시 확인</strong><span>음성 수신부터 문자 변환까지의 처리와 동의, 보관, 중지 시 완료 확인을 분리해 설계하는 방법을 소개합니다.</span></figcaption>
  <ol class="article-diagram__nodes">
    <li><strong>참가 전</strong><span>녹음과 전송 대상, 보관에 관해 설명합니다.</span></li>
    <li><strong>수신·분할</strong><span>음성을 구간으로 나누고 처리 중인 건수를 추적합니다.</span></li>
    <li><strong>중지</strong><span>접수를 닫고 처리 중인 구간이 끝날 때까지 기다립니다.</span></li>
  </ol>
</figure>

## 녹음과 문자 변환을 분리해 설계하기

시작 전에 참가자에게 녹음 여부, 전송 대상, 보관 기간, 이용 목적을 알리고 참가나 녹음을 원하지 않는 사람을 어떻게 배려할지 정합니다. 중간에 참가하거나 재개할 때도 알 수 있도록 안내해야 합니다. 음성과 변환된 텍스트에는 개인정보가 포함될 수 있으므로 접근 권한, 삭제 방법, 로그에 남길 내용을 미리 정합니다.

기술적으로 연결, 음성 수신, 구간 분할, 문자 변환, 회의록 작성은 서로 다른 단계입니다. [Discord 음성 연결 문서](https://docs.discord.com/developers/topics/voice-connections)에서 연결 전제 조건을 확인하고 실제로 사용할 라이브러리와 제공자의 조건도 대조합니다.

## 완료된 작업을 해제하고 중지할 때는 기다리기

사내 Rust 버전 회의 봇에서는 음성을 약 15초마다 또는 무음 구간에서 나누고, 동시에 처리하는 문자 변환 작업 수를 제한합니다. 완료된 작업을 종료 시까지 유지하면 처리 대기 표시에도 완료된 작업이 포함되므로 실행 중인 작업만 추적하도록 변경했습니다. 중지할 때는 수신한 음성을 처리 대상으로 받아들이고 신규 접수를 닫은 다음 처리 중인 구간이 끝날 때까지 기다립니다.

회귀 테스트에서는 16개 구간을 연속 처리한 후 추적 건수가 제로로 돌아가고, 중지 시 마지막으로 처리 중인 구간을 저장한 뒤 종료하는 것을 확인했습니다. 이는 제어에 관한 시험이며, 실제 운영 환경의 장시간 회의에서 메모리가 어떻게 변화하는지나 모든 참가자의 음성 품질을 입증하는 것은 아닙니다.

## 전사문과 회의록의 끝 비교하기

2026년 12월에 조사한 약 81분짜리 회의는 종료 8초 전까지 기록이 남았지만 결정 사항 추출은 1,490건 중 774건에서 멈췄습니다. 접속 시간과 마지막 저장 시각만 보면 후반부 누락을 놓칩니다.

입력이 처리 길이 제한을 넘었습니다. 반복 정보를 줄이고 원래 발언을 추적할 수 있도록 고쳤습니다. 배포 당시에는 다음 장시간 회의에서 마지막 결정까지 추출되는지 확인하지 못했습니다.

초반에는 수요일을 제안하고 끝에 금요일로 바꾸는 가상 대화로 시험합니다. 회의록에 금요일이 적히고 근거가 후반부 발언을 가리키는지 봅니다.

## 합성 음성으로 시험 시작하기

가상의 짧은 음성을 사용해 무음, 연속 발화, 처리 가능 용량이 가득 찬 상태, 중지 직전 구간을 시험합니다. 수신·변환·전송·저장 중 어디까지 완료됐는지 각각 확인하고 실패 시 재시도 및 삭제 방법을 정합니다. 실제 회의에 도입하기 전에 참가자에게 설명하고 동의를 얻은 뒤 권한과 보관 기간을 확인합니다. 확인일: 2026년 11월 17일.

## 회의 결정 — 로컬 검증

빈 폴더에 코드를 `check.mjs` 파일로 저장하고 `node check.mjs` 명령을 실행합니다. Node.js 24.24.0 기본 기능만 사용합니다.

```js
const lines = [
  [1, "水曜"],
  [8, "保留"],
  [12, "金曜"],
];
const [id, day] = lines.at(-1);
for (const [ref, value] of [
  [1, "水曜"],
  [1, "金曜"],
  [12, "金曜"],
]) {
  console.log(ref, value, ref === id && value === day ? "ok" : "review");
}
```

**실행 결과 (2026-12-21)**

```text
1 水曜 review
1 金曜 review
12 金曜 ok
```

요일이 맞아도 첫 제안을 근거로 들면 반려합니다. 실제 회의에서는 사람이 최종 결정을 표시하세요.
