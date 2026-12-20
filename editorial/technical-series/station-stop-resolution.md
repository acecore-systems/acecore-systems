---
title: "「船橋駅」で遠方のバス停が混じる。経路検索の駅名をどこまで正規化するか"
description: "駅と同じ名前のバス停が経路検索に混ざる例から、文字幅や路線名、交通種別を考慮して候補を絞るJavaScriptを紹介します。"
date: "{{PUBLISH_DATE}}"
author: gui
image: /images/insights/covers/astro-seo-and-structured-data-cover-v2.webp
tags: ["経路検索", "Unicode", "JavaScript"]
processFigure:
  eyebrow: 構成図
  title: "検索語から駅を選ぶ流れ"
  steps:
    - title: "検索欄"
      description: "空白と文字幅を整える"
      icon: i-lucide-inbox
    - title: "候補の絞り込み"
      description: "交通種別と名前を照合"
      icon: i-lucide-settings
    - title: "駅グループ"
      description: "一意なら選択・複数なら提示"
      icon: i-lucide-check
---

「JR 船橋駅」を検索すると、別の地域の「船橋」というバス停まで候補になりました。「駅」を削ってから検索すると、利用者が鉄道を指定したという手掛かりまで失ってしまいます。

## 正規化の前に残す情報を決める

下の表は架空の索引です。同じ駅の路線別レコードはグループIDでまとめます。一方、別地域の同名駅は異なるIDのまま残します。JRの接頭辞だけを扱う簡略例です。

Node.js 24 での実行例です。拡張子 .mjs で保存し、node example.mjs のように実行します。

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

実行結果

```text
船橋 R1,B1,B2
船橋駅 R1
中央駅 R2,R3
```

「船橋」は3候補、「船橋駅」は1候補、「中央駅」は鉄道だけでも2候補です。一つに絞れないときは地域と路線を併記します。元の検索語も残し、選び直しで再入力を求めない設計にします。

## 実データで外しやすい例

運用例では遠方の同名バス停2件が駅の特定を妨げていました。本物のデータには名称自体が「駅」で終わる停留所もあるため、正式名称での完全一致を先に調べ、種別を画面で指定できるようにします。

NFKCは文字幅以外も変換します。原本を上書きせず検索列を分け、入力と索引に同じ規則を適用します。駅グループの作成も名前の一致だけで決めないことが重要です。

## 参考資料

- [JavaScriptの文字列正規化](https://developer.mozilla.org/ja/docs/Web/JavaScript/Reference/Global_Objects/String/normalize)
- [PythonのUnicode正規化](https://docs.python.org/ja/3/library/unicodedata.html)
- [検索結果の検証](/insights/cloudflare-vectorize-safe-implementation/)
