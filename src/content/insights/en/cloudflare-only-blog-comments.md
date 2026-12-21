---
title: "Build Astro Blog Comments with Cloudflare Only"
description: "How we added comments to an Astro blog without an external comment service, using only Cloudflare Pages Functions, D1, Turnstile, and Wrangler configuration."
date: 2026-06-07T18:00
author: gui
tags: ["Technology", "Cloudflare", "Astro", "Security", "Website"]
image: /images/insights/covers/cloudflare-only-blog-comments-cover-v1.webp
callout:
  type: tip
  title: No external comment service
  text: "A static Astro site can still own its comment system. Cloudflare Pages Functions handle the API boundary, D1 stores comments, Turnstile protects submissions, and Wrangler keeps environment bindings reviewable."
processFigure:
  eyebrow: Cloudflare Comments
  title: Architecture for a comment feature built only with Cloudflare
  description: "Astro renders the UI, Cloudflare Pages Functions form the API boundary, and D1 and Turnstile are connected as Cloudflare components."
  variant: inline
  steps:
    - title: Place the UI in Astro
      description: "Place the comment list, submission form, and Turnstile widget below each article."
      icon: i-lucide-message-square-text
      accent: brand
    - title: Receive requests in a Pages Function
      description: "`/api/comments` handles GET/POST/OPTIONS, input validation, and CORS."
      icon: i-lucide-cloud
      accent: slate
    - title: Store data in D1
      description: "Use the `COMMENTS_DB` binding to store comments, hashes, and creation times in SQLite-compatible D1."
      icon: i-lucide-database
      accent: emerald
    - title: Protect it with Turnstile
      description: "Validate Cloudflare Turnstile tokens server-side and check the hostname allowlist."
      icon: i-lucide-shield-check
      accent: amber
compareTable:
  title: Differences between an external comment service and an in-house Cloudflare implementation
  before:
    label: External comment service
    items:
      - "Fast to adopt, but the UI, data location, terms, and rendering speed depend on the service"
      - "External scripts and iframes can easily affect article loading"
      - "Multilingual UI and visual consistency with the site are often constrained"
      - "Comment handling, deletion, and migration depend on the service specification"
  after:
    label: Built only with Cloudflare
    items:
      - "Pages Functions, D1, and Turnstile provide both the API and storage"
      - "Astro HTML and CSS can fit naturally into the site design"
      - "Wrangler configuration can align the D1 binding with the Cloudflare database name"
      - "You decide the spam controls, deletion process, and scope of stored personal information"
checklist:
  title: Decisions to make before implementation
  items:
    - text: "Keep comments in the site's Cloudflare architecture instead of entrusting them to an external service"
      checked: true
    - text: "Use D1 for storage and Cloudflare Pages Functions as the API boundary"
      checked: true
    - text: "Always validate Turnstile tokens server-side"
      checked: true
    - text: "Reject URLs, email addresses, HTML, Markdown links, and promotional wording before submission"
      checked: true
    - text: "Align the D1 database name and COMMENTS_DB binding with the Cloudflare configuration"
      checked: true
linkCards:
  - href: /en/insights/cloudflare-pages-security/
    title: Cloudflare Pages Security Settings
    description: "Security headers and Cloudflare Pages delivery for a static site."
    icon: i-lucide-shield
  - href: /en/blog/cms-selection-and-turnstile/
    title: Sveltia CMS Setup Guide
    description: "How we added Sveltia CMS and related Cloudflare pieces."
    icon: i-lucide-badge-check
  - href: /en/blog/astro-ai-contact-chat/
    title: AI Contact Chat on Astro
    description: "Another Pages Functions API boundary used on the same site."
    icon: i-lucide-bot
faq:
  title: FAQ
  items:
    - question: Why not use an external comment widget?
      answer: "External widgets are quick, but UI, data ownership, script loading, moderation, and migration all depend on the service. This implementation keeps those decisions inside the site."
    - question: Is D1 enough for comments?
      answer: "For post_slug based reads, created_at ordering, duplicate checks, and soft deletion, D1 is a good fit. Larger community features need a broader design."
    - question: Is client-side Turnstile enough?
      answer: "No. The Pages Function must verify the Turnstile token with Cloudflare Siteverify before writing to D1."
lastUpdated: "2026-12-21T09:45:00+09:00"
articleKind: implementation
---

Choose custom blog comments based on your ability to handle approval and deletion, not storage alone. An external service suits delegated moderation; D1 suits custom UI and storage policies. For the first submission test, follow [Cloudflare Turnstile: Server-side Validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) and verify failed validation creates no database record.

Static sites usually avoid server-side state. Comments are the moment that rule becomes inconvenient.

For Acecore, we did not add an external comment SaaS or embedded widget. The implementation in [PR #101](https://github.com/acecore-systems/acecore-net/pull/101) keeps the whole feature inside Cloudflare:

- Astro renders the comment UI.
- Cloudflare Pages Functions expose `/api/comments`.
- Cloudflare D1 stores comments.
- Cloudflare Turnstile protects POST requests.
- `wrangler.jsonc` defines the `COMMENTS_DB` binding.

That is the main point: **the comment feature is not a third-party island inside the page**. It uses the same Cloudflare boundary as the rest of the static site.

## Architecture

The implementation has a small surface area.

| Layer          | File or service                            |
| -------------- | ------------------------------------------ |
| UI             | `src/components/BlogComments.astro`        |
| Page placement | `src/views/BlogPostPage.astro`             |
| API            | `functions/api/comments.ts`                |
| Storage        | D1 binding `COMMENTS_DB`                   |
| Bot protection | Cloudflare Turnstile                       |
| Schema         | `migrations/0001_create_blog_comments.sql` |

The UI fetches comments with `GET /api/comments?slug=...&locale=...` and submits with `POST /api/comments`.

The Pages Function validates origin, payload, Turnstile, rate limits, duplicates, and blocked content before inserting into D1.

## Why D1

Comments are relational enough to benefit from SQL:

- select by `post_slug`
- order by `created_at`
- hide rows with `deleted_at`
- count recent rows by `client_hash`
- detect duplicate `body_hash` values

The schema stores a soft delete timestamp instead of physically removing rows. That keeps moderation simple: visible comments are rows where `deleted_at IS NULL`.

Cloudflare D1 supports prepared statements from Workers and Pages Functions. Using `prepare(...).bind(...)` keeps comment input out of raw SQL strings.

## Wrangler As The Contract

Bindings are defined in `wrangler.jsonc`.

```jsonc
{
  "d1_databases": [
    {
      "binding": "COMMENTS_DB",
      "database_name": "acecore-comments",
    },
  ],
  "env": {
    "production": {
      "d1_databases": [
        {
          "binding": "COMMENTS_DB",
          "database_name": "acecore-comments",
        },
      ],
    },
  },
}
```

The important part is keeping the binding name stable while pointing every environment at the single D1 database, `acecore-comments`.

Cloudflare Pages documentation treats Wrangler configuration as the source of truth for a Pages project, which is exactly what we want for reviewable infrastructure changes.

## Turnstile Must Be Verified Server-Side

The widget in the browser is only the beginning. The Pages Function sends the token to Cloudflare Siteverify with the secret key.

It also checks the hostname returned by the verification result. This matters for preview URLs and for preventing tokens from an unexpected hostname from being accepted.

## Spam Controls

The first version is intentionally strict.

It rejects:

- URLs
- email addresses
- HTML tags
- Markdown links
- repeated-character spam
- common promotional terms
- honeypot field submissions

It also applies in-memory rate limits and persistent D1-backed limits. The persistent limit uses a salted hash of IP and User-Agent instead of storing raw values.

## SEO And Search

The comment UI is marked with `data-pagefind-ignore`, and comments are loaded client-side. That means comments are not treated as indexed article content.

For a corporate blog, that is intentional. The article body is reviewed content; comments are interaction. If comments should become searchable content, they need approval and static rendering as a separate design.

## Comment visibility — Local test

In an empty folder, save the code as `check.mjs` and run `node check.mjs`. Only built-in Node.js 24.24.0 features are needed.

```js
const rows = [
  { id: 1, post: "a", state: "pending" },
  { id: 2, post: "a", state: "approved" },
  { id: 3, post: "b", state: "approved" },
];
for (const post of ["a", "c"]) {
  console.log(
    post,
    rows
      .filter((r) => r.post === post && r.state === "approved")
      .map((r) => r.id),
  );
}
```

**Observed output (2026-12-21)**

```text
a [ 2 ]
c []
```

Only comment 2 belongs on article a. If 1 appears check approval, if 3 appears check the article filter. Enforce both on the server.

## Summary

External comment services are convenient, but they are not the only option.

If a site already runs on Cloudflare Pages, a lightweight comment feature can live entirely inside Cloudflare: Pages Functions for the API, D1 for storage, Turnstile for abuse prevention, and Wrangler for bindings.

That keeps UI, data, security boundaries, and infrastructure configuration under the same operational model as the site itself.

## References

- [Cloudflare Pages: Configuration](https://developers.cloudflare.com/pages/functions/wrangler-configuration/)
- [Cloudflare Pages Functions: Bindings](https://developers.cloudflare.com/pages/functions/bindings/)
- [Cloudflare D1: Prepared statement methods](https://developers.cloudflare.com/d1/worker-api/prepared-statements/)
- [Cloudflare D1: Wrangler commands](https://developers.cloudflare.com/d1/wrangler-commands/)
- [Cloudflare Turnstile: Server-side validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)
- [Cloudflare Turnstile: Any Hostname](https://developers.cloudflare.com/turnstile/additional-configuration/hostname-management/any-hostname/)
- [PR #101: Cloudflare comments](https://github.com/acecore-systems/acecore-net/pull/101)
