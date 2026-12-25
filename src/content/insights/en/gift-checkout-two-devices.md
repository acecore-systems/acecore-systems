---
title: "Build an e-commerce gift site for recipients whose addresses you don't know: reflecting recipient input on the purchaser's screen"
description: A design that returns only the total including shipping to the gift giver when the recipient enters the address on a separate device. We verify how stale tabs and address resubmission are handled.
date: "2026-12-25T11:30:00+09:00"
author: gui
image: /images/insights/covers/cloudflare-payment-event-boundaries-cover-v1.webp
tags:
  - EC
  - Web API
  - JavaScript
processFigure:
  eyebrow: Structure diagram
  title: Both screens and the order state
  steps:
    - title: Recipient's screen
      description: Confirm the delivery address
      icon: i-lucide-inbox
    - title: Order service
      description: Update shipping cost and order version
      icon: i-lucide-settings
    - title: Gift giver's screen
      description: Refetch only the payment amount
      icon: i-lucide-check
---

The gift giver leaves the cart open while the recipient enters their address on a different smartphone. When should the payment button become active? To prevent checkout at an outdated shipping cost, you need both a process to bring the screen up to date and a version check immediately before payment.

Build an API for gift orders that does not accept payment at an outdated shipping cost after the recipient updates their address.

Last verified: 2026/12/21

## Creating two responses from one order

The function below is an example for use inside a server after identity verification and access control for the order are complete. It returns only the permitted fields to the gift giver. Sending the address to the browser and hiding it with CSS leaves the address in the network traffic.

This is an example running on Node.js 24. Save the following code to `example.mjs` and run `node example.mjs`.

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

Execution result

```text
{"rev":2,"total":3600} 1
```

Even if the input is performed 2 times, there is only 1 notification candidate. Only the version and total are returned to the gift giver. Using a mock order in an existing gift feature as well, we verified 1 email after registration and the shipping cost and total displayed in a separate tab.

Use [MDN's Page Visibility API](https://developer.mozilla.org/ja/docs/Web/API/Page_Visibility_API) to check the specification.

## Refetch when returning to the tab

If you refetch on the browser's visibilitychange when the page becomes visible, users who return after checking their email will also receive the update. Keep a manual refresh option for users who leave the page open. If responses arrive out of order, do not render a version older than the current one.

At payment, the server recalculates the version and amount, and requests re-confirmation if they differ. The in-memory Set in the example above is not shared across processes. In production, add a unique constraint on the order ID and notification type, and store the initial address confirmation and notification reservation in the same transaction.

The following is an excerpt for integration. It is not included in the execution result above.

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

See also [MDN's fetch](https://developer.mozilla.org/ja/docs/Web/API/Window/fetch).

## If the purchase button is pressed while the screen is outdated

Run this on the server after authenticating the purchaser and confirming access to the target order. Store the address separately, and pass only the rate category and version here. In this example, the product price is fixed at 1000 yen.

You can check the specification of the feature you use in [Checking a response with Fetch](https://developer.mozilla.org/ja/docs/Web/API/Fetch_API/Using_Fetch).

In an empty working folder, save the following code to `lab.py` and run it with Python 3.13 using `python lab.py`.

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

Verification result

```text
[409, 409, 202, 409] [(1, 'pay', 1800)]
```

A screen that receives 409 refetches the order, shows the difference, and asks the purchaser to confirm. 202 only covers saving the payment request. A separate process then sends the request to the payment provider, using the order ID and payment attempt number as the key, and finalizes it after confirming the result. Allowing a pending address change would cause the amount to drift again, so the recipient side also includes open in the update conditions.

Related article: [Processing payment events](/insights/cloudflare-payment-event-boundaries/)
