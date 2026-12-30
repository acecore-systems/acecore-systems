---
title: Discord Bot 轮询停止后，要从哪条消息重新读取？
description: 为避免轮询中途停止时遗漏帖子，请同时更新消息保存与获取位置，并区分回复结果不明的情况。
date: "2026-12-30T11:30:00+09:00"
author: gui
image: /images/insights/covers/ai-chat-markdown-link-safety-cover-v2.webp
tags:
  - Discord
  - Bot
  - SQLite
processFigure:
  eyebrow: 结构图
  title: 轮询位置与回复管理
  steps:
    - title: 轮询处理
      description: 按从旧到新的顺序获取
      icon: i-lucide-inbox
    - title: 收件箱与进度
      description: 在同一事务中保存
      icon: i-lucide-settings
    - title: 回复处理
      description: 若送达情况不明则进行核对
      icon: i-lucide-check
---

Bot 批量获取了3条帖子，在第2条时停止。如果从最后看到的第3条的 ID 处恢复，第2条和第3条都不会被处理。需要先确定，处理到何处才算作“已读”。

保存 Discord 历史记录的 Bot 开发者正在构建轮询处理，即使停止期间新增了多页帖子也不会跳过中间内容。

核实日期　2026年12月21日

## 在回复前，先创建可恢复的位置

只有在已获取的内容成功保存到本地后，才会推进进度。回复由单独的处理流程接管。这里将频道限定为一个，并将连续编号作为虚构的消息 ID。

使用 Python 3.13 将以下代码保存为 `example.py`，然后执行 `python example.py`。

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

运行结果

```text
resume after 1
send [(1,), (3,)]
```

如果在保存第2条时停止，插入收件箱和推进进度的操作都会被回滚。重新读取后，若将发送结果不明的第2条从自动回复中排除，剩余的将是第1条和第3条。如果对话顺序很重要，也会保留第3条。

确认规格时可参考 [Discord API 请求限制](https://docs.discord.com/developers/topics/rate-limits)。

## 获取与发送采用不同的重试方式

运营中的 Bot 曾因回溯回复的 GET 请求相互重叠，遭遇 429 后轮询停止了约 10 分钟。我们已减少读取次数，并改为在 GET 时等待指定时间后再重试。如果回复发送后响应中断，回复可能已经发布。为此，发送前会保留处理中标记，重启时会将该标记与发送记录核对。

实际 ID 并非连续编号。请针对每个频道分别保存获取位置，不要跳过中间的页面，并原样保存所获取的 ID。

请同时参阅 [SQLite 事务](https://www.sqlite.org/lang_transaction.html)。

## 从最新页面向过去回溯，到达上次边界后再确定

首次调用 GET /channels/{channel.id}/messages 时不指定 before，从第二次起将页面内最小的 ID 指定为 before。测试中将1页缩小为2条。通信时 ID 以字符串形式保留，仅在比较时转换为 Python 整数。

可通过 [urllib.request 进行 HTTP 通信](https://docs.python.org/ja/3/library/urllib.request.html) 确认所用功能的规格。

在空的工作文件夹中，将以下代码保存为 `lab.py`，并使用 Python 3.13 执行 `python lab.py`。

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

验证结果

```text
[25, 41, 73, 91]
```

即使在第1页停止，前一次的位置仍为10。如果先保存91，就会跳过25和41。实际上，请按频道将轮询限制为一个，不要将中途出现的429或权限错误转换为空数组。回复处理在轮询成功后按从旧到新的顺序处理已确定的范围。已删除的帖子无法用此方法恢复。

相关文章　[回复内容的判定](/insights/ai-reply-capability-guardrails/)
