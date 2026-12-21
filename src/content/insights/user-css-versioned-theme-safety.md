---
title: "ユーザーCSSと公開テーマを安全に扱う：検証・版固定・停止の設計"
description: "GUIと手書きCSSの共通正本、描画の安全境界、固定版ストアテーマの即時適用を解説。ページ用と一覧カード用の独立、本人プレビュー、下書き保存と公開操作を整理します。"
date: "2026-10-06T01:10:00+09:00"
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
image: /images/insights/covers/user-css-versioned-theme-safety-cover-v1.webp
tags: ["CSS", "Security", "Web"]
callout:
  type: note
  title: "実装確認と利用者の通し検証を区別"
  text: "CSS/GUI編集、固定版ストア、即時適用、ページと一覧カードの独立、本人プレビューは統合・本番配信と公開表示を確認しています。認証済み操作は合成プロフィールで検証しました。実本人の同意・適用・編集保存・公開の通し受入と有料販売は未実証です。"
articleKind: implementation
processFigure:
  eyebrow: 構成図
  title: "選択した版から表示するテーマまで"
  steps:
    - title: "入力"
      description: "選択した版"
      icon: i-lucide-inbox
    - title: "処理"
      description: "公開済みの版を参照"
      icon: i-lucide-settings
    - title: "出力"
      description: "表示するテーマ"
      icon: i-lucide-check
---

> 2026年11月追記：生成テーマがサイト共通ヘッダーやフッターの寸法を変えないよう、表示時の信頼済みルールで共通領域の寸法を保ち、配色などの装飾は残しました。プロフィール本文の配置は別に扱い、保存済みCSSや公開snapshotを書き換えません。公開・編集・生成候補・ストア見本を異なる画面幅で確認した事例です。

プロフィールの配色や余白をGUIで変え、CSSでレイアウト全体も編集できる仕組みには、画面の操作性と公開するコードの安全性の両方が必要です。匿名化した実装事例から、編集と配布の境界を整理します。

## 見た目の自由度と配布機能を別々に選ぶ

自分のプロフィールだけを編集するなら、まず対象領域のスコープと保存競合を検証します。他人へ配布するなら、固定版ID・利用条件・停止時の標準表示まで追加で必要です。Gridと疑似要素を含む小さなテーマで、外側のナビゲーションが変わらず、作者の新版でも適用済み版が変わらないか試します。

[W3C Selectors：セレクターの適用範囲を確認する](https://www.w3.org/TR/selectors-4/)

## CSS正本をGUIと直接編集で共有する

その後の拡張では、CSS全体をテーマの正本にし、GUIも同じCSSの対象宣言を書き換える構成にしました。手書きのコメント、GUIが扱わない宣言、レスポンシブ指定を保持します。従来のGUI設定と追加CSSを持つ形式も、編集可能なCSS全体へ引き継ぎます。補助的な一覧表示用の設定だけを変えて、描画CSSまで変わったことにはしません。

CSS/GUI編集と本人プレビューの拡張は統合・CI・本番配信を確認しています。認証済みの操作検証には合成プロフィールを使い、実本人が編集・保存・公開したことの証明とは区別します。

## 豊富なCSS構文を描画領域に閉じる

小さなプロパティ許可表による初期の制限を広げ、Grid・Flex、変数、グラデーション、疑似要素、変形、アニメーション、`@media`・`@supports`・`@container`などを扱います。一方、任意のCSSを検査せず挿入する構成にはしません。構文木を解析し、各セレクターの枝を決められたプロフィール領域の子孫へ閉じます。条件付きルールの中にも同じ境界を適用し、領域の外側の運営導線やライセンス表示はテーマの対象にしません。[W3C Selectors](https://www.w3.org/TR/selectors-4/)はセレクターの仕様を確認する入口です。

変数とkeyframes名は公開CSSで固有の名前へ変換し、外側UIの変数や別テーマのアニメーションとの干渉を避けます。原文の名前は編集用に保持します。外側の描画wrapperによるcontainmentとisolationも併用し、広いレイアウト指定の影響をプロフィール領域へ閉じます。

外部リソースの取得、`@import`・`@font-face`などのglobalなルール、解析不能な記述、CSS nesting、HTMLのstyle終端、名前を安全に確定できないアニメーション指定は拒否します。入力と生成後の容量も検査します。公開時とsnapshotの読込み時には、スコープ・固有名・検証済みcanonical文字列の一致を再確認します。広い構文への対応は、すべてのブラウザーで同じ表示になる保証ではありません。

## 試着・CSSの保存・ストア適用で反映先を決める

手書きCSSやGUIの編集、試着、下書き保存は、本人の編集中の表示を変えます。保存したCSSを訪問者へ見せるには、別のプロフィール公開操作が必要です。保存の競合を検出し、再送で版や下書きを重複更新しない境界を保ちます。

ストアで公開・利用可能な固定版テーマを選び、本人が利用条件に同意して適用した場合は、公開中のプロフィールの見た目へすぐ反映します。編集中の本文・画像を公開せず、既存の公開内容を保持してテーマだけを変えます。未公開のプロフィールを公開状態へ変えません。ストア適用と、手書きCSSの下書き保存を同じ操作として説明しないことが重要です。

<figure class="article-diagram" data-layout="boundary" data-tone="violet" data-count="3" aria-labelledby="diagram-user-css-versioned-theme-safety">
  <figcaption>
    <strong id="diagram-user-css-versioned-theme-safety">CSS編集とストア適用の反映先</strong>
    <span>公開中のプロフィールにストアテーマを適用すると、選んだ用途の見た目だけが即時反映されます。</span>
  </figcaption>
  <ol class="article-diagram__nodes">
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">1</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 3h10l4 4v14H5z"/><path d="M15 3v5h5M8 12h8M8 16h6"/></svg></span>
      <strong>CSS/GUI編集</strong>
      <span>本人プレビューと下書き保存。公開は別操作。</span>
    </li>
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">2</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5M8 10l2 2 3-4"/></svg></span>
      <strong>固定版ストア適用</strong>
      <span>利用可能な公開版と同意を確認。未公開プロフィールは公開しない。</span>
    </li>
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">3</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg></span>
      <strong>ページと一覧を独立</strong>
      <span>用途ごとのCSS・下書き・公開版を保持。</span>
    </li>
  </ol>
</figure>

## ページと一覧カードを独立させ、本人の内容で試す

プロフィールページとディレクトリの一覧カードは、CSS、下書き、公開版、適用元、ストアの用途を別々に持ちます。ページテーマを選んでも一覧の見た目は変えず、用途の違う固定版の適用や用途変更を拒否します。一覧カードは共通の寸法とレスポンシブ境界を保ち、長い活動名・説明で表示を確認します。

設定画面では保存済みの本人プレビューとテーマ名を示し、同じ画面から対象のストア選択と編集へ進めます。ビジュアル編集とコード編集を切り替えても、未保存の名前・CSS・競合検出用の版を保持します。テーマ見本だけでなく本人の内容で試し、保存は選んだ対象の下書きだけへ反映します。

## 他人の更新で利用中の見た目を変えない

配布テーマは変更できる一覧情報と、不変の版を分けます。利用者は版IDを指定して取り込み、作者が新版を出しても既存の下書きや公開版を勝手に変更しません。適用元と版、利用条件の出典は編集後も保持します。公開プロフィールが私的な状態に戻っても、作者の下書きの名前や画像がテーマ配布物へ漏れないようにします。

## 掲載終了と運営停止を分ける

作者による掲載終了は、新しい発見・適用を止めても、既存の固定版利用を直ちに失効させる操作とは限りません。一方、危険なテーマの運営停止では公開取得や既存snapshotのCSSを止め、標準の見た目へ戻す境界が必要です。古いsnapshotへ切り戻しても現在の停止状態を確認し、停止前のCSSを復活させない設計にします。

## 公開前に確かめること

範囲外セレクター、外部通信、容量、保存競合、再送、掲載終了、運営停止、切戻しを検査します。固定版・CSS/GUI編集・対象独立・本人プレビューの本番配信と、公開カタログ・実一覧カードの表示は確認済みです。認証済み操作は合成プロフィールによる検証で、実本人の同意・適用・保存・公開は未受入です。利用条件があっても、配信CSSの完全なコピー防止は保証しません。確認日：2026年10月14日。

編集の入力側は[プロフィール情報の下書き取込](/insights/profile-import-draft-boundaries/)、CMS運用は[Sveltia CMS導入ガイド](/insights/cms-selection-and-turnstile/)と合わせて読めます。

## 公開テーマが更新されても選択した版を維持する

次の例を空のフォルダーに `check.mjs` として保存し、`node check.mjs` を実行します。Node.js 24.24.0 の標準機能だけを使います。

```js
const releases = new Map([
  [1, "blue"],
  [2, "green"],
]);
for (const pinned of [1, 2, 3]) {
  console.log(pinned, releases.get(pinned) ?? "default");
}
```

**実行結果**（確認日 2026年12月21日）

```text
1 blue
2 green
3 default
```

1を選んだ人には2の追加後もblueを返します。存在しない版を常に最新版にすると、意図しない変更を取り込みます。ここでは版の選択だけを試します。CSSの検査や運営による停止判定は読み込み前に別途必要です。
