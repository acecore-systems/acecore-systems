---
title: "VitePress에서 Starlight로 이전: Markdown·URL·Mermaid 검증"
description: "문서 기반을 Astro로 통일할지 판단하고 이전하는 방법을 설명합니다. 2026년 3월 사례로 Markdown 배치, frontmatter, 이전 URL, Mermaid 렌더링과 CDN 의존성을 확인합니다."
date: 2026-03-15T00:00
author: gui
tags: ["기술", "Astro", "Starlight"]
image: "/images/insights/covers/vitepress-to-starlight-migration-cover-v2.webp"
processFigure:
  title: 마이그레이션 플로우
  steps:
    - title: 현 상태 분석
      description: VitePress + UnoCSS 구성을 평가.
      icon: i-lucide-search
    - title: Starlight 설정
      description: Astro + Starlight로 프로젝트 재구성.
      icon: i-lucide-star
    - title: 콘텐츠 이전
      description: Markdown 파일 배치와 프론트매터 조정.
      icon: i-lucide-file-text
    - title: Mermaid CDN 이전
      description: CDN을 통한 렌더링으로 플러그인 의존성 해소.
      icon: i-lucide-git-branch
compareTable:
  title: 마이그레이션 전후 비교
  before:
    label: VitePress + UnoCSS
    items:
      - Vue 기반 SSG
      - UnoCSS로 스타일링
      - 플러그인을 통한 Mermaid
      - Astro 프로젝트와 별도의 기술 스택
  after:
    label: Astro + Starlight
    items:
      - Astro 기반 SSG
      - Starlight 내장 스타일링
      - CDN을 통한 Mermaid
      - 메인 사이트와 프레임워크 통합
faq:
  title: 자주 묻는 질문
  items:
    - question: VitePress에서 Starlight로 마이그레이션하면 어떤 이점이 있나요?
      answer: 메인 사이트가 Astro라면 프레임워크 통합으로 학습 비용이 줄어들고, 의존성 관리가 간소화되며, 설정의 일관성이 높아집니다. 빌드 파이프라인도 통합할 수 있습니다.
    - question: Mermaid 다이어그램은 어떻게 렌더링하나요?
      answer: "jsdelivr에서 Mermaid를 로드하여 대상 요소에 도표 정의를 전달했습니다. Mermaid npm 의존성을 제거할 수 있지만 CDN 가용성과 버전 호환성은 별도 확인이 필요합니다."
    - question: 마이그레이션에 얼마나 걸리나요?
      answer: 주요 작업은 디렉토리 구조 변환(docs/ → src/content/docs/)과 프론트매터 조정입니다. 콘텐츠 자체가 Markdown이므로 그대로 재사용할 수 있어 비교적 빠르게 완료됩니다.
lastUpdated: "2026-12-21T09:45:00+09:00"
articleKind: implementation
---

VitePress 문서 사이트를 Astro + Starlight로 마이그레이션하는 과정을 소개합니다. 메인 사이트가 Astro라면 Starlight로 문서를 통합하면 운용이 간소화됩니다. Mermaid 다이어그램의 CDN 이전도 함께 다룹니다.

## 이전 전 페이지 하나로 호환성 확인하기

제목, 내부 링크, 코드, Mermaid가 있는 페이지 하나를 먼저 옮겨 생성 URL과 도표를 비교합니다. CDN import만으로 Markdown 코드 블록이 Mermaid 대상이 되는 것은 아닙니다. 정의를 class="mermaid" 요소에 전달하는 렌더링 처리도 필요하므로 생성 HTML을 확인한 뒤 전체를 이전하세요.

[Starlight：Markdown과 HTML 작성 사양](https://starlight.astro.build/guides/authoring-content/)

## 왜 프레임워크를 통합하는가?

메인 사이트와 문서 사이트에서 다른 프레임워크를 사용하면 다음과 같은 문제가 발생합니다:

- **학습 비용이 2배**: VitePress와 Astro 양쪽의 사양을 이해해야 함
- **의존성이 분산**: npm 패키지 업데이트를 별도 시스템으로 관리
- **설정의 불일치**: ESLint, Prettier, 배포 설정 등을 각각 독립적으로 유지보수

Astro + Starlight로 통합하면 설정 파일 패턴과 문제 해결 노하우를 공유할 수 있습니다.

## 마이그레이션 단계: VitePress에서 Starlight로

### 1. 프로젝트 구조 변환

VitePress는 `docs/` 디렉토리에 문서를 배치하고, Starlight는 `src/content/docs/`를 사용합니다.

```
# Before (VitePress)
docs/
  pages/
    index.md
    business-overview.md
    market-analysis.md

# After (Starlight)
src/
  content/
    docs/
      index.md
      business-overview.md
      market-analysis.md
```

### 2. 프론트매터 조정

VitePress와 Starlight는 프론트매터 형식이 약간 다릅니다. VitePress의 `sidebar` 설정을 Starlight의 프론트매터 `sidebar` 필드로 마이그레이션했습니다.

```yaml
# Starlight frontmatter
---
title: Business Overview
sidebar:
  order: 1
---
```

### 3. astro.config.mjs 설정

```javascript
import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";

export default defineConfig({
  integrations: [
    starlight({
      title: "Acecore Business Plan",
      defaultLocale: "ja",
      sidebar: [
        {
          label: "Business Plan",
          autogenerate: { directory: "/" },
        },
      ],
    }),
  ],
});
```

### 4. UnoCSS 제거

VitePress 환경에서는 커스텀 스타일링에 UnoCSS를 사용했지만, Starlight는 충분한 내장 기본 스타일을 갖추고 있습니다. `uno.config.ts`와 관련 패키지를 제거하여 의존성을 슬림화했습니다.

## 기존 북마크 — 로컬 검증

빈 폴더에 코드를 `check.mjs` 파일로 저장하고 `node check.mjs` 명령을 실행합니다. Node.js 24.24.0 기본 기능만 사용합니다.

```js
const output = new Set(["/guide/", "/intro/"]);
const redirects = new Map([["/start", "/intro/"]]);
for (const old of ["/guide/", "/start", "/faq"]) {
  const path = redirects.get(old) ?? old;
  console.log(old, output.has(path) ? path : "missing");
}
```

**실행 결과 (2026-12-21)**

```text
/guide/ /guide/
/start /intro/
/faq missing
```

faq의 본문과 이동 규칙을 확인합니다. 목록을 다시 만들고 도표와 링크가 있는 페이지를 두 URL로 연 뒤 그림 없이도 읽히는지 확인하세요. 플러그인에 따라 기간이 달라집니다.

## Mermaid 다이어그램 CDN 이전

문서에서는 `vitepress-plugin-mermaid`를 사용했습니다. 의존성 관리를 통일하려 이번 Starlight 이전에서는 CDN 로드를 선택했습니다. [공식 플러그인 목록](https://starlight.astro.build/resources/plugins/)에서 확장도 확인할 수 있으며 CDN만 가능한 것은 아닙니다.

그래서 브라우저 측에서 CDN으로 Mermaid를 로딩하는 방식으로 전환했습니다.

### 구현

Starlight의 커스텀 head에 Mermaid CDN 스크립트를 추가합니다:

```javascript
// astro.config.mjs
starlight({
  head: [
    {
      tag: "script",
      attrs: { type: "module" },
      content: `
        import mermaid from 'https://cdn.jsdelivr.net/npm/mermaid@11.16.0/dist/mermaid.esm.min.mjs'
        mermaid.initialize({ startOnLoad: true })
      `,
    },
  ],
});
```

아래 코드 블록은 도표 정의 예시이며 [Mermaid 대상 요소](https://mermaid.js.org/intro/)에 정의를 전달하는 렌더링 처리도 필요합니다:

````markdown
```mermaid
graph TD
    A[Business Plan] --> B[Market Analysis]
    A --> C[Sales Strategy]
    A --> D[Financial Plan]
```
````

### CDN 방식의 이점

- **빌드 의존성 제로**: Mermaid를 npm 패키지로 설치할 필요 없음
- **버전 고정**: 예제는 11.16.0을 지정하며 CDN 사용만으로 최신 버전으로 자동 갱신되지 않음
- **SSR 불필요**: 브라우저에서 렌더링하므로 빌드 시간에 영향 없음

## 마이그레이션 결과

| 항목       | 이전                     | 이후                         |
| ---------- | ------------------------ | ---------------------------- |
| 프레임워크 | VitePress 1.x            | Astro 6 + Starlight          |
| CSS        | UnoCSS                   | Starlight 내장               |
| Mermaid    | vitepress-plugin-mermaid | CDN (jsdelivr)               |
| 빌드 출력  | `docs/.vitepress/dist`   | `dist`                       |
| 배포       | Cloudflare Pages         | Cloudflare Pages (변경 없음) |

프레임워크 통합으로 `astro.config.mjs` 설정 패턴과 배포 설정을 여러 프로젝트에서 공유할 수 있게 되었습니다.
