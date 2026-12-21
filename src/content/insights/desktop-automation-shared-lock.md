---
title: "認証画面の自動操作を安全に分ける：共有デスクトップの同時入力を防ぐ"
description: "複数の自動化が同じ画面を操作するとき、排他の範囲、競合時の停止、送信直前の再確認をどう設計するか紹介します。"
date: "2026-11-17T12:00:00+09:00"
author: gui
image: /images/insights/covers/multi-service-session-lifecycle-cover-v1.webp
tags: ["認証", "自動化", "運用"]
lastUpdated: "2026-12-21T09:45:00+09:00"
articleKind: implementation
processFigure:
  eyebrow: 構成図
  title: "利用申請から現在の担当まで"
  steps:
    - title: "入力"
      description: "利用申請"
      icon: i-lucide-inbox
    - title: "処理"
      description: "所有者を比較"
      icon: i-lucide-settings
    - title: "出力"
      description: "現在の担当"
      icon: i-lucide-check
---

複数の自動化が同じデスクトップを同時に操作すると、片方が開いた画面にもう片方が入力するおそれがあります。認証画面を扱う場合は、画面操作を一つずつに制限し、送信直前に対象を確認することが大切です。秘密情報や実際の接続先を使わない合成試験を例に説明します。

<figure class="article-diagram" data-layout="flow" data-tone="blue" data-count="3" aria-labelledby="diagram-desktop-lock">
  <figcaption><strong id="diagram-desktop-lock">画面操作の競合を防ぐ</strong><span>共有画面を使う範囲を一つの操作に限定します。</span></figcaption>
  <ol class="article-diagram__nodes">
    <li><strong>操作権を取得</strong><span>他の処理が使用中なら画面へ進まない。</span></li>
    <li><strong>対象を再確認</strong><span>送信前に画面と接続先を照合する。</span></li>
    <li><strong>解放と結果確認</strong><span>画面の操作後は結果を別に確認する。</span></li>
  </ol>
</figure>

## 同じデスクトップを共有資源として扱う

自動化ごとに別のロックを持っていても、実際に同じ画面へ入力するなら競合を防げません。同じデスクトップを使う処理が共通の排他に参加し、取得できない処理はクリックや入力の前に停止します。共有資源への同時アクセスを制御する仕組みの例として、[Windowsのミューテックスの説明](https://learn.microsoft.com/en-us/windows/win32/sync/using-mutex-objects)も参考になります。

排他は入力や画面遷移の間に維持し、送信前に現在の画面と接続先をもう一度確認します。待ち時間の長い外部処理まで画面を占有し続ける必要があるかは、実際に画面を使う範囲を確認して判断します。例外時の解放、処理中断後の画面状態、結果不明の送信をどう扱うかも設計に含めます。

## 合成画面で確認したこと

社内の登録済み認証経路では、画面遷移と送信前の再確認・操作を共有排他の範囲に入れました。固定の合成画面で、送信成功、競合による停止、多要素認証への遷移、クリック時の例外を検証しました。実際の認証情報を使った試験や、すべてのサイトでの動作を示すものではありません。

送信が一度行われたか不明な場合は、再送を重ねず、対象側の状態を確認します。ロックは誤入力のリスクを減らす仕組みであり、本人確認、認可、入力内容や送信結果の確認を代替しません。

## 最初に試すこと

架空のフォームを用意し、二つの処理を同時に開始します。一方だけが操作し、もう一方は入力前に停止すること、途中の例外でも次の処理が再開できることを確認します。画面が途中で変わるケースも追加し、再確認に失敗したら送信しないようにします。確認日：2026年11月17日。

## 画面操作の担当が交代した後の解放を試す

次の例を空のフォルダーに `check.mjs` として保存し、`node check.mjs` を実行します。Node.js 24.24.0 の標準機能だけを使います。

```js
let owner;
function acquire(id) {
  if (owner === undefined) owner = id;
  console.log(id, owner === id ? "enter" : "wait");
}
function release(id) {
  if (owner === id) owner = undefined;
}
acquire(1);
acquire(2);
release(1);
acquire(2);
release(1);
console.log("owner", owner);
```

**実行結果**（確認日 2026年12月21日）

```text
1 enter
2 wait
2 enter
owner 2
```

古い担当から遅れて届いた解放が、新しい担当の操作を中断しないことを確認します。IDは申請ごとに変えます。この例は逐次処理です。複数プロセスでは共有ストアで所有者の比較と変更を一体で行い、画面の操作前にも所有権を確認します。
