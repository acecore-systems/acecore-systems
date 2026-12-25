---
title: "住所を知らない相手に贈れるECを作る。受取人の入力を注文者の画面に反映する方法"
description: "受取人が別端末で住所を入れたら、贈り主には送料を含む金額だけを返す設計。古いタブや住所の再送時の挙動を検証します。"
date: "2026-12-25T11:30:00+09:00"
author: gui
image: /images/insights/covers/cloudflare-payment-event-boundaries-cover-v1.webp
tags: ["EC", "Web API", "JavaScript"]
processFigure:
  eyebrow: 構成図
  title: "二人の画面と注文の状態"
  steps:
    - title: "受取人の画面"
      description: "配送先を確定"
      icon: i-lucide-inbox
    - title: "注文サービス"
      description: "送料と注文の版を更新"
      icon: i-lucide-settings
    - title: "贈り主の画面"
      description: "支払額だけを再取得"
      icon: i-lucide-check
---

贈り主がカートを開いたまま、受取人が別のスマホから住所を入れます。支払いボタンをいつ有効にするか。古い送料で決済されないためには、画面を最新にする処理と、決済直前の版の確認が両方必要です。

ギフト注文を実装する人が、受取人の更新後に古い送料で決済を受け付けないAPIを作ります。

確認日　2026年12月21日

## 一つの注文から二つの応答を作る

下の関数は、本人確認と注文へのアクセス判定が終わったサーバー内で使う例です。贈り主には許可した項目だけを返します。ブラウザへ住所を送ってからCSSで隠す方法では、通信内容に住所が残ります。

Node.js 24 での実行例です。次のコードを `example.mjs` に保存し、`node example.mjs` を実行します。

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

実行結果

```text
{"rev":2,"total":3600} 1
```

入力を2回行っても通知候補は1件。贈り主に返るのは版と合計だけです。既存のギフト機能でも、模擬注文を使い、登録後のメール1通と別タブでの送料・合計表示を確認しました。

仕様の確認には[MDNのページ可視性API](https://developer.mozilla.org/ja/docs/Web/API/Page_Visibility_API)を使います。

## 戻ってきたタブで再取得する

ブラウザの visibilitychange で表示状態になったときに再取得すれば、メールを見て戻った人にも更新が届きます。開いたまま使う人のために手動更新も残します。応答が逆順に返る場合は、今より古い版を描画しません。

決済時はサーバーで版と金額を再計算し、不一致なら再確認を求めます。上の例のメモリ上のSetはプロセス間では共有されません。本番では注文IDと通知種別に一意制約を付け、住所の初回確定と通知予約を同じ取引で保存します。

以下は組み込み用の抜粋です。上の実行結果には含みません。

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

[MDNのfetch](https://developer.mozilla.org/ja/docs/Web/API/Window/fetch)も参照してください。

## 画面が古いまま購入ボタンが押されたら

注文者の認証と対象注文へのアクセス確認を終えたサーバーで実行します。住所は別の保管先に置き、ここに渡すのは料金区分と版だけです。例では商品代を1000円に固定します。

[Fetchでの応答の確認](https://developer.mozilla.org/ja/docs/Web/API/Fetch_API/Using_Fetch)で、利用する機能の仕様を確認できます。

空の作業フォルダで次のコードを `lab.py` に保存し、Python 3.13 で `python lab.py` を実行します。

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

検証結果

```text
[409, 409, 202, 409] [(1, 'pay', 1800)]
```

409を受けた画面は注文を再取得して差額を示し、購入者に確認を求めます。202は決済依頼の保存までです。別の処理で注文IDと決済試行番号をキーに決済先へ依頼し、結果確認後に確定します。保留中の住所変更を許すと再び金額がずれるため、受取側でもopenを更新条件に含めます。

関連記事　[決済イベントの処理](/insights/cloudflare-payment-event-boundaries/)
