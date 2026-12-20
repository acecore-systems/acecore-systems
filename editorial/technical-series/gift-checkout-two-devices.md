---
title: "住所を知らない相手に贈れるECを作る。受取人の入力を注文者の画面に反映する方法"
description: "受取人が別端末で住所を入れたら、贈り主には送料を含む金額だけを返す設計。古いタブや住所の再送時の挙動を検証します。"
date: "{{PUBLISH_DATE}}"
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

## 一つの注文から二つの応答を作る

下の関数は、本人確認と注文へのアクセス判定が終わったサーバー内で使う例です。贈り主には許可した項目だけを返します。ブラウザへ住所を送ってからCSSで隠す方法では、通信内容に住所が残ります。

Node.js 24 での実行例です。拡張子 .mjs で保存し、node example.mjs のように実行します。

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

## 参考資料

- [MDNのページ可視性API](https://developer.mozilla.org/ja/docs/Web/API/Page_Visibility_API)
- [MDNのfetch](https://developer.mozilla.org/ja/docs/Web/API/Window/fetch)
- [決済イベントの処理](/insights/cloudflare-payment-event-boundaries/)
