---
title: "Using public registers for CRM candidates: preserve sources and differences for human review"
description: "A design that separates original public data from acquisition observations and prevents duplicate, disappeared, or changed candidates from being automatically reflected in existing company records."
date: "2026-11-17T12:00:00+09:00"
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
image: /images/insights/covers/private-dashboard-access-and-aggregation-cover-v1.webp
tags: ["Data", "CRM", "Operations"]
processFigure:
  title: "Register imports"
  steps:
    - title: "Input"
      description: "seen"
      icon: i-lucide-inbox
    - title: "Check"
      description: "Register imports"
      icon: i-lucide-settings
    - title: "Result"
      description: '["A",1] new'
      icon: i-lucide-check
articleKind: implementation
---

When creating CRM candidates from a public register, facilities with the same name do not necessarily belong to the same operator. Rather than directly treating updates or missing rows in the source data as updates to existing company records or evidence of closure, make sources and differences available for human review.

<figure class="article-diagram" data-layout="flow" data-tone="blue" data-count="3" aria-labelledby="diagram-public-register-snapshot-review">
  <figcaption><strong id="diagram-public-register-snapshot-review">Using public registers for CRM candidates: preserve sources and differences for human review</strong><span>A design that separates original public data from acquisition observations and prevents duplicate, disappeared, or changed candidates from being automatically reflected in existing company records.</span></figcaption>
  <ol class="article-diagram__nodes">
    <li><strong>Save the original</strong><span>Record the source, reference date, and observation time.</span></li>
    <li><strong>Review differences</strong><span>Reuse identical originals and hold duplicate names for review.</span></li>
    <li><strong>Let a person decide</strong><span>Check candidates before adding any necessary records.</span></li>
  </ol>
</figure>

## Keep originals and observations separate

Record the source URL, terms of use, publisher's reference date, and acquisition time. Even if the original is the same as the previous one, the time of rechecking or the publisher's description may differ. By separating storage of the file contents from observations of what was checked and when, you can reuse identical files while retaining a review history.

For example, [Funabashi City's data catalog](https://www.city.funabashi.lg.jp/shisei/toukei/002/opendata.html) is a place to check public data and terms of use. Also check the terms, update date, and scope of each dataset you actually use. Do not assume that publication alone permits every acquisition method or use.

## Show changes and disappearances as information for review

In an internal register-matching exercise, we compared all rows before and after and displayed field differences for names that could be uniquely matched. When multiple entries had the same name, we held them for review rather than matching them automatically. A missing row is an observation that it is no longer visible in the data, not evidence of a closure or grounds for deleting a company. Addresses and phone numbers are not automatically overwritten in existing company records either.

Using fictional data, we tested reuse of identical originals, field changes and disappearances, holding duplicate names for review, and resuming after partial failures. This article contains no actual originals or sales information. Update methods and identifiers differ by dataset, so these tests cannot be treated as a guarantee that unrestricted automated acquisition from other sites is appropriate.

## Why did a repeat run add nothing?

From a municipal facility list for November 2026 we registered 1 new entry and excluded 9 marked closed. A repeat sent 0 more. This did not verify unattended runs for later months.

A renamed column can also yield 0 by preventing any reads. Count rows read, excluded, already registered and newly sent separately. Check that the previous addition now appears among existing entries.

## Steps to try first

Prepare 2 versions of a small fictional CSV, including unchanged rows, changed rows, missing rows, and 2 rows with the same name. Save the originals and observation times, display only candidates, and confirm that existing data remains unchanged. Stop if acquisition fails or the terms of use change, and resume only after a person checks the source data. Decide on the retention period and deletion method before starting operations. Checked on: 2026-11-17.

## Register imports — Local test

In an empty folder, save the code as `check.mjs` and run `node check.mjs`. Only built-in Node.js 24.24.0 features are needed.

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

**Observed output (2026-12-21)**

```text
["A",1] new
["A",1] changed
["B",1] new
```

Combine the source with a stable ID. Row numbers can move after sorting. Verify company identity before merging records.
