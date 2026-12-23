---
title: 当 Durable Objects 的 SQL 读取过多时：使用索引获取每个商品的最新历史记录
description: 对比添加索引前后的 SQLite 查询计划。解释使用包含 477 个商品的合成数据时读取量减少的原因，以及在 Durable Objects 中进行测量的位置。
date: "2026-12-23T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-performance-tuning-cover-v2.webp
tags:
  - Cloudflare
  - SQLite
  - Durable Objects
processFigure:
  eyebrow: 结构图
  title: 按商品的同步判定
  steps:
    - title: 同步处理
      description: 传递一个商品 ID
      icon: i-lucide-inbox
    - title: 历史记录表
      description: 按商品 ID 和序号查询
      icon: i-lucide-settings
    - title: 发送判定
      description: 比较最近的已确认版本
      icon: i-lucide-check
---

当使用包含 477 个商品的合成数据复现每分钟运行的商品同步时，历史记录查询的读取行数超过了一千万行。原因是每次按商品查询“最后发送的是哪个版本”时，都会重新读取不断增长的已确认历史记录。

本文面向在采用 SQLite 后端的 Durable Objects 上运行按商品同步的开发者。我们将向本地对象对同一查询重复执行 2 次，判断在不改变返回值的前提下能否减少读取行数。

确认日期　2026年12月21日

## 即使加上 LIMIT 1，需要扫描的行数也不会减少

假设有一个按商品递增序号的台账。我们需要的是某个商品最大序号对应的值。在查询条件中，将商品 ID 放在最前，其次放置排序键。首先在本地分别确认返回值和查询计划。

使用 Python 3.13，将以下代码保存到 `example.py`，然后执行 `python example.py`。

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

执行结果

```text
['SCAN log', 'USE TEMP B-TREE FOR ORDER BY']
['SEARCH log USING INDEX latest (item=?)']
42-39
```

最初的计划中会显示 SCAN，创建索引后则会显示 SEARCH 和索引名称。两种情况下的答案都是 42-39。由于计划的显示名称会随 SQLite 版本而变化，这里仅自动判定返回值。

可使用 [SQLite 查询计划](https://www.sqlite.org/eqp.html) 确认规范。

## 在迁移到 Durable Objects 之前

在 SQLite 后端对象中，将相同的 SELECT 传递给 ctx.storage.sql.exec，并记录游标的 rowsRead。首次启动时的索引创建与平常读取应分开计量。如果按商品重复处理，请累计 1 轮的总计。

以下是用于嵌入的摘录，不包含在上述执行结果中。

```javascript
// SQLite バックエンドの Durable Object 内で、上と同じ表を使う例
const cursor = ctx.storage.sql.exec(
  "SELECT value FROM log WHERE item=? ORDER BY rev DESC LIMIT 1",
  itemId,
);
const row = cursor.toArray()[0];
console.log({ rowsRead: cursor.rowsRead, found: Boolean(row) });
```

此外，在 Workerd 中复现包含 477 个商品同步的测试中，历史记录查询行数从 10,011,276 行减少到 43,880 行。约 99.56% 是针对该查询的数字。上面的小型台账是用于观察查询计划的示例，并不表示账单或生产整体的减少比例。

如果现有台账中存在重复的相同序号，唯一索引创建将失败。如果台账只有时间，则请先选定一个 ID 来确定同一时刻的顺序。

另请参阅 [Durable Objects 的 SQLite 存储 API](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)。

## 在实际的 Durable Object 中测量行数

接下来创建一个对象，并在同一实例中测量创建索引前后的行数。仅用于本地测试，每次都从空存储开始。由于希望商品 ID 与序号的组合是唯一的，请在迁移前使用 GROUP BY item, rev HAVING COUNT(*) > 1 检查是否有重复。

可通过 [创建 Durable Objects](https://developers.cloudflare.com/durable-objects/get-started/) 查看所用功能的规范。

在空文件夹中依次执行 `npm init -y`、`npm install --save-exact miniflare@4.20260722.0`。使用 Node.js 24 将以下代码保存到 `lab.mjs`，并使用 `node lab.mjs` 启动本地环境。无需部署到 Cloudflare。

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

验证结果

```text
19 1020 1
```

输出依次为最新序号、无索引时的行数和有索引时的行数。第二次使用同一对象时索引已经存在，无法比较改善幅度。请结束用于测量的进程并重新创建。在生产环境中，应将建表和初始数据导入从请求处理中分离出来，首先在一个对象上同时比较写入时间和读取行数。

相关文章　[搜索数据的同步](/insights/cloudflare-vectorize-safe-implementation/)
