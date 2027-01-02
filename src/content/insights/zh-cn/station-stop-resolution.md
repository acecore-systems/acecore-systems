---
title: 「船桥站」中混入远方公交站：路线搜索时，车站名称究竟要规范化到什么程度
description: 本文从一个与车站同名的公交站混入路线搜索的例子入手，介绍如何考虑字符宽度、线路名称和交通类型来筛选候选结果的 JavaScript 方法。
date: "2027-01-01T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-seo-and-structured-data-cover-v2.webp
tags:
  - 路线搜索
  - Unicode
  - JavaScript
processFigure:
  eyebrow: 结构图
  title: 从搜索词到选择车站的流程
  steps:
    - title: 搜索框
      description: 统一空白与字符宽度
      icon: i-lucide-inbox
    - title: 筛选候选
      description: 核对交通类型与名称
      icon: i-lucide-settings
    - title: 车站分组
      description: 唯一时选择，多个时展示
      icon: i-lucide-check
---

搜索「JR 船桥站」时，另一个地区的「船桥」公交站也会进入候选结果。如果先删掉「站」再搜索，就会连用户指定了铁路这一线索也一起丢失。

实现车站名称候选选择功能的人，会编写如下处理逻辑：在保留同名车站的同时，按距当前位置由近到远的顺序排序。

确认日期 2026年12月21日

## 决定在规范化之前要保留哪些信息

下表是虚构的索引。同一车站按不同线路区分的记录会按照分组 ID 进行汇总。另一方面，其他地区的同名车站则保留为不同的 ID。下面仅介绍处理 JR 前缀的简化示例。

以下是在 Node.js 24 中的运行示例。将以下代码保存到 `example.mjs`，然后运行 `node example.mjs`。

```javascript
import assert from "node:assert/strict";
const rows = [
  ["船橋", "rail", "R1", "JR"],
  ["船橋", "rail", "R1", "私鉄"],
  ["船橋", "bus", "B1", "市内"],
  ["船橋", "bus", "B2", "郊外"],
  ["中央", "rail", "R2", "JR"],
  ["中央", "rail", "R3", "JR"],
];
function search(raw) {
  let q = raw.normalize("NFKC").replace(/\s+/gu, "");
  const jr = q.startsWith("JR");
  const rail = jr || q.endsWith("駅");
  q = q.replace(/^JR/u, "").replace(/駅$/u, "");
  const hits = rows.filter(
    ([name, kind, id, op]) =>
      name === q && (!rail || kind === "rail") && (!jr || op === "JR"),
  );
  return [...new Set(hits.map((r) => r[2]))];
}
assert.deepEqual(search("ＪＲ　船橋駅"), ["R1"]);
for (const q of ["船橋", "船橋駅", "中央駅"])
  console.log(q, search(q).join(","));
```

运行结果

```text
船橋 R1,B1,B2
船橋駅 R1
中央駅 R2,R3
```

「船桥」有 3 个候选，「船桥站」有 1 个候选，仅从铁路来看「中央站」也有 2 个候选。无法缩小到唯一候选时，会同时标注地区和线路。设计上还会保留原始搜索词，避免重新选择时要求用户再次输入。

使用[JavaScript 字符串规范化](https://developer.mozilla.org/ja/docs/Web/JavaScript/Reference/Global_Objects/String/normalize)来确认规范。

## 真实数据中容易遗漏的例子

在实际应用案例中，2 个远方的同名公交站阻碍了车站的识别。真实数据中也有名称本身以「站」结尾的车站，因此应先检查正式名称的完全匹配，并允许在界面上指定类型。

NFKC 转换的范围不只是字符宽度。不要覆盖原文，而是将搜索列分开，并对输入和索引应用相同的规则。同样重要的是，创建车站分组时不能仅凭名称一致就做决定。

另请参阅[Python 的 Unicode 规范化](https://docs.python.org/ja/3/library/unicodedata.html)。

## 当前位置仅用于对候选进行排序

使用按名称和交通类型筛选后的候选结果。分组 ID 从可换乘车站的对应表中获取。坐标为说明用的虚构值，以度为单位传入纬度和经度。

通过[Set 去重](https://developer.mozilla.org/ja/docs/Web/JavaScript/Reference/Global_Objects/Set)，可以确认所使用功能的规范。

以下是在 Node.js 24 中的运行示例。将以下代码保存到 `lab.mjs`，然后使用 `node lab.mjs` 运行。

```javascript
import assert from "node:assert/strict";
const rows = [
  { group: "R2", stop: "a", lat: 35.01, lon: 140 },
  { group: "R2", stop: "b", lat: 35.02, lon: 140 },
  { group: "R3", stop: "c", lat: 35.3, lon: 140 },
];
function rank(hits, origin) {
  const groups = new Map();
  for (const h of hits) {
    const k = Math.PI / 180;
    const d = origin
      ? 6371000 *
        k *
        Math.hypot(
          h.lat - origin.lat,
          (h.lon - origin.lon) * Math.cos(origin.lat * k),
        )
      : null;
    const old = groups.get(h.group);
    if (!old || d < old.d) groups.set(h.group, { ...h, d });
  }
  return [...groups.values()].sort(
    (a, b) => a.d - b.d || a.group.localeCompare(b.group),
  );
}
const near = rank(rows, { lat: 35.29, lon: 140 });
assert.deepEqual(
  near.map((x) => x.group),
  ["R3", "R2"],
);
assert.equal(rank(rows, null).length, 2);
console.log(near.map((x) => [x.stop, Math.round(x.d)]));
```

验证结果

```text
[ [ 'c', 1112 ], [ 'b', 30023 ] ]
```

即使把更近的 R3 放在前面，R2 也仍会保留。R2 的显示距离使用更近一侧的站台 b。这是为近距离场景做的概算直线距离，无法由此了解步行时间。如果没有位置信息，就不显示距离，而是附上线路名称或所在市町村名称，让用户自行选择。选择之后传递的不是显示字符串，而是对应表中的 ID。
