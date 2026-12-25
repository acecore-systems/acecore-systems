---
title: 打造无需知道地址即可赠送礼物的电商。如何将收件人的输入反映到下单人的界面
description: 一种设计：收件人在其他设备上填写地址后，仅向赠送人返回包含运费的金额。验证旧标签页或地址重复发送时的行为。
date: "2026-12-25T11:30:00+09:00"
author: gui
image: /images/insights/covers/cloudflare-payment-event-boundaries-cover-v1.webp
tags:
  - EC
  - Web API
  - JavaScript
processFigure:
  eyebrow: 结构图
  title: 双方界面与订单状态
  steps:
    - title: 收件人界面
      description: 确定配送地址
      icon: i-lucide-inbox
    - title: 订单服务
      description: 更新运费和订单版本
      icon: i-lucide-settings
    - title: 赠送人界面
      description: 仅重新获取支付金额
      icon: i-lucide-check
---

赠送人保持购物车页面打开时，收件人从另一部智能手机填写地址。支付按钮应何时启用？为避免按旧运费结算，需要同时实现界面更新处理和结算前版本确认。

实现礼品订单时，需构建一个 API，在收件人更新地址后拒绝按旧运费结算。

确认日期　2026年12月21日

## 从单个订单生成两种响应

下面的函数是示例，在完成身份验证和订单访问判定后的服务器端运行。仅向赠送人返回获准的字段。如果先将地址发送到浏览器，再用 CSS 隐藏，地址仍会留在通信数据中。

这是 Node.js 24 的运行示例。将以下代码保存至 `example.mjs`，然后执行 `node example.mjs`。

```javascript
import assert from "node:assert/strict";
const order = { rev: 1, price: 3000, shipping: null, address: null };
const notices = new Set();
function sender() {
  const { rev, price, shipping } = order;
  return { rev, total: shipping === null ? null : price + shipping };
}
function receive(address) {
  if (order.address !== null) return;
  Object.assign(order, { address, shipping: 600, rev: order.rev + 1 });
  notices.add("gift-42:ready");
}
const old = sender();
receive("架空の配送先");
receive("別の入力");
const latest = sender();
assert.equal(old.total, null);
assert.notEqual(old.rev, order.rev);
assert.deepEqual(latest, { rev: 2, total: 3600 });
assert.equal(notices.size, 1);
console.log(JSON.stringify(latest), notices.size);
```

执行结果

```text
{"rev":2,"total":3600} 1
```

即使输入2次，通知候选也只有1条。返回给赠送人的只有版本号和合计金额。在现有礼品功能中，我们也通过模拟订单确认了注册后的邮件1封，以及在其他标签页中运费和合计金额的显示。

使用[MDN 页面可见性 API](https://developer.mozilla.org/ja/docs/Web/API/Page_Visibility_API)确认规范。

## 返回标签页时重新获取数据

在浏览器中通过 visibilitychange 切换为可见状态时重新获取数据，即可将更新发送给查看邮件后返回的用户。同时为保持页面打开的用户保留手动更新功能。如果响应以相反顺序返回，则不渲染比当前版本更旧的版本。

结算时，服务器重新计算版本号和金额，如果不一致则要求重新确认。上述示例中的内存 Set 无法在进程间共享。在生产环境中，应为订单 ID 和通知类型添加唯一约束，并在同一事务中保存地址的首次确定和通知预订。

以下是用于集成的摘录，不包含在上述执行结果中。

```javascript
// ブラウザ側。render は画面表示用の関数
let shown = 0;
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState !== "visible") return;
  const res = await fetch("/api/gift/current", { cache: "no-store" });
  if (!res.ok) return;
  const view = await res.json();
  if (view.rev > shown) {
    shown = view.rev;
    render(view);
  }
});
```

请参阅[MDN 的 fetch](https://developer.mozilla.org/ja/docs/Web/API/Window/fetch)。

## 如果在界面未更新时按下购买按钮

在完成下单人身份验证和目标订单访问确认的服务器端执行。地址存放在单独的存储位置，这里仅传递计费类别和版本号。示例中将商品金额固定为1000日元。

通过[Fetch 响应确认](https://developer.mozilla.org/ja/docs/Web/API/Fetch_API/Using_Fetch)，可以确认所使用功能的规范。

在空的工作文件夹中，将以下代码保存为 `lab.py`，并使用 Python 3.13 执行 `python lab.py`。

```python
import sqlite3
db=sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE orders(id INT PRIMARY KEY,rev INT,zone TEXT,state TEXT);
CREATE TABLE outbox(id INT,kind TEXT,amount INT,PRIMARY KEY(id,kind));
INSERT INTO orders VALUES(1,1,'near','open');
""")
def checkout(order,rev,amount):
    db.execute("BEGIN IMMEDIATE")
    with db:
        row=db.execute("SELECT rev,zone FROM orders WHERE id=? AND state='open'",(order,)).fetchone()
        if not row: return 409
        price=1000+{"near":300,"far":800}[row[1]]
        if (rev,amount)!=(row[0],price): return 409
        db.execute("UPDATE orders SET state='pending' WHERE id=?",(order,))
        db.execute("INSERT INTO outbox VALUES(?,'pay',?)",(order,price))
        return 202
with db:
    db.execute("UPDATE orders SET zone='far',rev=rev+1 WHERE id=1 AND state='open'")
codes=[checkout(1,*p) for p in [(1,1300),(2,1300),(2,1800),(2,1800)]]
assert codes==[409,409,202,409]
print(codes,db.execute("SELECT * FROM outbox").fetchall())
```

验证结果

```text
[409, 409, 202, 409] [(1, 'pay', 1800)]
```

收到409的界面会重新获取订单，显示差额，并要求购买者确认。202仅处理到保存支付请求为止。随后由其他处理以订单 ID 和支付尝试编号为键向支付方发起请求，并在确认结果后完成处理。如果允许在保留状态下更改地址，金额将再次产生偏差，因此接收侧也应将 open 纳入更新条件。

相关文章　[支付事件处理](/insights/cloudflare-payment-event-boundaries/)
