---
title: "Как добавить Sveltia CMS в Astro: редактирование, изображения и авторизация"
description: "При добавлении Sveltia CMS к Astro начните с часто обновляемых статей, проверьте хранение изображений, публичные URL и перезагрузку при конфликте."
date: 2026-06-07T16:00
lastUpdated: "2026-12-21T17:54:00+09:00"
author: gui
tags: ["Технологии", "CMS", "Astro", "Cloudflare", "Безопасность"]
image: "/images/insights/covers/cms-selection-and-turnstile-cover-v2.webp"
processFigure:
  title: Поток внедрения Sveltia CMS
  description: Админку, аутентификацию, редактируемый контент, медиа и PR-процесс стоит проектировать отдельно.
  steps:
    - title: Добавить админку
      description: Разместить index.html и config.yml в public/admin и загрузить Sveltia CMS.
      icon: i-lucide-layout
      accent: brand
    - title: Настроить GitHub
      description: Заранее определить repo, branch, OAuth Worker и сообщения commit для CMS.
      icon: i-lucide-git-branch
      accent: emerald
    - title: Ограничить область редактирования
      description: Открыть в CMS только блог, авторов, теги и японские source JSON, которые действительно нужно редактировать.
      icon: i-lucide-file-text
      accent: amber
    - title: Автоматизировать эксплуатацию
      description: Использовать main как ветку публикации и связать проверяемые direct commits, Pages deploy и задачи перевода.
      icon: i-lucide-git-pull-request
      accent: slate
compareTable:
  title: До и после CMS
  before:
    label: Ручное редактирование Markdown
    items:
      - Обновлять удобно только тем, кто уверенно пользуется GitHub или редактором
      - Пути изображений, ID авторов и теги вводятся вручную
      - Изменения японского source и переводов легко смешать
      - Цель сохранения и доступные для записи пути могут быть неясны
  after:
    label: Редактирование в Sveltia CMS
    items:
      - Markdown и JSON редактируются через формы в браузере
      - relation, image и select уменьшают число некорректных значений
      - Только CMS commits запускают задачи перевода
      - Same-origin proxy проверяет разрешённый контент и пишет один direct commit в main
callout:
  type: note
  title: Предпосылка статьи
  text: Sveltia CMS — это браузерное приложение администрирования, которое редактирует Markdown и JSON через Git backend. Пример взят из сайта Acecore, но подход применим ко многим Astro-сайтам.
checklist:
  title: Чеклист внедрения
  items:
    - text: Загрузить Sveltia CMS из public/admin/index.html
      checked: true
    - text: Описать GitHub backend и collections в public/admin/config.yml
      checked: true
    - text: Использовать OAuth Worker для нескольких редакторов
      checked: true
    - text: Согласовать media_folder и public_folder с каталогом public в Astro
      checked: true
    - text: Определить, как CMS commits запускают перевод или публикацию
      checked: true
faq:
  title: Частые вопросы
  items:
    - question: Для каких сайтов подходит Sveltia CMS?
      answer: Для статических сайтов, где Markdown или JSON находятся в репозитории, например Astro, Hugo или VitePress. CMS можно добавить без внешней базы данных.
    - question: Можно ли использовать только GitHub Personal Access Token?
      answer: Для локального теста можно, но не следует передавать общий PAT редакторам в рабочей среде. Сейчас Acecore проверяет вход через AcecoreID / Cloudflare Access и связанную учётную запись GitHub, а перед сохранением — право записи в репозиторий. Операции с файлами выполняет отдельное GitHub App сайта. Инструкция по OAuth Worker ниже описывает прежнюю конфигурацию.
    - question: Нужно ли редактировать все языки в CMS?
      answer: Для небольшой команды безопаснее редактировать в CMS только японский source, а переводы обновлять через PR.
articleKind: implementation
---

При добавлении Sveltia CMS к Astro начните с часто обновляемых статей, проверьте хранение изображений, публичные URL и перезагрузку при конфликте. Разделите основу из [Sveltia CMS: Getting Started](https://sveltiacms.app/en/docs/start) и собственную авторизацию и прокси сохранения. Исторические инструкции OAuth отличаются от текущего входа.

## Как запланировать публикацию статьи с изображениями

**2026-12-21** Acecore добавила в Sveltia CMS [собственную функцию планирования](https://github.com/acecore-systems/acecore-net/blob/main/publication/README.md).

1. Заранее загрузите изображение, вставьте его и проверьте предварительный просмотр. Нельзя запланировать загрузку изображения вместе со статьёй или удаление файлов.
2. При сохранении японского оригинала выберите «Запланировать публикацию» и укажите время по Японии. Отдельно проверьте дату, отображаемую в статье.
3. Проверьте текст и время в разделе «Черновики и запланированные публикации». Для отмены выберите «Вернуть в черновики» до начала обработки.

Команда «Опубликовать сейчас» запускает сборку после записи в `main`. Черновики и запланированные статьи хранятся в отдельной ветке. В публичном репозитории её может прочесть любой, поэтому не храните там закрытые материалы.

## Прежняя конфигурация

**Обновление от 26 сентября 2026 года:** Описанный ниже вход через GitHub OAuth Worker относится к первоначальной схеме. В коде, объединённом в сентябре, корпоративный сайт проверяет личность AcecoreID / Cloudflare Access, привязанный GitHub ID и право записи непосредственно перед сохранением. Отдельная GitHub App по-прежнему записывает данные в репозиторий после проверки путей, содержимого и текущего HEAD и создаёт commit напрямую в `main`. OpenAI Batch и PR переводов остаются отдельным путём. См. [объединённый PR #251](https://github.com/acecore-systems/acecore-net/pull/251).

Sveltia CMS полезна, когда статическому сайту нужна удобная админка, но переносить контент во внешнюю базу данных не хочется. В этой статье описано, как мы внедрили Sveltia CMS на Astro-сайте Acecore и какие проблемы исправили позже по итогам PR и commit.

> **Обновлено 28 июля 2026 года:** сохранения CMS в тот период после синхронной проверки записываются прямо в `main` одним commit с префиксом `cms:`. GitHub OAuth проверяет редактора и актуальное право записи, а установленная только в `acecore-net` GitHub App выполняет операции с репозиторием. До записи проверяются JSON/Markdown schema, сигнатура изображения, активные HTML/URL и expected HEAD.

Заголовок намеренно простой: **Руководство по внедрению Sveltia CMS**. Это не сравнение CMS, а практический ориентир для внедрения на другом сайте.

## Когда Sveltia CMS подходит

Sveltia CMS не владеет отдельной базой данных и не отдаёт контент через отдельный API. Это SPA в браузере, которое редактирует файлы репозитория через GitHub backend.

Она хорошо подходит, если:

- контент хранится как Markdown или JSON в репозитории
- изменения статей, авторов, тегов и текстов страниц нужно ревьюить как Git diff
- не хочется добавлять базу данных или отдельный сервис администрирования
- изображения можно хранить в `public/uploads`
- CMS-сохранение должно сразу запускать публикацию, а изменения кода должны оставаться защищены Pull Request

Если нужны сложные права, развитое планирование публикаций, большая медиатека или редактирование realtime-данных, лучше рассмотреть полноценную headless CMS.

## Общая архитектура

```text
public/admin/index.html
  -> загружает @sveltia/cms из CDN

public/admin/config.yml
  -> описывает GitHub backend, collections и media folders

workers/sveltia-cms-auth
  -> Cloudflare Worker для GitHub OAuth

main branch
  -> единственный источник для production

CMS save proxy
  -> проверяет пути и содержимое и пишет cms:-commit с expected HEAD в main

.github/workflows/submit-openai-translation-batch.yml
  -> в течение 15 минут объединяет обновления японского источника и отправляет их в OpenAI Batch
```

Админская страница — только начало. Аутентификация, пути медиа, preview branches, переводы и стратегия merge тоже становятся частью CMS-дизайна.

## 1. Разместить админку в `public/admin`

В Astro каталог `public` публикуется как статические файлы. Документация Sveltia CMS также указывает `public` как static folder для Astro, Next.js, Nuxt, Remix и VitePress.

```html
<!doctype html>
<html lang="ru">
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

Не стоит добавлять лишний CSS или `type="module"` без причины. Стили интерфейса уже включены в JavaScript bundle.

Acecore использует ручную инициализацию для явной настройки backend. Ветка публикации остаётся `main` во всех окружениях.

```javascript
CMS.init({
  config: {
    backend: {
      branch: "main",
    },
  },
});
```

## 2. Настроить GitHub backend

Минимум — `backend.name` и `backend.repo`. Для production также стоит заранее определить branch, OAuth и сообщения commit.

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

Оставьте `main` веткой публикации и направляйте чтение и сохранение через same-origin proxy. Перед каждым сохранением proxy повторно проверяет право GitHub-пользователя на запись, использует установленное только в `acecore-net` GitHub App для доступа к репозиторию и проверяет пути, содержимое и последний HEAD `main`, прежде чем создать один direct commit.

По состоянию на 20 июля 2026 года Editorial Workflow не реализован в Sveltia CMS. Настройка Decap CMS `publish_mode: editorial_workflow` не заставляет Sveltia CMS автоматически создавать временные ветки или PR.

Постоянная ветка вроде `cms-content` требует непрерывной синхронизации и повышает риск конфликтов или неверной настройки источника deploy. Acecore сохраняет `main` единственным источником истины и отклоняет параллельные обновления через `expectedHeadOid`.

## 3. Добавить OAuth Worker

Personal Access Token подходит для теста, но не для нескольких редакторов. Acecore использует Sveltia CMS Authenticator на Cloudflare Workers и указывает его как `base_url`.

Callback URL в GitHub OAuth App указывает на `/callback` Worker. В Worker задаются `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` и при необходимости `ALLOWED_DOMAINS`.

Это не то же самое, что Turnstile. OAuth защищает вход в CMS, а Turnstile защищает формы или API комментариев от ботов.

## 4. Заранее определить папку медиа

Sveltia CMS может сохранять медиа в репозитории. Для Astro практичная настройка такая:

```yaml
media_folder: public/uploads
public_folder: /uploads
```

Acecore позже исправила этот момент в [PR #116](https://github.com/acecore-systems/acecore-net/pull/116). Путь в репозитории и публичный URL нужно выбирать одновременно при внедрении CMS.

## 5. Разделить collections

| collection | Цель                           | Правило                                           |
| ---------- | ------------------------------ | ------------------------------------------------- |
| `blog`     | `src/content/blog/*.md`        | Редактировать только японские source-статьи       |
| `authors`  | `src/content/authors/*.json`   | Редактировать профили и локализованные имена      |
| `tags`     | `src/content/tags/*.json`      | Редактировать теги и локализованные имена         |
| page text  | `src/i18n/source/ja/**/*.json` | Редактировать японские source-тексты страниц и UI |

Не обязательно открывать в CMS все переведённые Markdown-файлы. Acecore считает японский source каноническим, а переводы обновляет через [Как вести многоязычный блог с Sveltia CMS](/ru/blog/copilot-translation-pipeline/).

## 6. Использовать relation и select

Теги лучше выбирать через relation, а не вводить свободным текстом.

```yaml
- name: tags
  label: Теги
  widget: relation
  collection: tags
  value_field: name
  display_fields: ["{{name}} ({{id}})"]
  search_fields: [name, id]
  multiple: true
  required: false
```

Авторы, иконки и стили уведомлений работают по той же логике. Хорошая CMS не только позволяет редактировать, но и мешает сохранить плохие значения.

## 7. Редактировать японские source JSON

Тексты фиксированных страниц тоже можно отдать в CMS. Acecore хранит японский source в `src/i18n/source/ja/**/*.json`.

Урок простой: не добавлять все поля сразу. `config.yml` быстро растёт. Начните с блога, авторов, тегов, объявлений и часто меняющихся страниц.

## 8. Хранить writer credentials только в production

Client ID, installation ID и private key GitHub App настраиваются только в production-окружении Cloudflare Pages. Preview не получает writer credentials, поэтому чтение и запись репозитория там отключены. Контент сохраняется и публикуется только через production `/admin/`, а Pages preview используется для обычных PR кода и конфигурации.

```javascript
CMS.init({
  config: {
    backend: {
      branch: "main",
    },
  },
});
```

## 9. Проверять и публиковать напрямую через save proxy

Same-origin save proxy синхронно проверяет разрешённую область и содержимое и создаёт ровно один commit в `main`.

```yaml
backend:
  name: github
  repo: owner/repository
  branch: main
  api_root: /admin/api/github
  graphql_api_root: /admin/api/graphql
```

GitHub OAuth непосредственно перед сохранением повторно проверяет редактора и его право записи. Короткоживущий installation token GitHub App, установленной только в `acecore-net`, выполняет чтение и запись. Допускаются только разрешённый контент и изображения; SVG и PDF отклоняются.

Сохранение использует начальный HEAD как `expectedHeadOid`; конкурентное изменение возвращает 409. При потере ответа GitHub операция считается успешной только при совпадении marker запроса, parent SHA, всех путей и blob SHA.

Прямой commit сохраняет subject вида `cms: create ...` или `cms: update ...`. Тот же push GitHub App запускает Pages deploy и задачу перевода. Код, schema, workflows, конфигурация CMS и переводы по-прежнему проходят через PR и CI.

<figure class="article-diagram" data-layout="boundary" data-tone="violet" data-count="2" aria-labelledby="diagram-cms-selection-and-turnstile">
  <figcaption>
    <strong id="diagram-cms-selection-and-turnstile">Сохранение CMS и изменения кода проходят по разным путям</strong>
    <span>Разрешенные материалы и изображения проверяются до сохранения; код и конфигурация идут по обычному пути PR/CI.</span>
  </figcaption>
  <ol class="article-diagram__nodes">
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">1</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 3h10l4 4v14H5z"/><path d="M15 3v5h5M8 12l2 2 5-5"/></svg></span>
      <strong>Прокси сохранения CMS</strong>
      <span>Проверяет разрешенные материалы и изображения до commit; при конфликте требуется перезагрузка.</span>
    </li>
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">2</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M6 4v6a3 3 0 0 0 3 3h6a3 3 0 0 1 3 3v4"/><path d="M18 4v3a3 3 0 0 1-3 3H9a3 3 0 0 0-3 3v7"/></svg></span>
      <strong>Обычный путь PR/CI</strong>
      <span>Код, schema, workflow и переводы не проходят через CMS.</span>
    </li>
  </ol>
</figure>

## 10. Перевод только для CMS commits

[PR #98](https://github.com/acecore-systems/acecore-net/pull/98) добавил `--cms-only`, чтобы push-triggered задачи перевода создавались только для CMS commits.

```javascript
function isCmsCommitSubject(subject) {
  return /^cms: (create|update|delete) /.test(subject || "");
}
```

`cms:` — это контракт workflow, а не декоративный префикс.

## 11. Отдельный CSP для `/admin`

Админка подключается к CDN, GitHub API, OAuth Worker и blob URL. Поэтому Acecore задаёт отдельный CSP для `/admin/*` и помечает эту область как `noindex`.

## Turnstile отдельно

Старая версия статьи смешивала CMS и Cloudflare Turnstile. Это размывало тему.

Sveltia CMS — про GitHub backend, OAuth, collections, медиа и PR. Turnstile — про защиту форм или API от ботов. Это разные уровни.

## Уроки из PR и commit

- При смене CMS нужно обновлять статьи и внутренние ссылки.
- OAuth должен быть частью реального setup, а не задачей на потом.
- Пути медиа нужно зафиксировать до загрузок.
- `config.yml` лучше расширять постепенно.
- `cms:` — контракт автоматизации.
- Writer credentials находятся только в production; preview без доступа к репозиторию используется для обычных PR кода и конфигурации.

## Минимальная отправная точка

```text
public/admin/index.html
public/admin/config.yml
public/admin/init.js
public/admin/runtime-config.js
```

Затем добавляйте relation для авторов и тегов, изображения, source JSON, синхронную проверку direct publish и задачи перевода.

## Область CMS — Локальная проверка

В пустой папке сохраните код как `check.mjs` и выполните `node check.mjs`. Достаточно встроенных средств Node.js 24.24.0.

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

**Результат запуска (2026-12-21)**

```text
src/content/blog/news.md article
src/content/blog/en/news.md review
src/pages/home.astro review
```

Проверьте нормализованные пути Git. При появлении переводов или шаблонов сузьте коллекцию и отдельно проверьте права.

## Ссылки

- [Sveltia CMS Getting Started](https://sveltiacms.app/en/docs/start)
- [Sveltia CMS GitHub Backend](https://sveltiacms.app/en/docs/backends/github)
- [Sveltia CMS Editorial Workflow (не реализован)](https://sveltiacms.app/en/docs/workflows/editorial)
- [Sveltia CMS Internal Media Storage](https://sveltiacms.app/en/docs/media/internal)
- [Sveltia CMS Manual Initialization](https://sveltiacms.app/en/docs/api/initialization)
- [Sveltia CMS Authenticator](https://github.com/sveltia/sveltia-cms-auth)

## Итог

Sveltia CMS легко положить в `public/admin`, но production-внедрение требует решений о branch, OAuth, media folders, source language, workflow переводов и merge strategy. Когда эти правила понятны, Astro-сайт остаётся статическим и лёгким, но получает рабочий процесс обновления контента.
