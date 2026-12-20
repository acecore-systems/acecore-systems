---
title: "Discordの読み上げBotが正常終了を失敗扱いする。Songbirdの再生イベントを追う"
description: "合成は成功したのに読み上げ失敗と表示された事例から、再生終了、停止要求、状態取得の順序を変えた5通りのテストを作ります。"
date: "{{PUBLISH_DATE}}"
author: gui
image: /images/insights/covers/nextcloud-talk-operations-notifications-cover-v1.webp
tags: ["Rust", "Songbird", "Discord"]
processFigure:
  eyebrow: 構成図
  title: "合成と再生の境界"
  steps:
    - title: "音声合成"
      description: "データ取得を記録"
      icon: i-lucide-inbox
    - title: "再生トラック"
      description: "識別子ごとに終了を受信"
      icon: i-lucide-settings
    - title: "通知処理"
      description: "停止理由を含めて一度だけ表示"
      icon: i-lucide-check
---

読み上げは最後まで聞こえたのに、チャットには「再生に失敗しました」と出る。調べた11件では音声合成はすべてHTTP 200で、失敗扱いの6件はその後の処理で起きていました。

## 終了したトラックに後から状態を聞くとどうなるか

Songbirdで再生終了と状態取得が競合していたため、終了イベントと問い合わせ結果を別々に記録してみます。トラックをすでに破棄した場合の「見つからない」を、音声が鳴らなかった証拠にはできません。

Python 3.13 での実行例です。

```python
def classify(events):
    requested_stop = False
    terminal = None
    for event in events:
        if terminal:
            break
        if event == "stop_request":
            requested_stop = True
        elif event == "error":
            terminal = "failed"
        elif event == "end":
            terminal = "stopped" if requested_stop else "ended"
        # missing は状態照会の結果。終了理由はまだ分からない
    return terminal or "unknown"

cases = [["end","missing"], ["missing","end"],
         ["stop_request","end"], ["error","end"], ["missing"]]
states = [classify(c) for c in cases]
assert states == ["ended","ended","stopped","failed","unknown"]
print(*states)
```

実行結果

```text
ended ended stopped failed unknown
```

最初の2ケースは照会と終了が逆順でも同じです。終了が届かない最後のケースは未確定です。録音を再生し直すと二重読み上げになるため、未確定のまま通知を保留します。

## Rust側で受け渡す情報

再生開始前に終了・エラーを受ける準備をし、コールバックからトラックID付きのイベントを一つの受信側に渡します。以下は受信側の小さな例です。Bot自身で停止を指示したときは、停止前にその意図を記録します。

サンプルは先着した終了理由を採用します。実際のライブラリでエラーと終了が両方届く場合は、順序を記録し、エラーを優先する必要があるか決めてください。最後は短い合成音、明示停止、接続切断を分けて試します。終了イベントだけでは相手の端末から音が出たかまでは分かりません。

以下は組み込み用の抜粋です。上の実行結果には含みません。

```rust
use std::collections::HashMap;

fn record_end(states: &mut HashMap<u64, &'static str>, id: u64, stopped: bool) {
    states.entry(id).or_insert(if stopped { "stopped" } else { "ended" });
}
```

## 参考資料

- [Songbirdの実装と導入手順](https://github.com/serenity-rs/songbird)
- [Songbirdのイベント](https://docs.rs/songbird/latest/songbird/events/index.html)
- [Discord音声処理](/insights/discord-audio-processing-boundaries/)
