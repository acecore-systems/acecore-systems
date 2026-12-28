---
title: "Keep old articles out of Vectorize search: how to match against the published versions in D1"
description: Using a small dataset, this tries matching Vectorize candidates against the D1 publication ledger to remove withdrawn articles and pre-revision excerpts.
date: "2026-12-28T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-cloudflare-site-architecture-cover-v2.webp
tags:
  - Vectorize
  - Cloudflare D1
  - Site search
processFigure:
  eyebrow: Architecture diagram
  title: From search candidates to published results
  steps:
    - title: Index
      description: Returns versioned IDs
      icon: i-lucide-inbox
    - title: Publication ledger
      description: Matches by document ID and version
      icon: i-lucide-settings
    - title: Search interface
      description: Displays only published body text
      icon: i-lucide-check
---

Shortly after an article is made private, a previous excerpt may still remain in search results. In setups where the search index and publication settings are updated separately, searches can still run while you are waiting for the index to be updated.

A developer building article search with Vectorize implements filtering to remove private articles and old versions while preserving search rankings.

Last checked: 12/21/2026

## Example where the counts match but old IDs are still picked up

Pair the article ID with the version number. Have the index return only candidate IDs, and retrieve the text to display from the publication ledger after matching. In the following example, both have 3 entries, but only 1 can actually be displayed.

With Python 3.13, save the following code to `example.py` and run `python example.py`.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE live(doc TEXT PRIMARY KEY,rev INT,title TEXT)")
db.executemany("INSERT INTO live VALUES(?,?,?)",
               [("a",2,"改訂後"),("b",1,"手順"),("d",1,"新着")])
hits = [("a",1), ("c",1), ("b",1)]
expected = set(db.execute("SELECT doc,rev FROM live"))
print("missing", sorted(expected-set(hits)))
print("stale", sorted(set(hits)-expected))
def show():
    return [title for key in hits for title, in db.execute(
        "SELECT title FROM live WHERE doc=? AND rev=?", key)]
assert show() == ["手順"]
db.execute("DELETE FROM live WHERE doc='b'")
assert show() == []
print("after removal", show())
```

Execution result

```text
missing [('a', 2), ('d', 1)]
stale [('a', 1), ('c', 1)]
after removal []
```

The old version of a and the private c are excluded, and after b is withdrawn, the result is empty. Hiding an old title is pointless if the index excerpt is returned as-is. Apply the same matching to highlights and suggestions as well.

See [Vectorize metadata filtering](https://developers.cloudflare.com/vectorize/reference/metadata-filtering/) for the specification details.

## Separate candidate matching from matching against the entire index

In the full check, the 883 records in the publication D1 were matched against the dedicated index IDs, and 2 old versions were excluded from the search results. The set difference above can only be used when all IDs are present. You cannot conclude that the rest are unregistered by looking only at the top few results of a similarity search.

In production, query the candidates in batch and restore them to their original ranking. Metadata pre-filtering reduces unnecessary retrieval, but if you also need to handle the period immediately after an article is made private, you need a publication check on the serving side. If matching is not possible, do not return the old body text; suspend search temporarily instead.

See also [D1 queries and batch execution](https://developers.cloudflare.com/d1/worker-api/d1-database/).

## Reconcile search results with published data in a single SQL query

Fix the index ID to a combination of the article and version. In the Worker, assume that the array obtained with const { matches } = await env.INDEX.query(embedding, { topK: 8 }) is passed in. Use the same embedding model as at registration. Below, we fix only that response and prepare a dedicated publication table in the local D1.

You can check the specifications of the features used in [Vectorize initial setup](https://developers.cloudflare.com/vectorize/get-started/intro/) and [D1 placeholders](https://developers.cloudflare.com/d1/worker-api/prepared-statements/).

In an empty folder, run `npm init -y` and `npm install --save-exact miniflare@4.20260722.0` in that order. With Node.js 24, save the following code to `lab.mjs` and use `node lab.mjs` to start the local environment. No deployment to Cloudflare is required.

```javascript
import { Miniflare } from "miniflare";
import assert from "node:assert/strict";
const mf = new Miniflare({
  modules: true,
  script: "export default {fetch(){return new Response()}}",
  compatibilityDate: "2025-06-01",
  d1Databases: ["DB"],
});
try {
  const db = await mf.getD1Database("DB");
  const sql = (text) => db.prepare(text);
  await sql(
    "CREATE TABLE live(doc TEXT PRIMARY KEY, vector_id TEXT UNIQUE, title TEXT)",
  ).run();
  await sql("INSERT INTO live VALUES('a','a:2','A'),('b','b:1','B')").run();
  async function hydrate(matches) {
    const ids = [...new Set(matches.map((m) => m.id))];
    if (!ids.length) return [];
    const marks = ids.map(() => "?").join(",");
    const { results } = await sql(
      "SELECT vector_id,title FROM live WHERE vector_id IN (" + marks + ")",
    )
      .bind(...ids)
      .all();
    const lookup = new Map(results.map((r) => [r.vector_id, r.title]));
    return ids.filter((id) => lookup.has(id)).map((id) => lookup.get(id));
  }
  const hits = ["c:1", "b:1", "a:1", "b:1", "a:2"].map((id) => ({ id }));
  assert.deepEqual(await hydrate(hits), ["B", "A"]);
  await sql("DELETE FROM live WHERE doc='b'").run();
  assert.deepEqual(await hydrate([]), []);
  console.log(await hydrate(hits));
} finally {
  await mf.dispose();
}
```

Verification result

```text
[ 'A' ]
```

B disappears, leaving only A. Do not rely on the return order of the IN clause; build the result from the candidate order. The design replaces the publication table first and tolerates missing search results until registration of the new index version is complete. When an article is unpublished, also discard the search cache. For members-only content, keep it separate from the publication table and add the viewing permission to the SQL conditions.

Related article: [Introducing Vectorize search](/insights/cloudflare-vectorize-implementation-guide/)
