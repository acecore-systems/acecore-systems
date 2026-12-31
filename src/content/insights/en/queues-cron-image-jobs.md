---
title: "Scheduling image generation with Cloudflare Queues and Cron: designing for when nobody comes after the final vote"
description: Image generation that will not run after the deadline if it is only triggered by each vote is driven forward with periodic checks and a queue. Also tests duplication from simultaneous starts.
date: "2026-12-31T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-ai-contact-chat-cover-v2.webp
tags:
  - Cloudflare Queues
  - Cron
  - Image generation
processFigure:
  eyebrow: Architecture diagram
  title: Generation path from clock and votes
  steps:
    - title: Votes and time arrive
      description: Call the same decision function
      icon: i-lucide-inbox
    - title: Generation ledger
      description: Make it unique by candidate and generation
      icon: i-lucide-settings
    - title: Queue consumer
      description: Finish if already completed
      icon: i-lucide-check
---

Checking whether 1 week has passed since publication every time a vote is received is not enough: if on day 6 the final 1 vote arrives, no one will run the check afterward. Processes whose conditions change with elapsed time also need to be triggered by the clock.

Build a Worker that selects generation targets by vote, combining clock-triggered runs with acquiring the right to execute in a way that tolerates duplicate delivery.

Date checked: 2026/12/21

## When votes and Cron both satisfy the condition at the same time

Set the normal required vote count to a hypothetical 5 votes, allowing generation after 24 hours with 5 votes, or after 168 hours with 1 vote. If the trigger source is included in the job key, votes and Cron will request separate generations.

In Python 3.13, save the following code to `example.py` and run `python example.py`.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE job(candidate, generation, state, PRIMARY KEY(candidate,generation))")
def schedule(age, votes):
    if not ((age >= 24 and votes >= 5) or (age >= 168 and votes >= 1)):
        return 0
    return db.execute("INSERT OR IGNORE INTO job VALUES('a',2,'ready')").rowcount
print([schedule(h,v) for h,v in [(144,1),(168,0),(168,1),(168,2)]])
def claim():
    return db.execute("""UPDATE job SET state='running'
        WHERE candidate='a' AND generation=2 AND state='ready'""").rowcount
assert [claim(),claim()] == [1,0]
print(db.execute("SELECT * FROM job").fetchall())
```

Execution result

```text
[0, 0, 1, 0]
[('a', 2, 'running')]
```

Advancing the clock alone has no effect with zero valid votes. With 1 vote, it registers 1 entry, and a 2nd attempt for the same generation results in 0 entries. When switching to production, we confirmed the generation and publication of 44 images, and this process produced no duplicate generations.

Use [Cloudflare Queues delivery guarantees](https://developers.cloudflare.com/queues/reference/delivery-guarantees/) to check the specifications.

## Filling the gap after handing a job to the queue

Processing can also stop between registering in the ledger and sending to the queue. Periodically pick up unsent rows, and pass the candidate and generation to the Queue. Absorb duplicate deliveries with conditional updates on the receiving side.

In the sample, if a job crashes while still running, it cannot resume. In production, also record the processing start time and the external request ID, and after a certain interval query the generation service. This avoids issuing another chargeable request when the image is already complete.

See also [Cloudflare Queues retries](https://developers.cloudflare.com/queues/configuration/batching-retries/).

## Creating a case where the Worker crashes before recording a successful send

In Wrangler, attach a binding named JOBS as the Queues producer to D1, and register a consumer for the same queue. For triggers.crons, set for example ["*/5 * * * *"]. The array below stands in for the queue, and due is the number of seconds representing 7 days after publication.

Check the specifications of the features you use in [Cron Triggers configuration](https://developers.cloudflare.com/workers/configuration/cron-triggers/) and [Queues producers and consumers](https://developers.cloudflare.com/queues/get-started/).

In an empty folder, run `npm init -y` and `npm install --save-exact miniflare@4.20260722.0` in order. With Node.js 24, save the following code to `lab.mjs` and start the local environment with `node lab.mjs`. No deployment to Cloudflare is needed.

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
    "CREATE TABLE job(id TEXT,gen INTEGER,due INTEGER,state TEXT,PRIMARY KEY(id,gen))",
  ).run();
  await sql("INSERT INTO job VALUES('A',2,10,'ready')").run();
  const queue = [];
  async function scan(now, send, crash = false) {
    const { results } = await sql(
      "SELECT id,gen FROM job WHERE due<=? AND state='ready' LIMIT 20",
    )
      .bind(now)
      .all();
    for (const j of results) {
      await send(j);
      if (crash) return;
      await sql(
        "UPDATE job SET state='queued' WHERE id=? AND gen=? AND state='ready'",
      )
        .bind(j.id, j.gen)
        .run();
    }
  }
  async function claim(j) {
    const r = await sql(
      "UPDATE job SET state='running' WHERE id=? AND gen=? AND state IN ('ready','queued')",
    )
      .bind(j.id, j.gen)
      .run();
    return r.meta.changes;
  }
  const send = (j) => queue.push(j);
  await scan(9, send);
  assert.equal(queue.length, 0);
  await scan(10, send, true);
  await scan(11, send);
  const wins = await Promise.all(queue.map(claim));
  assert.equal(
    wins.reduce((a, b) => a + b),
    1,
  );
  console.log("messages", queue.length, "claims", wins.filter(Boolean).length);
} finally {
  await mf.dispose();
}
```

Verification results

```text
messages 2 claims 1
```

These 2 entries are mock messages placed in an array. Using `Promise.all`, start 2 retrieval operations in parallel; only 1 succeeded in the conditional update. We have not measured the actual delivery order in Queues or the time until redelivery. As a trial, setting `scan(10, send, true)`'s 3rd argument to `false` leaves the record that it was sent, so it will not be resent on the next sweep.

From scheduled, call scan(Math.floor(event.scheduledTime/1000), j => env.JOBS.send(j)). In the queue handler, claim using each message.body, and only processing that changed 1 row proceeds to generation. Even if it is delivered first, it can be retrieved from ready, and a subsequent queued update will not roll it back. When the generation changes, cancel the waiting rows from the old generation. Pass the same id and gen to the generation request, and if the response is unclear, leave it as awaiting a status check.
