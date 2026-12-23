---
title: 如果 API 在第 36 项返回 429 怎么办？如何制作可以从中断处恢复的批处理
description: 以 47 个地区运费查询在第 36 项停止的示例，确认仅在输入条件相同时从中断点恢复的方法，以及调用次数的差异。
date: "2026-12-22T11:30:00+09:00"
author: gui
image: /images/insights/covers/public-image-cache-and-api-rate-limits-cover-v1.webp
tags:
  - HTTP
  - 批处理
  - Python
processFigure:
  eyebrow: 结构图
  title: 可恢复的运费查询
  steps:
    - title: 查询列表
      description: 为输入条件添加版本
      icon: i-lucide-inbox
    - title: 保存目标
      description: 记录成功项和下一个位置
      icon: i-lucide-settings
    - title: 恢复处理
      description: 条件相同则继续执行
      icon: i-lucide-check
---

正在依次查询 47 个都道府县的运费时，在第 36 项遇到了请求限制。如果从头重新开始，就意味着在配额最紧张的时候，还要再次查询已经成功的 35 项。

负责依次调用读取 API 的批处理工程师，需要实现一种在遇到 429 后，也能在其他进程中从中断点恢复执行的处理方式。

确认日期　2026年12月21日

## 不跳过失败的行

保存下次要尝试的编号。如果在开始获取时就推进编号，失败的第 36 项就会被遗漏。这里不调用实际 API，而是使用只返回一次 429 的函数。

使用 Python 3.13，将以下代码保存为 `example.py`，然后运行 `python example.py`。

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

运行结果

```text
83 48 83
```

从头开始是 36＋47＝83 次，从中断点继续是 36＋12＝48 次。改变条件后又会回到 83 次。在运费查询的合成测试中也是 83 次和 48 次。由于包含第 36 项，所以剩余的是 12 项。

查看规格时，请使用 [MDN 的 429 响应说明](https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Status/429)。

## 实际 API 中不要立即重新发送

此循环是一个用于比较调用次数的实验。在实际实现中，应确认服务器指定的等待时间，保存可恢复的时刻，然后结束处理。同时也应预先确定没有等待时间时的上限和重试次数。

在本次审计中，同一审计内仅在 5 分钟内恢复了 1 次，并重新确认了商品、原稿、制造条件和库存。跨多次执行时，应将成功结果和进度保存在同一事务中。如果进行并行处理，则应持有成功地区的 ID 集合，而不是使用连续编号。对于订单确认等具有副作用的操作，仅采用此查询方式无法防止重复执行。

还请参阅 [HTTP 重试与方法的含义](https://www.rfc-editor.org/rfc/rfc9110.html)。

## 保存等待期限并关闭连接

假定作业由系统定期启动，时间以 UTC 秒数传递。这里处理的 Retry-After 仅采用秒数格式。若为 HTTP 日期，则转换为日期并计算差值；若无法解析，则停止自动重试。

通过 [Retry-After 的指定格式](https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Headers/Retry-After)、[使用 urllib.request 进行 HTTP 通信](https://docs.python.org/ja/3/library/urllib.request.html)，可以确认所用功能的规格。

在空的工作文件夹中，将以下代码保存为 `lab.py`，然后使用 Python 3.13 运行 `python lab.py`。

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

验证结果

```text
['pause', 'wait', 'done']
[1, 2, 2, 3]
```

在 106 秒时不调用 API，在 107 秒时重试第 2 项。

## 终止进程后能否恢复

将 `lab.py` 复制到新的空文件夹中，将末尾从 `print([tick` 开始的 3 行替换为接下来的 2 行。

```python
import sys
print(tick(int(sys.argv[1]), "v1"), calls)
```

在同一文件夹中依次运行 `python lab.py 100`、`python lab.py 106`、`python lab.py 107`。每次运行后 Python 都会终止，留给下一个进程的只有 `job.db`。

```text
pause [1, 2]
wait []
done [2, 3]
```

空列表表示等待期间没有进行查询。如果最后一行包含 1，说明未能读回成功的结果。请确认执行位置和输入条件的版本。

在实际连接时，将 get 替换为带超时的 urllib.request.urlopen，检查成功响应后再保存。期限从实际收到 429 的时刻开始计算。即使更改输入条件的版本，同一 API 的等待期限也会共享。如果有多个执行来源，请将启动方式串行化。

相关文章　[图片分发与 API 限制](/insights/public-image-cache-and-api-rate-limits/)
