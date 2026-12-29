---
title: CSV 差异同步时应比较什么？区分获取时间与业务数据
description: 一种仅发送每日更新的 CSV 中的新增行和订正的方法。本文通过获取时间变更、缺失行以及相同数据的重复执行等示例进行说明。
date: "2026-12-29T11:30:00+09:00"
author: gui
image: /images/insights/covers/private-dashboard-access-and-aggregation-cover-v1.webp
tags:
  - Python
  - CSV
  - 数据同步
processFigure:
  eyebrow: 结构图
  title: 原始文件与发送台账的关系
  steps:
    - title: 数据来源
      description: 保存原始文件和获取时间
      icon: i-lucide-inbox
    - title: 差异判定
      description: 使用固定 ID 比较业务字段
      icon: i-lucide-settings
    - title: 发送目标
      description: 确认反映后更新台账
      icon: i-lucide-check
---

文件每天都会更新，但实际变化的只有获取时间。如果根据原始文件的哈希值来决定是否发送，每天早晨所有行都会成为更新对象。

为向外部系统同步 CSV 的人员构建一种机制，使其不遗漏更新，并能重新发送相同的变更。

确认日期　2026年12月21日

## 行相同与值相同

将源数据中不变的设施 ID 作为匹配键。名称会发生订正，因此属于比较对象。表格的列顺序和获取时间不纳入发送判定，但为了便于调查，会在原始文件中保留。

使用 Python 3.13，将以下代码保存为 `example.py`，并运行 `python example.py`。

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

执行结果

```text
send ['02', '03'] review ['04']
repeat []
```

01 仅时间发生变化，02 为订正，03 为新增。已无法找到的 04 将保留为待确认状态。即使当天获取在页面中途停止，也不会删除其余设施。

确认规范时使用 [SQLite 的 UPSERT](https://www.sqlite.org/lang_upsert.html)。

## 收不到接收确认的日子

如果在发送与台账更新之间停止，下次仍会出现相同的差异。在发送目标处，将同时记录原始 ID 和变更版本，并设计为同一版本的重发不会增加历史记录。在更改名称规范化规则的那天，不发送数据，而是先比较行数。

在实际采集工具中，我们也尝试了排除仅获取时间或原始文件哈希发生变化的情况，并防止临时执行与定期处理同时写入。本例验证的是差异判定。无人值守运行的持续性以及从外部网站获取的成功率需另行衡量。

也请参阅 [SQLite 的事务](https://www.sqlite.org/lang_transaction.html)。

## 将差异与待发送数据一并保存

这是从单一的导入处理起，依次将数据传递给接收方的一个示例。由于将变更恢复到原始状态的修改也要保留在历史记录中，仅凭内容哈希判断重复会带来问题。我们将 A→B→A 分为三个版本。

通过 [Python 的 CSV 读取](https://docs.python.org/ja/3/library/csv.html)，可以确认所用功能的规范。

在空的工作文件夹中，将以下代码保存为 `lab.py`，并使用 Python 3.13 运行 `python lab.py`。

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

验证结果

```text
[(1, 'A'), (2, 'B'), (3, 'A')]
```

我们模拟了在第 1 条被接收后立即断开通信的状态。即使重新发送，历史记录仍为 3 行。如果接收方还要更新当前值，则在与追加历史相同的事务内，仅当接收版本大于当前版本时才覆盖。原始 ID 按字符串读取，并保留开头的 0。只有在能够验证已获取全量数据时，才将缺失行解释为删除。

相关文章　[公开数据的再次导入](/insights/public-register-snapshot-review/)
