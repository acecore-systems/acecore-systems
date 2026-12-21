---
title: "Migrate VitePress to Starlight: Markdown, URL, and Mermaid checks"
description: "Decide whether to align documentation with Astro, then check Markdown locations, frontmatter, old URLs, Mermaid rendering, and CDN dependencies using a March 2026 migration example."
date: 2026-03-15T00:00
author: gui
tags: ["Technology", "Astro", "Starlight"]
image: "/images/insights/covers/vitepress-to-starlight-migration-cover-v2.webp"
processFigure:
  title: Migration Flow
  steps:
    - title: Current State Analysis
      description: Assessed the VitePress + UnoCSS configuration.
      icon: i-lucide-search
    - title: Starlight Setup
      description: Restructured the project with Astro + Starlight.
      icon: i-lucide-star
    - title: Content Migration
      description: Adjusted Markdown file placement and frontmatter.
      icon: i-lucide-file-text
    - title: Mermaid CDN Migration
      description: Eliminated plugin dependency by rendering diagrams via CDN.
      icon: i-lucide-git-branch
compareTable:
  title: Before and After Migration
  before:
    label: VitePress + UnoCSS
    items:
      - Vue-based SSG
      - Styled with UnoCSS
      - Mermaid via plugin
      - Separate tech stack from the Astro project
  after:
    label: Astro + Starlight
    items:
      - Astro-based SSG
      - Starlight's built-in styling
      - Mermaid via CDN
      - Unified framework with the main site
faq:
  title: FAQ
  items:
    - question: What are the benefits of migrating from VitePress to Starlight?
      answer: If your main site runs on Astro, unifying the framework reduces learning costs, simplifies dependency management, and improves configuration consistency. You can also consolidate build pipelines.
    - question: How are Mermaid diagrams rendered?
      answer: "We loaded Mermaid from jsdelivr and supplied diagram definitions to target elements. This removes the Mermaid npm dependency, but CDN availability and version compatibility still need checks."
    - question: How much effort does the migration take?
      answer: The main tasks are converting the directory structure (docs/ → src/content/docs/) and adjusting frontmatter. Since the content itself is Markdown, it can be reused as-is, making the migration relatively quick.
lastUpdated: "2026-12-21T09:45:00+09:00"
articleKind: implementation
---

Here's a walkthrough of migrating a VitePress documentation site to Astro + Starlight. If your main site runs on Astro, unifying your docs under Starlight simplifies operations. We also cover migrating Mermaid diagrams to CDN.

## Check compatibility on one page before migrating

First move one page containing headings, internal links, code, and Mermaid, then compare generated URLs and diagrams. A CDN import alone does not necessarily turn a Markdown code block into a Mermaid target. The rendering path must pass definitions to class="mermaid" elements; inspect generated HTML before migrating everything.

[Starlight：Markdown and HTML authoring specifications](https://starlight.astro.build/guides/authoring-content/)

## Why Unify Frameworks?

Using different frameworks for the main site and documentation site creates the following problems:

- **Doubled learning costs**: You need to understand both VitePress and Astro specifications
- **Scattered dependencies**: npm package updates managed across two separate systems
- **Configuration inconsistency**: ESLint, Prettier, deploy settings, etc. maintained independently

Unifying on Astro + Starlight enables sharing configuration file patterns and troubleshooting knowledge.

## Migration Steps: VitePress to Starlight

### 1. Project Structure Conversion

VitePress places documents in the `docs/` directory, while Starlight uses `src/content/docs/`.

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

### 2. Frontmatter Adjustments

VitePress and Starlight have slightly different frontmatter formats. We migrated VitePress's `sidebar` configuration to Starlight's frontmatter `sidebar` field.

```yaml
# Starlight frontmatter
---
title: Business Overview
sidebar:
  order: 1
---
```

### 3. astro.config.mjs Configuration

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

### 4. Removing UnoCSS

In the VitePress environment, UnoCSS was used for custom styles, but Starlight comes with sufficient built-in default styles. We removed `uno.config.ts` and related packages, slimming down the dependencies.

## Old bookmarks — Local test

In an empty folder, save the code as `check.mjs` and run `node check.mjs`. Only built-in Node.js 24.24.0 features are needed.

```js
const output = new Set(["/guide/", "/intro/"]);
const redirects = new Map([["/start", "/intro/"]]);
for (const old of ["/guide/", "/start", "/faq"]) {
  const path = redirects.get(old) ?? old;
  console.log(old, output.has(path) ? path : "missing");
}
```

**Observed output (2026-12-21)**

```text
/guide/ /guide/
/start /intro/
/faq missing
```

For faq check both missing content and redirect rules. Rebuild the URL list before release. Test a page with diagrams and links via both URLs and read it without diagrams. Custom plugins affect migration time.

## Mermaid Diagram CDN Migration

The documents used VitePress’s `vitepress-plugin-mermaid`. We chose CDN loading in Starlight to align dependency management. See the [official plugin list](https://starlight.astro.build/resources/plugins/) for extensions; CDN loading is not the only option.

So we switched to loading Mermaid from a CDN on the browser side.

### Implementation

Add the Mermaid CDN script to Starlight's custom head:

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

The code block below defines a diagram. Rendering also needs a path that supplies it to [Mermaid target elements](https://mermaid.js.org/intro/):

````markdown
```mermaid
graph TD
    A[Business Plan] --> B[Market Analysis]
    A --> C[Sales Strategy]
    A --> D[Financial Plan]
```
````

### Benefits of the CDN Approach

- **Zero build dependencies**: Mermaid as an npm package is no longer needed
- **Pin the version**: The example selects 11.16.0; using a CDN does not automatically update it to the latest release
- **No SSR required**: Rendered in the browser, so no impact on build time

## Migration Results

| Item         | Before                   | After                        |
| ------------ | ------------------------ | ---------------------------- |
| Framework    | VitePress 1.x            | Astro 6 + Starlight          |
| CSS          | UnoCSS                   | Starlight built-in           |
| Mermaid      | vitepress-plugin-mermaid | CDN (jsdelivr)               |
| Build output | `docs/.vitepress/dist`   | `dist`                       |
| Deployment   | Cloudflare Pages         | Cloudflare Pages (unchanged) |

By unifying frameworks, `astro.config.mjs` configuration patterns and deployment settings can be shared across multiple projects.
