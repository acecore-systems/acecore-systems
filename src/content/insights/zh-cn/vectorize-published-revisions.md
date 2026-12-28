---
title: Vectorize 搜索中不显示旧文章。与 D1 公开版本核对的方法
description: 将 Vectorize 的候选结果与 D1 的公开台账进行核对，用少量数据试用排除已撤下文章和修订前摘要的方法。
date: "2026-12-28T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-cloudflare-site-architecture-cover-v2.webp
tags:
  - Vectorize
  - Cloudflare D1
  - 站内搜索
processFigure:
  eyebrow: 结构图
  title: 从搜索候选到公开结果
  steps:
    - title: 索引
      description: 返回带版本的 ID
      icon: i-lucide-inbox
    - title: 公开台账
      description: 按文档 ID 和版本核对
      icon: i-lucide-settings
    - title: 搜索界面
      description: 仅显示公开中的正文
      icon: i-lucide-check
---

文章刚设为非公开后，搜索结果中可能会残留之前的摘要。在搜索索引与公开设置分别更新的系统架构中，即使等待索引更新期间，搜索仍会运行。

为使用 Vectorize 构建文章搜索的人，实现在保持搜索排名的同时移除非公开文章和旧版本的处理。

确认日期　2026年12月21日

## 即使数量一致也会检索到旧 ID 的示例

将文章 ID 与版本号组合使用。索引仅返回候选 ID，要显示的字符串在核对后从公开台账中获取。在下面的示例中，两者都是3条，但实际可以显示的只有1条。

Python 3.13 中，将以下代码保存到 `example.py`，并执行 `python example.py`。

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

运行结果

```text
missing [('a', 2), ('d', 1)]
stale [('a', 1), ('c', 1)]
after removal []
```

a 的旧版本和非公开的 c 将被排除，b 撤下后结果将为空。即使隐藏旧标题，若原样返回索引摘要也毫无意义。相同核对也适用于高亮和搜索建议。

请使用 [Vectorize 元数据过滤](https://developers.cloudflare.com/vectorize/reference/metadata-filtering/)确认相关规格。

## 将候选核对与索引全量核对区分开来

在全量检查中，将公开用 D1 的 883 条记录与专用索引 ID 进行比对，从搜索结果中排除了 2 条旧版本。只有齐全所有 ID 时，才能使用上面的集合差。仅查看相似搜索的前几条结果，无法判断其余内容是否未注册。

生产环境中，一并查询候选结果，并按原始顺序重新排序。元数据预过滤可以减少不必要的获取，但如果还要考虑刚设为非公开的情形，则需要在分发侧进行公开判定。无法核对时，不返回旧正文，而是暂停搜索。

请同时参考 [D1 查询与批处理执行](https://developers.cloudflare.com/d1/worker-api/d1-database/)。

## 用一次 SQL 将搜索结果回查至公开数据

将索引 ID 固定为文章与版本的组合。在 Worker 中假定传入 const { matches } = await env.INDEX.query(embedding, { topK: 8 }) 所得到的数组。嵌入向量使用与注册时相同的模型。以下仅固定该响应，并在本地 D1 中准备公开专用表。

通过 [Vectorize 的初始设置](https://developers.cloudflare.com/vectorize/get-started/intro/)、[D1 的占位符](https://developers.cloudflare.com/d1/worker-api/prepared-statements/)，可以确认所用功能的规格。

在空文件夹中依次执行 `npm init -y`、`npm install --save-exact miniflare@4.20260722.0`。在 Node.js 24 环境下，将以下代码保存到 `lab.mjs`，并使用 `node lab.mjs` 启动本地环境。无需部署到 Cloudflare。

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

验证结果

```text
[ 'A' ]
```

B 将被移除，只剩下 A。不要依赖 IN 子句的返回顺序，请根据候选顺序组装结果。先更新公开表，在新版索引注册完成之前允许搜索遗漏，这是该设计的前提。取消公开时，同时清除搜索缓存。如果是会员限定内容，请与公开表分开，并将浏览权限加入 SQL 条件。

相关文章　[Vectorize 搜索的引入](/insights/cloudflare-vectorize-implementation-guide/)
