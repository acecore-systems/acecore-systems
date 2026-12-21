---
title: "Astro에 Sveltia CMS 도입하기: 편집·이미지·인증 설계"
description: "Astro에 Sveltia CMS를 도입할 때는 자주 갱신하는 글부터 collection으로 만들고 이미지 저장 위치, 공개 URL, 충돌 시 재로드를 확인하세요."
date: 2026-06-07T16:00
lastUpdated: "2026-12-21T17:54:00+09:00"
author: gui
tags: ["기술", "CMS", "Astro", "Cloudflare", "보안"]
image: "/images/insights/covers/cms-selection-and-turnstile-cover-v2.webp"
processFigure:
  title: Sveltia CMS 도입 흐름
  description: 관리 화면, 인증, 편집 대상, 미디어, PR 운영을 각각 분리해 설계합니다.
  steps:
    - title: 관리 화면 배치
      description: public/admin 아래에 index.html과 config.yml을 두고 Sveltia CMS를 로드합니다.
      icon: i-lucide-layout
      accent: brand
    - title: GitHub backend 설정
      description: repo, branch, OAuth Worker, CMS commit message를 먼저 정합니다.
      icon: i-lucide-git-branch
      accent: emerald
    - title: 편집 범위 제한
      description: 블로그, 작성자, 태그, 일본어 source JSON처럼 CMS에서 다룰 파일만 collection으로 노출합니다.
      icon: i-lucide-file-text
      accent: amber
    - title: 운영 자동화
      description: main을 publication branch로 사용하고 검증된 direct commit, Pages deploy, 번역 PR task를 연결합니다.
      icon: i-lucide-git-pull-request
      accent: slate
compareTable:
  title: CMS 도입 전후
  before:
    label: Markdown 직접 편집
    items:
      - GitHub나 에디터에 익숙한 사람만 쉽게 수정할 수 있음
      - 이미지 경로, 작성자 ID, 태그명을 수동 입력하기 쉬움
      - 일본어 source와 번역 파일 수정 범위가 섞이기 쉬움
      - 저장 대상과 쓰기 가능한 경로가 불명확해질 수 있음
  after:
    label: Sveltia CMS 편집
    items:
      - 브라우저 폼에서 Markdown과 JSON을 편집할 수 있음
      - relation, image, select로 잘못된 값을 줄임
      - CMS commit만 번역 PR task를 트리거함
      - same-origin proxy가 허용된 내용을 검증하고 main에 direct commit 하나를 저장함
callout:
  type: note
  title: 이 글의 전제
  text: Sveltia CMS는 브라우저에서 동작하는 관리 앱이며 Git backend를 통해 저장소의 Markdown과 JSON을 편집합니다. Acecore 사이트 사례를 사용하지만, 많은 Astro 정적 사이트에 적용할 수 있습니다.
checklist:
  title: 도입 체크리스트
  items:
    - text: public/admin/index.html에서 Sveltia CMS 로드
      checked: true
    - text: public/admin/config.yml에 GitHub backend와 collections 정의
      checked: true
    - text: 여러 사용자가 편집한다면 OAuth Worker 사용
      checked: true
    - text: media_folder와 public_folder를 Astro public 디렉터리에 맞춤
      checked: true
    - text: CMS commit이 번역 또는 배포 workflow를 어떻게 트리거할지 결정
      checked: true
faq:
  title: 자주 묻는 질문
  items:
    - question: Sveltia CMS는 어떤 사이트에 적합한가요?
      answer: Markdown이나 JSON이 저장소에 있는 정적 사이트에 잘 맞습니다. Astro, Hugo, VitePress처럼 콘텐츠를 Git으로 관리하는 사이트라면 외부 DB 없이 CMS를 추가할 수 있습니다.
    - question: GitHub Personal Access Token만으로도 되나요?
      answer: 로컬 테스트에는 사용할 수 있지만 운영 편집용 PAT를 여러 사람과 공유해서는 안 됩니다. 현재 Acecore는 AcecoreID / Cloudflare Access 로그인 사용자와 연결된 GitHub ID를 확인하고, 저장 직전에 저장소 쓰기 권한을 검사합니다. 파일 작업은 사이트 전용 GitHub App이 담당합니다. 아래 OAuth Worker 절차는 이전 구성의 기록입니다.
    - question: 다국어 사이트는 모든 언어를 CMS에서 편집해야 하나요?
      answer: 작은 팀에서는 일본어 source만 CMS에서 편집하고 번역은 PR로 반영하는 편이 안전합니다. 모든 언어를 노출하면 리뷰와 오래된 번역 감지가 어려워집니다.
articleKind: implementation
---

Astro에 Sveltia CMS를 도입할 때는 자주 갱신하는 글부터 collection으로 만들고 이미지 저장 위치, 공개 URL, 충돌 시 재로드를 확인하세요. [Sveltia CMS: Getting Started](https://sveltiacms.app/en/docs/start)의 기본 구성과 사이트 고유 인증·저장 proxy를 따로 설계하세요. 아래 이전 OAuth 절차는 현재 로그인 방식과 다릅니다.

## 이미지가 있는 글을 예약 공개하는 방법

**2026-12-21** 에이스코어는 Sveltia CMS에 [자체 예약 기능](https://github.com/acecore-systems/acecore-net/blob/main/publication/README.md)을 추가했습니다.

1. 이미지를 먼저 업로드한 뒤 본문에 삽입하고 미리 보기를 확인합니다. 이미지 업로드를 글과 함께 예약하거나 파일 삭제를 예약할 수는 없습니다.
2. 일본어 원고를 저장할 때 ‘예약 공개’를 선택하고 일본 표준시로 시각을 지정합니다. 글에 표시할 날짜는 별도로 확인합니다.
3. ‘초안 및 예약 공개’에서 본문과 시각을 확인합니다. 취소하려면 처리가 시작되기 전에 ‘초안으로 되돌리기’를 선택합니다.

‘즉시 공개’는 `main`에 저장한 뒤 빌드를 시작합니다. 초안과 예약 글은 별도 브랜치를 사용합니다. 공개 저장소에서는 누구나 이 브랜치를 읽을 수 있으므로 기밀 자료는 저장하지 마세요.

## 이전 구성

**2026년 9월 26일 추가:** 아래의 GitHub OAuth Worker 로그인 절차는 초기 도입 당시의 기록입니다. 9월에 병합된 기업 사이트 코드에서는 로그인한 AcecoreID / Cloudflare Access 신원, 연결된 GitHub ID, 저장 직전 repository 쓰기 권한을 확인합니다. 사이트 전용 GitHub App은 허용 경로·내용·현재 HEAD를 검사한 뒤 계속 repository 쓰기를 담당하며 `main`에 직접 커밋합니다. OpenAI Batch 및 번역 PR은 별도 경로입니다. [병합된 PR #251](https://github.com/acecore-systems/acecore-net/pull/251)을 참고하고 아래의 기존 절차는 당시 기록으로 읽어 주세요.

Sveltia CMS는 정적 사이트에 편집 화면을 추가하고 싶지만 외부 데이터베이스를 늘리고 싶지 않을 때 유용합니다. 이 글은 Acecore의 Astro 사이트에 Sveltia CMS를 도입한 방식과, 이후 PR과 commit을 통해 드러난 문제를 어떻게 고쳤는지 정리합니다.

> **2026년 7월 28일 업데이트:** 당시 CMS 저장은 동기 검증 후 하나의 `cms:` commit으로 `main`에 직접 기록됩니다. GitHub OAuth는 편집자와 현재 쓰기 권한을 확인하고, `acecore-net`에만 설치된 GitHub App이 repository 작업을 수행합니다. 저장 전에 JSON/Markdown schema, 이미지 signature, active HTML/URL, expected HEAD를 검사합니다.

제목은 의도적으로 단순하게 **Sveltia CMS 도입 가이드** 로 정했습니다. CMS 비교 글이 아니라, 다른 사이트에 바로 적용할 수 있는 설계 메모입니다.

## Sveltia CMS가 맞는 경우

Sveltia CMS는 별도 데이터베이스와 API를 가진 CMS가 아닙니다. 브라우저에서 동작하는 SPA가 GitHub backend를 통해 저장소 파일을 편집합니다.

다음 조건에 잘 맞습니다.

- 콘텐츠가 Markdown 또는 JSON으로 저장소에 있음
- 기사, 작성자, 태그, 페이지 문구 변경을 Git diff로 리뷰하고 싶음
- 외부 DB나 별도 관리자 서버를 추가하고 싶지 않음
- 이미지를 `public/uploads` 같은 저장소 디렉터리에 둘 수 있음
- CMS 저장 즉시 공개를 시작하되 코드 변경은 계속 Pull Request로 보호하고 싶음

복잡한 권한, 예약 발행, 대량 미디어 관리, 실시간 데이터 편집이 필요하면 다른 headless CMS나 전용 관리자 화면이 더 적합합니다.

## 전체 구조

```text
public/admin/index.html
  -> CDN에서 @sveltia/cms 로드

public/admin/config.yml
  -> GitHub backend, collections, media folder 정의

workers/sveltia-cms-auth
  -> GitHub OAuth용 Cloudflare Worker

main branch
  -> 운영 환경의 유일한 기준

CMS save proxy
  -> 경로와 내용을 검증하고 expected-HEAD가 있는 cms: commit을 main에 기록

.github/workflows/submit-openai-translation-batch.yml
  -> 일본어 source 업데이트를 15분간 묶어 OpenAI Batch에 제출
```

관리 화면을 두는 것만으로는 충분하지 않습니다. 인증, 이미지 경로, preview branch, 번역, merge 방식까지 CMS 설계의 일부입니다.

## 1. `public/admin`에 관리 화면을 둔다

Astro에서는 `public` 아래 파일이 정적 파일로 배포됩니다. Sveltia CMS 공식 문서도 Astro, Next.js, Nuxt, Remix, VitePress의 정적 폴더로 `public`을 안내합니다.

```html
<!doctype html>
<html lang="ko">
  <head>
    <meta charset="utf-8" />
    <meta name="robots" content="noindex,nofollow" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>CMS</title>
  </head>
  <body>
    <script src="https://unpkg.com/@sveltia/cms@0.191.1/dist/sveltia-cms.js"></script>
  </body>
</html>
```

불필요한 CSS나 `type="module"`을 추가하지 않습니다. 현재 CDN bundle은 일반 script로 읽는 구성이 자연스럽습니다.

Acecore에서는 backend를 명시적으로 설정하기 위해 수동 초기화를 사용합니다. publication branch는 모든 환경에서 `main`으로 유지합니다.

```javascript
CMS.init({
  config: {
    backend: {
      branch: "main",
    },
  },
});
```

## 2. GitHub backend 설정

최소 설정은 `backend.name`과 `backend.repo`입니다. 실제 운영에서는 branch, OAuth, commit message도 처음에 정하는 편이 안전합니다.

```yaml
backend:
  name: github
  repo: owner/repository
  branch: main
  base_url: https://your-sveltia-cms-auth-worker.example.workers.dev
  api_root: /admin/api/github
  graphql_api_root: /admin/api/graphql
  auth_methods: [oauth]
  commit_messages:
    create: 'cms: create {{collection}} "{{slug}}"'
    update: 'cms: update {{collection}} "{{slug}}"'
    delete: 'cms: delete {{collection}} "{{slug}}"'
    uploadMedia: 'cms: upload "{{path}}"'
    deleteMedia: 'cms: delete media "{{path}}"'
```

`main`을 publication branch로 유지하고 읽기와 저장을 same-origin proxy로 보냅니다. proxy는 저장할 때마다 GitHub 사용자의 쓰기 권한을 다시 확인하고, `acecore-net`에만 설치된 GitHub App으로 repository에 접근합니다. 변경 경로, 내용, 최신 `main` HEAD를 검증한 뒤 direct commit 하나만 만듭니다.

2026년 7월 20일 기준으로 Sveltia CMS에는 Editorial Workflow가 구현되어 있지 않습니다. Decap CMS의 `publish_mode: editorial_workflow` 설정을 추가해도 Sveltia CMS가 단기 branch나 PR을 자동 생성하지는 않습니다.

`cms-content` 같은 영구 branch는 지속적인 동기화가 필요하며 충돌이나 잘못된 배포 source 설정 위험을 높입니다. Acecore는 `main`을 유일한 기준으로 유지하고 `expectedHeadOid`로 동시 업데이트를 거부합니다.

## 3. OAuth Worker 준비

Personal Access Token은 테스트에는 충분하지만 여러 편집자가 쓰기에는 적합하지 않습니다. Acecore는 Sveltia CMS Authenticator를 Cloudflare Workers에서 실행하고 `base_url`로 설정합니다.

GitHub OAuth App의 callback은 Worker의 `/callback`으로 향합니다. Worker에는 `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, 필요하면 `ALLOWED_DOMAINS`를 설정합니다.

Turnstile과 역할이 다릅니다. CMS 로그인은 GitHub OAuth가 담당하고, 폼이나 댓글 API의 bot 대책은 Turnstile이 담당합니다.

## 4. 이미지 업로드 위치를 먼저 정한다

Sveltia CMS internal media storage는 업로드 파일을 저장소에 저장합니다. Astro에서는 다음 구성이 실용적입니다.

```yaml
media_folder: public/uploads
public_folder: /uploads
```

Acecore는 나중에 [PR #116](https://github.com/acecore-systems/acecore-net/pull/116)에서 이 부분을 수정했습니다. 저장소 경로와 공개 URL은 CMS 도입 시점에 함께 정해야 합니다.

## 5. collection으로 편집 범위 나누기

| collection | 대상                           | 방침                                  |
| ---------- | ------------------------------ | ------------------------------------- |
| `blog`     | `src/content/blog/*.md`        | 일본어 source 기사만 편집             |
| `authors`  | `src/content/authors/*.json`   | 작성자 정보와 다국어 표시명 편집      |
| `tags`     | `src/content/tags/*.json`      | 태그명과 다국어 표시명 편집           |
| page text  | `src/i18n/source/ja/**/*.json` | 페이지와 공통 UI의 일본어 source 편집 |

모든 번역 Markdown을 CMS에 노출할 필요는 없습니다. Acecore는 일본어를 source of truth로 두고, 번역은 [Sveltia CMS로 다국어 블로그를 운영하는 방법](/ko/blog/copilot-translation-pipeline/)으로 반영합니다.

## 6. relation과 select 사용

태그는 자유 입력보다 relation이 안전합니다.

```yaml
- name: tags
  label: 태그
  widget: relation
  collection: tags
  value_field: name
  display_fields: ["{{name}} ({{id}})"]
  search_fields: [name, id]
  multiple: true
  required: false
```

작성자, 아이콘, 공지 tone도 같은 방식으로 제한합니다. CMS의 가치는 편집 가능성뿐 아니라 잘못된 값을 넣기 어렵게 만드는 데 있습니다.

## 7. 일본어 source JSON도 편집

고정 페이지 문구도 CMS화할 수 있습니다. Acecore는 `src/i18n/source/ja/**/*.json`에 일본어 source를 모으고 페이지별로 CMS에 노출합니다.

반성점은 한 번에 모든 필드를 넣지 않는 것입니다. `config.yml`이 급격히 커지면 리뷰와 유지보수가 어려워집니다. 블로그, 작성자, 태그, 공지, 자주 바뀌는 페이지부터 시작하는 편이 좋습니다.

## 8. writer 인증 정보는 production에만 둔다

GitHub App의 client ID, installation ID, private key는 Cloudflare Pages production 환경에만 설정합니다. preview에는 writer 인증 정보를 배포하지 않으며 repository read/write를 비활성화합니다. 콘텐츠 저장과 공개는 production의 `/admin/`에서만 수행하고, Pages preview는 일반 코드 및 설정 PR 확인에 사용합니다.

```javascript
CMS.init({
  config: {
    backend: {
      branch: "main",
    },
  },
});
```

## 9. 저장 proxy로 검증하고 직접 공개하기

same-origin 저장 proxy는 허용 범위와 내용을 동기 검증하고 `main`에 정확히 하나의 commit을 만듭니다.

```yaml
backend:
  name: github
  repo: owner/repository
  branch: main
  api_root: /admin/api/github
  graphql_api_root: /admin/api/graphql
```

GitHub OAuth는 저장 직전에 편집자와 쓰기 권한을 다시 확인합니다. `acecore-net` 전용 GitHub App의 단기 installation token이 repository read/write를 수행합니다. 허용된 content와 image만 저장할 수 있고 SVG와 PDF는 거부합니다.

저장은 편집 시작 HEAD를 `expectedHeadOid`로 사용하며 경쟁 업데이트에는 409를 반환합니다. GitHub 응답이 유실되면 request marker, parent SHA, 전체 path, blob SHA가 모두 일치할 때만 성공으로 복구합니다.

direct commit은 `cms: create ...`, `cms: update ...` 같은 subject를 유지합니다. 같은 GitHub App push가 Pages deploy와 번역 task를 시작합니다. 코드, schema, workflow, CMS 설정, 번역 파일은 계속 PR과 CI를 거칩니다.

<figure class="article-diagram" data-layout="boundary" data-tone="violet" data-count="2" aria-labelledby="diagram-cms-selection-and-turnstile">
  <figcaption>
    <strong id="diagram-cms-selection-and-turnstile">CMS 저장과 코드 변경은 서로 다른 배포 경로를 사용합니다</strong>
    <span>CMS에서 허용한 본문과 이미지는 저장 전에 검증하고, 코드와 설정은 일반 PR/CI 경로로 보냅니다.</span>
  </figcaption>
  <ol class="article-diagram__nodes">
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">1</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 3h10l4 4v14H5z"/><path d="M15 3v5h5M8 12l2 2 5-5"/></svg></span>
      <strong>CMS 저장 proxy</strong>
      <span>허용된 본문과 이미지를 commit 전에 검증하고 충돌 시 다시 불러오도록 합니다.</span>
    </li>
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">2</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M6 4v6a3 3 0 0 0 3 3h6a3 3 0 0 1 3 3v4"/><path d="M18 4v3a3 3 0 0 1-3 3H9a3 3 0 0 0-3 3v7"/></svg></span>
      <strong>일반 PR/CI 경로</strong>
      <span>코드, schema, workflow, 번역은 CMS 경로에서 처리하지 않습니다.</span>
    </li>
  </ol>
</figure>

## 10. CMS commit만 번역 트리거

[PR #98](https://github.com/acecore-systems/acecore-net/pull/98)에서는 `--cms-only`를 추가해 push 기반 번역 PR task가 CMS commit에만 반응하도록 했습니다.

```javascript
function isCmsCommitSubject(subject) {
  return /^cms: (create|update|delete) /.test(subject || "");
}
```

`cms:`는 장식이 아니라 workflow 계약입니다.

## 11. `/admin` 전용 CSP

관리 화면은 CDN, GitHub API, OAuth Worker, blob URL에 접속합니다. 그래서 Acecore는 `/admin/*`에 공개 페이지와 다른 CSP를 적용하고 `noindex`도 설정합니다.

## Turnstile은 분리한다

이 글의 이전 버전은 CMS와 Cloudflare Turnstile을 한 글에 섞었습니다. 지금 보면 주제가 흐려졌습니다.

Sveltia CMS는 GitHub backend, OAuth, collections, media, PR 운영의 문제입니다. Turnstile은 폼이나 댓글 API의 bot 대책입니다. 둘은 같은 보안 운영에 기여하지만 레이어가 다릅니다.

## PR과 commit에서 얻은 교훈

- CMS가 바뀌면 기사와 내부 링크도 함께 업데이트해야 합니다.
- OAuth는 나중 일이 아니라 실제 도입 범위입니다.
- 이미지 경로는 업로드 전에 고정해야 합니다.
- `config.yml`은 단계적으로 확장해야 합니다.
- `cms:`는 자동화 계약입니다.
- writer 인증 정보는 production에만 두고, preview는 repository 접근 없이 일반 코드 및 설정 PR 확인에 사용합니다.

## 최소 시작점

```text
public/admin/index.html
public/admin/config.yml
public/admin/init.js
public/admin/runtime-config.js
```

그 다음 작성자 relation, 태그 relation, 이미지, source JSON, 동기 direct publish 검증, 번역 PR task 순서로 넓히면 됩니다.

## 편집 범위 — 로컬 검증

빈 폴더에 코드를 `check.mjs` 파일로 저장하고 `node check.mjs` 명령을 실행합니다. Node.js 24.24.0 기본 기능만 사용합니다.

```js
const paths = [
  "src/content/blog/news.md",
  "src/content/blog/en/news.md",
  "src/pages/home.astro",
];
for (const path of paths) {
  console.log(
    path,
    /^src\/content\/blog\/[a-z0-9-]+\.md$/.test(path) ? "article" : "review",
  );
}
```

**실행 결과 (2026-12-21)**

```text
src/content/blog/news.md article
src/content/blog/en/news.md review
src/pages/home.astro review
```

정규화된 Git 경로를 확인합니다. 번역이나 템플릿이 포함되면 CMS 컬렉션을 좁히고 권한은 별도로 검사하세요.

## 참고 링크

- [Sveltia CMS Getting Started](https://sveltiacms.app/en/docs/start)
- [Sveltia CMS GitHub Backend](https://sveltiacms.app/en/docs/backends/github)
- [Sveltia CMS Editorial Workflow (미구현)](https://sveltiacms.app/en/docs/workflows/editorial)
- [Sveltia CMS Internal Media Storage](https://sveltiacms.app/en/docs/media/internal)
- [Sveltia CMS Manual Initialization](https://sveltiacms.app/en/docs/api/initialization)
- [Sveltia CMS Authenticator](https://github.com/sveltia/sveltia-cms-auth)

## 정리

Sveltia CMS를 `public/admin`에 두는 것은 쉽습니다. 하지만 운영하려면 저장 branch, OAuth, media folder, source 언어 정책, 번역 workflow, merge 전략까지 정해야 합니다. 이 규칙이 명확하면 Astro 정적 사이트의 가벼움을 유지하면서도 실제로 쓰기 쉬운 콘텐츠 운영을 만들 수 있습니다.
