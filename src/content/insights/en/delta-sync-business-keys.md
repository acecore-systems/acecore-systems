---
title: What should you compare for CSV diff synchronization? Separating retrieval timestamps from business data
description: How to send only new rows and corrections from a daily-updated CSV. Examples cover changes to retrieval timestamps, missing rows, and rerunning the same data.
date: "2026-12-29T11:30:00+09:00"
author: gui
image: /images/insights/covers/private-dashboard-access-and-aggregation-cover-v1.webp
tags:
  - Python
  - CSV
  - Data synchronization
processFigure:
  eyebrow: Diagram
  title: Relationship between the original data and the send ledger
  steps:
    - title: Source
      description: Store the original data and retrieval timestamp
      icon: i-lucide-inbox
    - title: Diff detection
      description: Compare business fields by stable ID
      icon: i-lucide-settings
    - title: Destination
      description: Update the ledger after confirming the change was applied
      icon: i-lucide-check
---

The file is updated daily, but the only real change is the retrieval timestamp. If you decide what to send based on the hash of the original file, every row looks like it needs updating each morning.

For anyone syncing CSVs to an external system, we build a mechanism that avoids missing updates while allowing the same change to be safely resent.

Checked on 2026-12-21

## Same row vs. same values

The facility ID, which does not change in the source data, is used as the matching key. Names are corrected, so they are part of the comparison. Column order and retrieval timestamps are excluded from the decision of whether to send, but retained in the original data for investigation.

Using Python 3.13, save the following code to `example.py` and run `python example.py`.

```python
import csv, io
def parse(text):
    rows = {}
    for r in csv.DictReader(io.StringIO(text)):
        key = r["id"].strip()
        if not key or key in rows:
            raise ValueError("missing or repeated id")
        rows[key] = (r["name"].strip(), r["area"].strip())
    return rows
old = parse("id,name,area,at\n01,A,東,月\n02,B,西,月\n04,D,北,月")
new = parse("id,name,area,at\n01,A,東,火\n02,B,南,火\n03,C,西,火")
def diff():
    return [k for k in new if old.get(k) != new[k]]
print("send", diff(), "review", sorted(old.keys()-new.keys()))
assert diff() == ["02","03"]
for k in diff():  # 模擬の受領確認
    old[k] = new[k]
assert diff() == []
print("repeat", diff())
```

Execution results

```text
send ['02', '03'] review ['04']
repeat []
```

01 changed only in timestamp, 02 is a correction, and 03 is a new entry. 04, which is no longer found, is left pending verification. Even on days when retrieval stops partway through paging, the remaining facilities are not deleted.

We use [SQLite UPSERT](https://www.sqlite.org/lang_upsert.html) to check the specification.

## When no acknowledgment comes back

If the process stops between sending and updating the ledger, the same diff will appear on the next run. At the destination, the source ID and change version are recorded together, in a design where resending the same version does not add duplicate history. On days when the name-normalization rules change, compare counts before sending anything.

In an actual collection tool, we also tried a change that ignores differences only in retrieval timestamps or the hash of the original file, and prevents simultaneous writes from ad-hoc runs and scheduled processing. This example verifies diff detection. Continued unattended operation and successful retrieval from external sites are measured separately.

See also [SQLite transactions](https://www.sqlite.org/lang_transaction.html).

## Storing diffs and pending sends together

This example delivers records in order to the receiving side from a single ingestion process. Because changes that revert to the original state also remain in the history, judging duplication solely by the hash of the content is problematic. A→B→A is treated as three separate versions.

See [Python CSV reading](https://docs.python.org/ja/3/library/csv.html) for the specifications of the features used.

In an empty working folder, save the following code to `lab.py` and, using Python 3.13, run `python lab.py`.

```python
import csv, sqlite3, io
db = sqlite3.connect(":memory:")
remote = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE current(id TEXT PRIMARY KEY,name TEXT,rev INT);
CREATE TABLE pending(id TEXT,rev INT,name TEXT,PRIMARY KEY(id,rev));
""")
remote.execute("CREATE TABLE history(id TEXT,rev INT,name TEXT,PRIMARY KEY(id,rev))")
def ingest(source):
    with db:
        for row in csv.DictReader(io.StringIO(source)):
            key,name = row["id"],row["name"].strip()
            old = db.execute("SELECT name,rev FROM current WHERE id=?",(key,)).fetchone()
            if old and old[0] == name: continue
            rev = old[1]+1 if old else 1
            db.execute("REPLACE INTO current VALUES(?,?,?)",(key,name,rev))
            db.execute("INSERT INTO pending VALUES(?,?,?)",(key,rev,name))
def send(drop_ack):
    for record in db.execute("SELECT * FROM pending ORDER BY id,rev").fetchall():
        with remote:
            remote.execute("INSERT INTO history VALUES(?,?,?) ON CONFLICT(id,rev) DO NOTHING",record)
        if drop_ack: return
        with db:
            db.execute("DELETE FROM pending WHERE id=? AND rev=?",record[:2])
ingest("id,name,time\n01,A,1\n01,A,2\n01,B,3\n01,A,4")
send(True)
send(False)
rows = remote.execute("SELECT rev,name FROM history ORDER BY rev").fetchall()
assert rows == [(1,"A"),(2,"B"),(3,"A")]
print(rows)
```

Verification results

```text
[(1, 'A'), (2, 'B'), (3, 'A')]
```

We simulated a disconnect immediately after item 1 was accepted. Even after resending, the history still contains only 3 rows. If the receiving side also updates the current value, it should overwrite it only when the received version is greater than the current version, within the same transaction used to append to the history. Read the original ID as a string and preserve its leading 0. Interpret missing rows as deletions only when a full retrieval can be verified.

Related article: [Re-ingesting Public Data](/insights/public-register-snapshot-review/)
