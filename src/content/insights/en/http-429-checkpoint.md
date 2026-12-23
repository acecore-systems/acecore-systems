---
title: What if the API returns a 429 at item 36? How to build a batch that can resume midway
description: Using an example where shipping-rate lookups for 47 regions stop at the 36th item, we confirm how to resume only when the input conditions are unchanged, and compare the difference in call counts.
date: "2026-12-22T11:30:00+09:00"
author: gui
image: /images/insights/covers/public-image-cache-and-api-rate-limits-cover-v1.webp
tags:
  - HTTP
  - Batch processing
  - Python
processFigure:
  eyebrow: Diagram
  title: Resumable shipping-rate lookups
  steps:
    - title: Query list
      description: Version the input conditions
      icon: i-lucide-inbox
    - title: Storage
      description: Record successes and the next position
      icon: i-lucide-settings
    - title: Resume processing
      description: Continue if conditions are unchanged
      icon: i-lucide-check
---

While checking shipping rates for 47 prefectures in order, we hit a request limit at the 36th item. Restarting from the beginning would mean re-querying the 35 items that had already succeeded, exactly when the quota is tightest.

The owner of a batch that calls a read API in sequence builds processing that can resume where it left off in a separate process after a 429.

Verified: 2026-12-21

## Do not skip the failed row

Save the next number to try. If you advance the number as soon as you start fetching, the failed 36th item is lost. Here we use a function that calls no real API and returns a 429 only once.

In Python 3.13, save the following code to `example.py` and run `python example.py`.

```python
def audit(resume, changed=False):
    saved = {}
    calls = 0
    failed = False
    version = "A"
    while len(saved) < 47:
        region = len(saved) + 1
        calls += 1
        status = 429 if region == 36 and not failed else 200
        if status == 429:
            failed = True
            current = "B" if changed else "A"
            if not resume or current != version:
                saved.clear()
            version = current
            continue
        saved[region] = (version, region * 10)
    assert set(saved) == set(range(1, 48))
    assert all(v == version for v, _ in saved.values())
    return calls

print(audit(False), audit(True), audit(True, changed=True))
assert audit(True) == 48
```

Execution result

```text
83 48 83
```

Restarting from the beginning takes 36 + 47 = 83 calls, while resuming takes 36 + 12 = 48. Changing the conditions brings it back to 83 calls. A synthetic test of shipping-rate lookups also gave 83 calls and 48 calls. Because the 36th item is included, 12 items remain.

For the specification, see [MDN's explanation of the 429 response](https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Status/429).

## Do not retry immediately against a real API

This loop is an experiment for comparing call counts. In a production implementation, check the wait time specified by the server, save the earliest time you can resume, and finish. Also set a cap and a retry limit for when no wait time is provided.

In this audit, we resumed at most 1 time within 5 minutes in the same audit and rechecked the product, manuscript, manufacturing conditions, and inventory. If a run spans multiple executions, save successful results and progress in the same transaction. For parallel processing, keep a set of successfully completed region IDs instead of a sequential number. Operations with side effects, such as confirming an order, cannot be protected against duplicate execution by this query-only approach alone.

See also [HTTP retries and the meaning of methods](https://www.rfc-editor.org/rfc/rfc9110.html).

## Save the wait deadline and close the connection

Assume a periodically scheduled job and pass times as UTC epoch seconds. The Retry-After handled here is only the delta-seconds form. For an HTTP date, convert it to a date and time and compute the difference; if it cannot be interpreted, stop automatic retries.

You can confirm the specifications for the features used in [the Retry-After syntax](https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Headers/Retry-After) and [HTTP communication via urllib.request](https://docs.python.org/ja/3/library/urllib.request.html).

In an empty working folder, save the following code to `lab.py` and run `python lab.py` with Python 3.13.

```python
import sqlite3
from contextlib import closing
from urllib.error import HTTPError

calls = []
def get(i):
    calls.append(i)
    if calls == [1,2]:
        raise HTTPError("https://example.org",429,"busy",{"Retry-After":"7"},None)
    return i*10

def tick(now, version):
    with closing(sqlite3.connect("job.db")) as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS done(v TEXT,id INT,val INT,PRIMARY KEY(v,id));
        CREATE TABLE IF NOT EXISTS gate(k TEXT PRIMARY KEY, until_s INT);
        """)
        if db.execute("SELECT 1 FROM gate WHERE k='api' AND until_s>?",(now,)).fetchone():
            return "wait"
        for i in range(1,4):
            if db.execute("SELECT 1 FROM done WHERE v=? AND id=?",(version,i)).fetchone():
                continue
            try:
                value = get(i)
            except HTTPError as e:
                if e.code != 429: raise
                with db:
                    db.execute("REPLACE INTO gate VALUES('api',?)",(now+int(e.headers["Retry-After"]),))
                return "pause"
            with db:
                db.execute("INSERT INTO done VALUES(?,?,?)",(version,i,value))
        return "done"
print([tick(t,"v1") for t in (100,106,107)])
assert calls == [1,2,2,3]
print(calls)
```

Verification result

```text
['pause', 'wait', 'done']
[1, 2, 2, 3]
```

At 106 seconds the API is not called, and at 107 seconds item 2 is retried.

## Can it resume after the process exits?

Copy `lab.py` into a new empty folder and replace the 3 lines starting with `print([tick` at the end with the following 2 lines.

```python
import sys
print(tick(int(sys.argv[1]), "v1"), calls)
```

In the same folder, run `python lab.py 100`, `python lab.py 106`, and `python lab.py 107` in order. Each time, Python exits, and only `job.db` remains for the next process.

```text
pause [1, 2]
wait []
done [2, 3]
```

An empty list shows that no query was made while waiting. If the last line contains a 1, the successful result was not read back. Check the execution location and the version of the input conditions.

For a real connection, replace get with urllib.request.urlopen with a timeout, inspect the successful response, and then save it. Calculate the deadline from the time the 429 was actually received. Even if the version of the input conditions changes, share the same API's wait deadline. If there are multiple execution sources, serialize the launches.

Related article: [Image delivery and API rate limits](/insights/public-image-cache-and-api-rate-limits/)
