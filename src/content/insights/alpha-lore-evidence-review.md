---
title: "AIが記録と矛盾するかを調べる：未記載と別の出来事を分ける正史審査"
description: "生成した文章を記録と照らすとき、未記載と矛盾、別の場面をどう分けるか。アルファくんの固定31ケースの評価と限界を紹介します。"
date: "2026-11-17T12:00:00+09:00"
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
image: /images/insights/covers/ai-reply-capability-guardrails-cover-v1.webp
tags: ["AI", "検証", "運用"]
articleKind: implementation
processFigure:
  eyebrow: 構成図
  title: "同じ日の記録から三通りの分類まで"
  steps:
    - title: "入力"
      description: "同じ日の記録"
      icon: i-lucide-inbox
    - title: "処理"
      description: "項目の存在と値"
      icon: i-lucide-settings
    - title: "出力"
      description: "三通りの分類"
      icon: i-lucide-check
---

AIが既存の物語や業務記録に沿って文章を生成するとき、記録に書かれていない内容をすべて矛盾と判定すると、新しい表現まで棄却しかねません。逆に、同じ出来事について明示された内容を覆す文章は見逃したくありません。アルファくんの正史候補の審査を例に、判定の根拠と評価の範囲を整理します。

<figure class="article-diagram" data-layout="flow" data-tone="violet" data-count="3" aria-labelledby="diagram-lore">
  <figcaption><strong id="diagram-lore">候補を記録と照合する</strong><span>同じ対象・出来事・時点を確認してから判定します。</span></figcaption>
  <ol class="article-diagram__nodes">
    <li><strong>記録を確認</strong><span>候補に関係する原文と対象を探す。</span></li>
    <li><strong>場面を照合</strong><span>同じ出来事と時点を指す根拠を見る。</span></li>
    <li><strong>理由を分ける</strong><span>明示的な矛盾、範囲超過、未記載を区別。</span></li>
  </ol>
</figure>

## 未記載と矛盾は違う

例えば、記録に「散歩で白い雲を見た」とだけある場合、その散歩で見た花の色は未記載です。記録にないこと自体から、花を見なかったとは決められません。一方、同じ散歩で「雨は降らなかった」と明示されていれば、「その時に雨が降った」という候補とは矛盾します。これは判断の違いを示す架空例です。

似た手がかりがあっても別の日の散歩かもしれません。対象・出来事・時点が同じである根拠を確認し、条件文の「雨なら帰る」も実際に雨が降ったという記録として扱わないようにします。時点が明示的に未確定の場面に、候補が反対の結果を割り当てた場合は、単純な矛盾とは別に範囲超過として扱います。

## 相対的な日付をどの日から数えるか

「3年前の夏」という言葉は、いつの発言かで指す年が変わります。たとえば2023年に書かれた架空の日記なら、2026年に翻訳しても、指しているのは2020年の夏です。月日までは決められません。

[アルファ君の絵日記](https://asv.acecore.net/alpha-diary/)では、157記事を9言語で照合しました。手がかりを点検するときは、日記の日付、そこから何年前か、本文からは分からないことを分けます。別の言語で読み直したときも同じ時期を探せるか、後の回で判明する答えを先に書いてしまっていないかを確認できます。

## 固定ケースで改善を比較する

社内の審査変更記録では、従来の固定29件と合成対照2件の計31件を、本番と同じモデル設定で評価しました。v13は31件すべてで期待した採否・理由に一致し、誤った矛盾による再生成は0件でした。これは固定セットでの結果であり、すべての文章に対する精度や、自然発生した本番の正史追記の成功を証明するものではありません。

期待値と入力を固定して旧版と新版を比べ、失敗した例を追加して回帰を見ます。その際、記録中の引用と候補の主張を結び付けられない場合は、根拠不足として人が確認できるようにすることが大切です。AIの評価セット作成には、[OpenAIの評価のベストプラクティス](https://platform.openai.com/docs/guides/evaluation-best-practices)も参考になります。

まずは少数の実際に公開できる記録と架空対照を用意し、「同じ場面」「別の場面」「未記載」「明示矛盾」の期待判定を人が書き出してみてください。確認日：2026年11月17日。

## 未記載を矛盾に数えない比較を作る

次の例を空のフォルダーに `check.mjs` として保存し、`node check.mjs` を実行します。Node.js 24.24.0 の標準機能だけを使います。

```js
const diary = new Map([
  ["weather", "rain"],
  ["guests", 0],
]);
for (const [key, value] of [
  ["guests", 0],
  ["weather", "sun"],
  ["food", "rice"],
]) {
  console.log(
    key,
    !diary.has(key)
      ? "unknown"
      : diary.get(key) === value
        ? "match"
        : "conflict",
  );
}
```

**実行結果**（確認日 2026年12月21日）

```text
guests match
weather conflict
food unknown
```

人数のゼロを未記載にしないのが要点です。日付や場所の異なる記録が混ざれば比較自体が成立しません。実データでは出来事を絞ってからこの判定に渡します。自然文の意味判定は対象外です。
