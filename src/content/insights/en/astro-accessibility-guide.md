---
title: "Practical Accessibility Improvements for an Astro Site"
description: "Prioritize Astro accessibility work around a task users need to complete, such as a contact form."
date: 2026-03-25T12:00
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
tags: ["Technology", "Astro", "Accessibility"]
image: "/images/insights/covers/astro-accessibility-guide-cover-v2.webp"
callout:
  type: info
  title: Accessibility Is UX Improvement for Everyone
  text: "Accessibility is not just for people with disabilities. Keyboard navigation, contrast, and focus indicators directly improve usability for all users. The more you invest in accessibility, the better your overall site quality becomes."
processFigure:
  title: Accessibility Improvement Workflow
  steps:
    - title: Automated Testing
      description: Use axe DevTools and Lighthouse to identify machine-detectable issues.
      icon: i-lucide-scan
    - title: Manual Testing
      description: Try navigating with keyboard and screen reader yourself.
      icon: i-lucide-hand
    - title: Fix
      description: Add aria attributes, fix contrast, and add focus styles.
      icon: i-lucide-wrench
    - title: Re-test
      description: Confirm a score of 100 on PageSpeed Accessibility.
      icon: i-lucide-check-circle
checklist:
  title: Accessibility improvements recorded at the time
  items:
    - text: Text contrast ratio is 4.5:1 or higher (3:1 for large text)
      checked: true
    - text: All interactive elements have focus-visible styles
      checked: true
    - text: Decorative icons have aria-hidden="true"
      checked: true
    - text: External links have screen reader notifications
      checked: true
    - text: Forms have inline validation with aria-invalid integration
      checked: true
    - text: Images have width/height attributes (CLS prevention)
      checked: true
    - text: List elements have role="list" (list-style:none workaround)
      checked: true
faq:
  title: Frequently Asked Questions
  items:
    - question: What's the difference between axe DevTools and Lighthouse?
      answer: "Lighthouse is a comprehensive audit tool covering performance and SEO as well, checking only a subset of accessibility items. axe DevTools specializes in accessibility and performs more detailed checks with a larger rule set. Using both together is recommended."
    - question: Should aria attributes be added to every element?
      answer: 'No. If HTML semantics are correct, aria is unnecessary. Aria attributes are meant to supplement "information that HTML alone cannot convey." Overusing them can make screen reader output overly verbose.'
    - question: Does a PageSpeed Accessibility score of 100 mean WCAG compliance?
      answer: "Even a score of 100 doesn't guarantee full WCAG compliance. Lighthouse has limited check items, and some criteria can only be verified manually (logical reading order, appropriate alt text, etc.). Both automated and manual testing are necessary."
articleKind: implementation
---

Prioritize Astro accessibility work around a task users need to complete, such as a contact form. Use the keyboard to enter data, correct errors and finish, checking labels and notifications against [W3C WAI: Forms Tutorial](https://www.w3.org/WAI/tutorials/forms/). Verify task completion separately from the automated scores reported below.

**Update, September 26, 2026:** The code and PageSpeed Accessibility score of 100 below record the Astro + UnoCSS site in March 2026. The current company site declares Tailwind CSS 4.3.3. These selected checks and an automated score do not establish site-wide WCAG AA conformance. A conformance assessment must define the pages and complete processes in scope and evaluate all Level A and AA success criteria with automated and human testing ([W3C conformance requirements](https://www.w3.org/WAI/WCAG22/Understanding/conformance)).

## Introduction

"Accessibility" might seem like something easy to put off. But when you actually work on it, you realize that improving contrast, keyboard navigation, and focus indicators directly enhances usability for every user.

This article introduces the improvements made to achieve a PageSpeed Accessibility score of 100 on an Astro + UnoCSS site, organized by category.

---

## aria-hidden for Decorative Icons

UnoCSS Iconify icons (`i-lucide-*`) are often used as visual decoration, but when screen readers read them aloud, they announce "image" or "unknown image," which causes confusion.

### Solution

Add `aria-hidden="true"` to decorative icons.

```html
<span class="i-lucide-mail" aria-hidden="true"></span> Contact
```

This was applied to over 30 icons across the site. Be careful not to miss icons inside components like StatBar, Callout, ServiceCard, and ProcessFigure.

---

## Screen Reader Notifications for External Links

External links opened with `target="_blank"` visually indicate they open in a new tab, but this isn't communicated to screen reader users.

### Solution

Add visually hidden supplementary text to external links.

```html
<a href="https://example.com" target="_blank" rel="noopener noreferrer">
  Example
  <span class="sr-only">(opens in a new tab)</span>
</a>
```

Using the `rehype-external-links` plugin, `target="_blank"` and `rel` can be automatically added to external links in Markdown. The SR notification text is added on the template side.

---

## Ensuring Contrast

Insufficient contrast is the most common issue flagged by PageSpeed Insights.

### Common Problem

Using `text-slate-400` from UnoCSS's color palette results in a contrast ratio of about 3:1 against a white background, failing the WCAG AA requirement of 4.5:1.

### Solution

Changing `text-slate-400` → `text-slate-500` (contrast ratio 4.6:1) clears the requirement. This is commonly used for supplementary text like dates and captions, so check across the entire site.

---

## focus-visible Styles

For users who navigate sites with a keyboard, focus indicators are the only way to know "where I am now." WCAG 2.4.7 requires focus visibility.

### Implementation with UnoCSS

Set common focus styles for buttons and links. Using UnoCSS's shortcut feature, you can define it in one place and apply it everywhere.

```typescript
shortcuts: {
  'ac-btn': '... focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:outline-none',
}
```

`focus-visible` is a pseudo-class that shows the ring only during keyboard navigation, not on mouse clicks. It provides better UX than `focus`, so use this one.

### Elements Often Overlooked

- Copy buttons
- Scroll-to-top button
- Anchor ad close button
- Modal close buttons

---

## Underlines on Inline Links

PageSpeed may flag "Links are identifiable only by color." This is a problem for users with color vision deficiencies who cannot distinguish links.

### Solution

Make underlines always visible instead of only on hover. Using UnoCSS shortcuts for consistency is recommended.

```typescript
shortcuts: {
  'ac-link': 'underline decoration-brand-300 underline-offset-2 hover:decoration-brand-500 transition-colors',
}
```

---

## Where does focus return after search closes?

On this site we return keyboard focus to the menu when search was opened from a collapsed menu. The original search button may be hidden when the dialog closes.

Open the menu and search without a mouse. Close search and press Tab again. Can you see where focus went and reach the next item naturally? Test both sides of the breakpoint and try a language with longer labels.

## Form Accessibility

Accessibility is especially important where users provide input, such as contact forms.

### Inline Validation

Display error messages immediately on `blur`/`input` events, coordinating with the following aria attributes:

- `aria-invalid="true"` — Notifies that the input is invalid
- `aria-describedby` — References the error message's ID

```html
<input type="email" aria-invalid="true" aria-describedby="email-error" />
<p id="email-error" role="alert">Please enter a valid email address</p>
```

### Required Field Markers

A visual `*` mark alone is insufficient. Add supplementary text for screen readers.

```html
<span aria-hidden="true">*</span> <span class="sr-only">(required)</span>
```

<figure class="article-diagram" data-layout="layers" data-tone="violet" data-count="3" aria-labelledby="diagram-astro-accessibility-guide">
  <figcaption>
    <strong id="diagram-astro-accessibility-guide">Connect form labels, operation, and announcements</strong>
    <span>A conceptual reading of the March 2026 examples; automated checks do not establish overall WCAG conformance.</span>
  </figcaption>
  <ol class="article-diagram__nodes">
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">1</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M4 5h16 M4 10h16 M4 15h10 M4 20h7"/>
        </svg>
      </span>
      <strong>Field and label</strong>
      <span>Give each field a visible label; communicate required status beyond the asterisk.</span>
    </li>
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">2</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M3 6h18v12H3z M6 9h.01 M9 9h.01 M12 9h.01 M15 9h.01 M18 9h.01 M6 13h.01 M9 13h.01 M12 13h.01 M15 13h.01 M8 16h8"/>
        </svg>
      </span>
      <strong>Keyboard focus</strong>
      <span>Use focus-visible to show the active field and verify keyboard access and editing.</span>
    </li>
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">3</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M4 5h16v12H9l-5 4z M8 9h8 M8 13h5"/>
        </svg>
      </span>
      <strong>Associated error and announcement</strong>
      <span>aria-invalid and aria-describedby connect field and message; role=alert announces changes. Add manual review.</span>
    </li>
  </ol>
</figure>

---

## role Attribute on figure Elements

Setting `role="img"` on `<figure>` elements hides child elements from screen readers. For components containing icons and descriptive text (InsightGrid, ProcessFigure, Timeline), change to `role="group"` to keep internal content accessible.

---

## role Attribute on List Elements

When CSS `list-style: none` is applied, Safari's screen reader (VoiceOver) has a known bug where it no longer recognizes the element as a list.

Add `role="list"` to `<ol>` / `<ul>` elements in breadcrumbs, sidebars, and footers. Check all lists with customized appearance.

---

## Other Improvements

### width/height Attributes on Images

Images without explicit `width` and `height` cause layout shifts (CLS — Cumulative Layout Shift) when loading completes. Specify sizes for all images, including avatars (32×32, 48×48, 64×64px) and YouTube thumbnails (480×360px).

### aria-live on Hero Slider

Auto-rotating sliders don't communicate changes to screen reader users. Prepare an `aria-live="polite"` region and notify with text like "Slide 1 / 4: [title]."

### aria-labelledby on dialog

Reference the title element's ID with `aria-labelledby` on `<dialog>` elements so screen readers can announce the modal's purpose.

### aria-current on Pagination

Set `aria-current="page"` on the current page number to notify screen readers that it is "the current page."

### Copy Button aria-label Update

When clipboard copy succeeds, dynamically update `aria-label` to "Copied" to notify screen readers of the state change.

---

## Form labels — Local test

In an empty folder, save the code as `check.mjs` and run `node check.mjs`. Only built-in Node.js 24.24.0 features are needed.

```js
const ids = ["name", "mail", "mail"];
for (const target of ["name", "mail", "phone"]) {
  console.log(target, ids.filter((id) => id === target).length);
}
```

**Observed output (2026-12-21)**

```text
name 1
mail 2
phone 0
```

Expect one match per label. For zero or multiple matches, fix both for and id, then click the label and check the screen reader.

## Summary

Accessibility improvements are small individual changes, but together they significantly improve overall site quality. The three most impactful changes were:

1. **Applying focus-visible globally**: Dramatically improved keyboard navigation
2. **Fixing contrast ratios**: Simply changing `text-slate-400` → `text-slate-500` cleared WCAG AA
3. **SR notifications for external links**: Combined with `rehype-external-links` for automated coverage of all links

Start by scanning your site with axe DevTools and tackling the automatically detectable issues first.

---

## Part of a Series

This article is part of the "[Astro Site Quality Improvement Guide](/blog/website-improvement-batches/)" series. Separate articles cover performance, SEO, and UX improvements as well.

## Supplement: verify usability when moving to Tailwind CSS v4

Added September 30, 2026. When moving to Tailwind CSS v4, recheck existing CSS resets versus Preflight, CMS icons, visible focus and reduced-motion behavior in production. Decide whether to disable Preflight according to existing styles, rather than recommending that choice for every site.

[Tailwind v4](https://tailwindcss.com/docs/upgrade-guide) / [Preflight](https://tailwindcss.com/docs/preflight)

## October 6, 2026 update: authentication buttons and post-registration guidance

The anonymized changes replaced authentication-provider icons with official assets and checked their production display. An accessible name conveying the button’s purpose is a separate verification item. Do not rely on the icon alone; check the button name, keyboard focus, and where to proceed after registration.

Implementation checks of guidance and focus differ from a user actually completing registration. End-to-end registration and screen-reader testing remain unverified in these records; they do not establish conformance across every provider and assistive technology.
