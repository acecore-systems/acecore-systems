---
title: "「船橋駅」で遠方のバス停が混じる。経路検索の駅名をどこまで正規化するか"
description: "駅と同じ名前のバス停が経路検索に混ざる例から、文字幅や路線名、交通種別を考慮して候補を絞るJavaScriptを紹介します。"
date: "2027-01-01T11:30:00+09:00"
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

駅名の候補選択を実装する人が、同名の駅を残したまま現在地に近い順に並べる処理を作ります。

確認日　2026年12月21日

## 正規化の前に残す情報を決める

下の表は架空の索引です。同じ駅の路線別レコードはグループIDでまとめます。一方、別地域の同名駅は異なるIDのまま残します。JRの接頭辞だけを扱う簡略例です。

Node.js 24 での実行例です。次のコードを `example.mjs` に保存し、`node example.mjs` を実行します。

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

仕様の確認には[JavaScriptの文字列正規化](https://developer.mozilla.org/ja/docs/Web/JavaScript/Reference/Global_Objects/String/normalize)を使います。

## 実データで外しやすい例

運用例では遠方の同名バス停2件が駅の特定を妨げていました。本物のデータには名称自体が「駅」で終わる停留所もあるため、正式名称での完全一致を先に調べ、種別を画面で指定できるようにします。

NFKCは文字幅以外も変換します。原本を上書きせず検索列を分け、入力と索引に同じ規則を適用します。駅グループの作成も名前の一致だけで決めないことが重要です。

[PythonのUnicode正規化](https://docs.python.org/ja/3/library/unicodedata.html)も参照してください。

## 現在地は候補の並べ替えにだけ使う

名称と交通種別で絞った後の候補を使います。グループIDは乗換可能な駅の対応表から取得します。座標は説明用の架空値で、緯度と経度を度単位で渡します。

[Setの重複除去](https://developer.mozilla.org/ja/docs/Web/JavaScript/Reference/Global_Objects/Set)で、利用する機能の仕様を確認できます。

Node.js 24 で次のコードを `lab.mjs` に保存し、`node lab.mjs` で実行します。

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

検証結果

```text
[ [ 'c', 1112 ], [ 'b', 30023 ] ]
```

近いR3を先頭にしてもR2は残ります。R2の表示距離には近い方の乗り場bを使います。これは近距離用の概算直線距離で、徒歩時間は分かりません。位置情報がなければ距離を表示せず、路線名や市区町村を添えて選んでもらいます。選択後に渡すのは表示文字列ではなく対応表のIDです。
