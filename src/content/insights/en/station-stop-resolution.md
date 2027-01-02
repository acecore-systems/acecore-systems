---
title: '"Funabashi Station" brings in distant bus stops: how far should station names be normalized for route search?'
description: Using an example in which bus stops sharing a station's name creep into route searches, this introduces JavaScript that narrows candidates by taking character width, line names, and transport types into account.
date: "2027-01-01T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-seo-and-structured-data-cover-v2.webp
tags:
  - Route search
  - Unicode
  - JavaScript
processFigure:
  eyebrow: Structure diagram
  title: Flow from search term to selecting a station
  steps:
    - title: Search field
      description: Normalize whitespace and character width
      icon: i-lucide-inbox
    - title: Narrowing candidates
      description: Match transport type and name
      icon: i-lucide-settings
    - title: Station group
      description: Select if unique; present if multiple
      icon: i-lucide-check
---

Searching for "JR Funabashi Station" also turned up bus stops named "Funabashi" in other areas as candidates. If you remove "Station" before searching, you also lose the clue that the user specified rail.

Someone implementing station-name candidate selection builds logic that keeps same-named stations and sorts them by closeness to the current location.

Verified on 2026-12-21

## Decide what information to retain before normalization

The table below is a fictional index. Records for the same station on different lines are grouped using a group ID. By contrast, stations with the same name in different areas keep separate IDs. This simplified example handles only the JR prefix.

This is an example run using Node.js 24. Save the following code to `example.mjs` and run `node example.mjs`.

```javascript
import assert from "node:assert/strict";
const rows = [
  ["船橋", "rail", "R1", "JR"],
  ["船橋", "rail", "R1", "私鉄"],
  ["船橋", "bus", "B1", "市内"],
  ["船橋", "bus", "B2", "郊外"],
  ["中央", "rail", "R2", "JR"],
  ["中央", "rail", "R3", "JR"],
];
function search(raw) {
  let q = raw.normalize("NFKC").replace(/\s+/gu, "");
  const jr = q.startsWith("JR");
  const rail = jr || q.endsWith("駅");
  q = q.replace(/^JR/u, "").replace(/駅$/u, "");
  const hits = rows.filter(
    ([name, kind, id, op]) =>
      name === q && (!rail || kind === "rail") && (!jr || op === "JR"),
  );
  return [...new Set(hits.map((r) => r[2]))];
}
assert.deepEqual(search("ＪＲ　船橋駅"), ["R1"]);
for (const q of ["船橋", "船橋駅", "中央駅"])
  console.log(q, search(q).join(","));
```

Execution result

```text
船橋 R1,B1,B2
船橋駅 R1
中央駅 R2,R3
```

"Funabashi" has 3 candidates, "Funabashi Station" has 1 candidate, and "Chuo Station" has 2 candidates even when restricted to rail. When the result cannot be narrowed to a single candidate, show both the area and the line. The original search term is also retained, so users do not have to re-enter it when choosing again.

Use [JavaScript string normalization](https://developer.mozilla.org/ja/docs/Web/JavaScript/Reference/Global_Objects/String/normalize) to check the specification.

## Examples that are easy to get wrong with real data

In one operational example, 2 distant bus stops with the same name prevented the correct station from being identified. Real-world data also includes stops whose names themselves end in "Station," so first check for an exact match on the official name and make it possible to specify the transport type on screen.

NFKC converts more than just character width. Do not overwrite the original text; keep search fields separate and apply the same rules to both input and the index. It is also important not to decide station groups based solely on name matches.

See also [Python Unicode normalization](https://docs.python.org/ja/3/library/unicodedata.html).

## Use the current location only to reorder candidates

Use the candidates remaining after filtering by name and transport type. Group IDs are obtained from the mapping table for stations where transfers are possible. The coordinates are fictional values for illustration and are passed as latitude and longitude in degrees.

See [Set deduplication](https://developer.mozilla.org/ja/docs/Web/JavaScript/Reference/Global_Objects/Set) to confirm the specification of the feature in use.

With Node.js 24, save the following code to `lab.mjs` and run it with `node lab.mjs`.

```javascript
import assert from "node:assert/strict";
const rows = [
  { group: "R2", stop: "a", lat: 35.01, lon: 140 },
  { group: "R2", stop: "b", lat: 35.02, lon: 140 },
  { group: "R3", stop: "c", lat: 35.3, lon: 140 },
];
function rank(hits, origin) {
  const groups = new Map();
  for (const h of hits) {
    const k = Math.PI / 180;
    const d = origin
      ? 6371000 *
        k *
        Math.hypot(
          h.lat - origin.lat,
          (h.lon - origin.lon) * Math.cos(origin.lat * k),
        )
      : null;
    const old = groups.get(h.group);
    if (!old || d < old.d) groups.set(h.group, { ...h, d });
  }
  return [...groups.values()].sort(
    (a, b) => a.d - b.d || a.group.localeCompare(b.group),
  );
}
const near = rank(rows, { lat: 35.29, lon: 140 });
assert.deepEqual(
  near.map((x) => x.group),
  ["R3", "R2"],
);
assert.equal(rank(rows, null).length, 2);
console.log(near.map((x) => [x.stop, Math.round(x.d)]));
```

Verification result

```text
[ [ 'c', 1112 ], [ 'b', 30023 ] ]
```

Even if the nearer R3 is placed first, R2 remains. For the displayed distance for R2, use the nearer boarding point b. This is an approximate straight-line distance for short distances and does not tell you the walking time. If location information is unavailable, do not display a distance; instead add the line name and municipality so the user can choose. What is passed on after selection is not the display string, but the ID from the mapping table.
