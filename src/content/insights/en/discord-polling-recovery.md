---
title: When Your Discord Bot's Polling Stops, Which Message Do You Resume From?
description: Update message storage and the fetch position together so no posts are missed even if polling stops midway, and handle cases where a reply outcome is unknown separately.
date: "2026-12-30T11:30:00+09:00"
author: gui
image: /images/insights/covers/ai-chat-markdown-link-safety-cover-v2.webp
tags:
  - Discord
  - Bot
  - SQLite
processFigure:
  eyebrow: Diagram
  title: Managing Polling Positions and Replies
  steps:
    - title: Polling
      description: Fetch oldest first
      icon: i-lucide-inbox
    - title: Inbox and Progress
      description: Save in the same transaction
      icon: i-lucide-settings
    - title: Reply Handling
      description: Reconcile if delivery is unknown
      icon: i-lucide-check
---

The bot fetched 3 posts in a batch and stopped on the 2 one. If it resumes from the last seen ID, 3, neither message 2 nor message 3 will be processed. Let's decide how far 'read' should extend.

A developer building a bot that saves Discord history creates a polling process that does not skip over messages, even if multiple pages of posts accumulate while the bot is stopped.

Checked on 2026-12-21

## Create a Resumption Point Before Replying

We advance progress only once retrieved content has been saved locally. A separate process handles replies. Here, we limit the scope to a single channel and use sequential numbers as fictional message IDs.

With Python 3.13, save the following code to `example.py` and run `python example.py`.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE inbox(id INTEGER PRIMARY KEY, body TEXT, state TEXT);
CREATE TABLE cursor(last INTEGER);
INSERT INTO cursor VALUES(0);
""")
def poll(fail):
    last, = db.execute("SELECT last FROM cursor").fetchone()
    for i in range(last+1, 4):
        with db:
            db.execute("INSERT INTO inbox VALUES(?,?,'new')",(i,str(i)))
            if i == fail:
                raise InterruptedError
            db.execute("UPDATE cursor SET last=?", (i,))
try:
    poll(2)
except InterruptedError:
    print("resume after", db.execute("SELECT last FROM cursor").fetchone()[0])
poll(None)
db.execute("UPDATE inbox SET state='unknown' WHERE id=2")
poll(None)
queued = db.execute("SELECT id FROM inbox WHERE state='new' ORDER BY id").fetchall()
assert queued == [(1,), (3,)]
print("send", queued)
```

Execution result

```text
resume after 1
send [(1,), (3,)]
```

If processing stops while saving message 2, both the insertion into the inbox and the progress update are rolled back. After re-reading, if we exclude message 2, whose send result is unknown, from automatic replies, the remaining messages are 1 and 3. For conversations where order matters, also put message 3 on hold.

To check the specification, see [Discord API rate limits](https://docs.discord.com/developers/topics/rate-limits).

## Change Retry Behavior for Fetching and Sending

In a production bot, overlapping GET requests fetching earlier replies led to 429, and polling stopped for about 10 minutes. We reduced the number of read requests and changed GET requests to wait for the specified time before retrying. If the response is interrupted after a reply is sent, the reply may already have been posted. We leave an in-progress marker before sending, and on restart, we reconcile that marker with the send history.

Real IDs are not sequential. Keep a fetch position for each channel, do not skip any intermediate pages, and store fetched IDs exactly as they are.

See also [SQLite transactions](https://www.sqlite.org/lang_transaction.html).

## Move Backward from the Latest Page and Finalize Once the Previous Boundary Is Reached

Call GET /channels/{channel.id}/messages initially without a before parameter, and from the next page onward, specify the smallest ID in the page as before. The tests shrink 1 page to just 2 messages. Keep IDs as strings during communication, and convert them to Python integers only for comparisons.

You can check the specifications of the features used in [HTTP communication using urllib.request](https://docs.python.org/ja/3/library/urllib.request.html).

In an empty working folder, save the following code to `lab.py` and, using Python 3.13, run `python lab.py`.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE inbox(ch TEXT,id TEXT,PRIMARY KEY(ch,id));
CREATE TABLE cursor(ch TEXT PRIMARY KEY,last TEXT);
INSERT INTO cursor VALUES('a','10');
""")
def page(before):
    return [str(n) for n in (91,73,41,25,10,2) if before is None or n<before][:2]
def poll(ch,fail=False):
    last = int(db.execute("SELECT last FROM cursor WHERE ch=?",(ch,)).fetchone()[0])
    before = None
    high = last
    while ids := page(before):
        low = min(map(int,ids))
        if before is not None and low >= before: raise ValueError("cursor")
        high = max(high,*map(int,ids))
        with db:
            db.executemany("INSERT OR IGNORE INTO inbox VALUES(?,?)",
                           [(ch,i) for i in ids if int(i)>last])
        if fail: return
        if low <= last: break
        before = low
    with db:
        db.execute("UPDATE cursor SET last=? WHERE ch=?",(str(high),ch))
poll("a",True)
assert db.execute("SELECT last FROM cursor").fetchone()[0]=="10"
poll("a")
ids = sorted(int(i) for i, in db.execute("SELECT id FROM inbox"))
assert ids == [25,41,73,91]
print(ids)
```

Verification result

```text
[25, 41, 73, 91]
```

Even if polling stops on page 1, the previous position remains 10. Saving 91 first would skip 25 and 41. In practice, limit polling to a single run per channel, and do not convert an intermediate 429 or permission error into an empty array. Replies are processed in oldest-first order over the finalized range, only after polling succeeds. Deleted posts cannot be restored using this method.

Related article: [Preventing AI Replies from Making Promises They Cannot Keep](/insights/ai-reply-capability-guardrails/)
