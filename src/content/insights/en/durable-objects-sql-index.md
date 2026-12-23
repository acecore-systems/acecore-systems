---
title: When Durable Objects SQL reads too much, look up each product's latest history with an index
description: Compare SQLite query plans before and after adding an index. Explains why reads decreased with synthetic data for 477 products, and where to measure in Durable Objects.
date: "2026-12-23T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-performance-tuning-cover-v2.webp
tags:
  - Cloudflare
  - SQLite
  - Durable Objects
processFigure:
  eyebrow: Diagram
  title: Per-product sync decision
  steps:
    - title: Sync process
      description: Pass a single product ID
      icon: i-lucide-inbox
    - title: History table
      description: Search by product ID and sequence number
      icon: i-lucide-settings
    - title: Send decision
      description: Compare against the latest confirmed version
      icon: i-lucide-check
---

When we reproduced the per-minute product sync with synthetic data for 477 products, history lookups read more than ten million rows. Each time we checked which version had last been sent for each product, we were re-reading the ever-growing confirmed history.

This is for developers running per-product sync with Durable Objects using the SQLite backend. Run the same query 2 times against your local object to determine whether the number of rows read can be reduced without changing the returned value.

Verified on 2026-12-21

## LIMIT 1 Doesn't Reduce the Rows Searched

Consider a ledger in which sequence numbers increase for each product. What you want is the value attached to a product's maximum sequence number. Put the product ID first in the search conditions, followed by the sort key. First, check the returned value and the query plan separately, locally.

With Python 3.13, save the following code to `example.py` and run `python example.py`.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE log(item INTEGER, rev INTEGER, value TEXT)")
db.executemany("INSERT INTO log VALUES(?,?,?)",
               [(i, n, f"{i}-{n}") for n in range(40) for i in range(477)])
q = "SELECT value FROM log WHERE item=? ORDER BY rev DESC LIMIT 1"
def read():
    plan = db.execute("EXPLAIN QUERY PLAN " + q, (42,))
    print([row[3] for row in plan])
    return db.execute(q, (42,)).fetchone()
before = read()
db.execute("CREATE UNIQUE INDEX latest ON log(item, rev DESC)")
assert read() == before == ("42-39",)
assert db.execute(q, (999,)).fetchone() is None
print(before[0])
```

Execution result

```text
['SCAN log', 'USE TEMP B-TREE FOR ORDER BY']
['SEARCH log USING INDEX latest (item=?)']
42-39
```

The initial plan shows SCAN, and after creation it shows SEARCH and the index name. Both return the answer 42-39. Because plan display names vary by SQLite version, only the values are checked automatically here.

For details on query plans, see [SQLite query plans](https://www.sqlite.org/eqp.html).

## Before Moving to Durable Objects

With a SQLite-backed object, pass the same SELECT to ctx.storage.sql.exec and record the cursor's rowsRead. Measure index creation at initial startup separately from normal reads. If you repeat the processing for each product, total the results for 1 full pass.

The following is an excerpt for integration. It is not included in the execution results above.

```javascript
// SQLite バックエンドの Durable Object 内で、上と同じ表を使う例
const cursor = ctx.storage.sql.exec(
  "SELECT value FROM log WHERE item=? ORDER BY rev DESC LIMIT 1",
  itemId,
);
const row = cursor.toArray()[0];
console.log({ rowsRead: cursor.rowsRead, found: Boolean(row) });
```

In a separate test reproducing sync for 477 products in Workerd, the history lookup dropped from 10,011,276 rows to 43,880 rows. The approximately 99.56% reduction applies to this query only. The small ledger above is a teaching example for observing query plans; it does not indicate billing costs or the overall reduction rate in production.

If an existing ledger contains duplicate sequence numbers, creating a unique index will fail. If a ledger has only timestamps, first choose an ID that determines the order for entries with the same timestamp.

See also the [Durable Objects SQLite storage API](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/).

## Measuring Rows Read in a Real Durable Object

Next, create one object and measure the same instance before and after creating the index. For local testing only, start each time with empty storage. Because you want the combination of product ID and sequence number to be unique, check for duplicates before migrating using GROUP BY item, rev HAVING COUNT(*) > 1.

You can check the specifications of the features you use in [Creating Durable Objects](https://developers.cloudflare.com/durable-objects/get-started/).

In an empty folder, run `npm init -y` and `npm install --save-exact miniflare@4.20260722.0` in that order. With Node.js 24, save the following code to `lab.mjs` and use `node lab.mjs` to start the local environment. No deployment to Cloudflare is required.

```javascript
import { Miniflare } from "miniflare";
import assert from "node:assert/strict";
const mf = new Miniflare({
  modules: true,
  compatibilityDate: "2025-06-01",
  durableObjects: { LOG: { className: "Log", useSQLite: true } },
  script: `
    export class Log {
      constructor(ctx) { this.sql = ctx.storage.sql; }
      async fetch() {
        const sql = this.sql;
        sql.exec("CREATE TABLE IF NOT EXISTS log(item INTEGER,rev INTEGER)");
        if (!sql.exec("SELECT 1 FROM log LIMIT 1").toArray().length) {
          for (let i=0;i<1000;i++)
            sql.exec("INSERT INTO log VALUES (?,?)",i%50,Math.floor(i/50));
        }
        function measure() {
          const c = sql.exec("SELECT rev FROM log WHERE item=? ORDER BY rev DESC LIMIT 1", 7);
          const rev = c.toArray()[0].rev;
          return {rev,read:c.rowsRead};
        }
        const before = measure();
        sql.exec("CREATE UNIQUE INDEX IF NOT EXISTS latest ON log(item,rev DESC)");
        return Response.json([before,measure()]);
      }
    }
    export default {fetch(req,env) {
      return env.LOG.get(env.LOG.idFromName("trial")).fetch(req);
    }}`,
});
try {
  const [a, b] = await (await mf.dispatchFetch("https://local.test/")).json();
  assert.equal(a.rev, 19);
  assert.equal(b.rev, a.rev);
  assert.ok(b.read < a.read);
  console.log(a.rev, a.read, b.read);
} finally {
  await mf.dispose();
}
```

Verification results

```text
19 1020 1
```

Output shows the latest sequence number, the number of rows read without an index, and the number with an index. If you use the same object a second time, the index already exists and you cannot compare the improvement. Terminate the measurement process and recreate it. In production, move table creation and initial data loading out of request handling, and first compare both write time and reads on a single object.

Related article: [Syncing search data](/insights/cloudflare-vectorize-safe-implementation/)
