---
title: "APIが36件目で429を返したら？ 途中から再開できるバッチの作り方"
description: "47地域の送料照会が36件目で止まる例を使い、入力条件が同じときだけ続きから再開する方法と、呼び出し回数の差を確認します。"
date: "{{PUBLISH_DATE}}"
author: gui
image: /images/insights/covers/public-image-cache-and-api-rate-limits-cover-v1.webp
tags: ["HTTP", "バッチ処理", "Python"]
processFigure:
  eyebrow: 構成図
  title: "再開可能な送料照会"
  steps:
    - title: "照会リスト"
      description: "入力条件に版を付ける"
      icon: i-lucide-inbox
    - title: "保存先"
      description: "成功分と次の位置を記録"
      icon: i-lucide-settings
    - title: "再開処理"
      description: "条件が同じなら続きへ"
      icon: i-lucide-check
---

47都道府県の送料を順に調べていて、36件目でリクエスト制限にかかりました。先頭からやり直すと、いちばん利用枠が厳しいときに35件の成功分をもう一度問い合わせることになります。

## 失敗した行を飛ばさない

次に試す番号を保存します。取得を始めた時点で番号を進めると、失敗した36件目が抜けます。ここでは実際のAPIを呼ばず、一度だけ429を返す関数を使います。

Python 3.13 での実行例です。

```python
def audit(resume, changed=False):
    saved = {}
    calls = 0
    failed = False
    version = "A"
    while len(saved) < 47:
        region = len(saved) + 1
        calls += 1
        status = 429 if region == 36 and not failed else 200
        if status == 429:
            failed = True
            current = "B" if changed else "A"
            if not resume or current != version:
                saved.clear()
            version = current
            continue
        saved[region] = (version, region * 10)
    assert set(saved) == set(range(1, 48))
    assert all(v == version for v, _ in saved.values())
    return calls

print(audit(False), audit(True), audit(True, changed=True))
assert audit(True) == 48
```

実行結果

```text
83 48 83
```

先頭からなら36＋47＝83回、続きからなら36＋12＝48回。条件を変えると83回に戻ります。送料照会の合成試験でも83回と48回でした。36件目を含むので残りは12件です。

## 実際のAPIではすぐに再送しない

このループは回数を比べる実験です。実装ではサーバーが指定する待機時間を確認し、再開可能時刻を保存して処理を終えます。待機時間がないときの上限と再試行回数も決めておきます。

今回の監査では同一監査内の5分以内に1回だけ再開し、商品、原稿、製造条件、在庫を再確認しました。実行をまたぐ場合は成功結果と進捗を同じトランザクションで保存します。並列処理なら連番の代わりに成功した地域IDの集合を持ちます。注文確定など副作用のある操作は、この照会用の方法だけでは二重実行を防げません。

## 参考資料

- [MDNの429応答の解説](https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Status/429)
- [HTTPの再試行とメソッドの意味](https://www.rfc-editor.org/rfc/rfc9110.html)
- [画像配信とAPI制限](/insights/public-image-cache-and-api-rate-limits/)
