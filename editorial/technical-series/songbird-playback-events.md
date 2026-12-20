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

Songbirdで読み上げキューを作る人が、遅れて届いた終了イベントで次の再生を完了させない処理を作ります。

確認日　2026年12月21日

## 終了したトラックに後から状態を聞くとどうなるか

Songbirdで再生終了と状態取得が競合していたため、終了イベントと問い合わせ結果を別々に記録してみます。トラックをすでに破棄した場合の「見つからない」を、音声が鳴らなかった証拠にはできません。

Python 3.13 で、次のコードを `example.py` に保存し、`python example.py` を実行します。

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

仕様の確認には[Songbirdの実装と導入手順](https://github.com/serenity-rs/songbird)を使います。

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

[Songbirdのイベント](https://docs.rs/songbird/latest/songbird/events/index.html)も参照してください。

## トラックごとの通知先を再生前に用意する

ギルド単位のワーカーから再生ごとに新しいIDを払い出します。合成結果を受けた時点で完了を待つFutureを作り、その後に再生を開始します。下のイベントループで、古い終了通知と次のトラックの待機を重ねます。

[TrackHandleへのイベント登録](https://docs.rs/songbird/latest/songbird/tracks/struct.TrackHandle.html)、[Songbirdのイベント種別](https://docs.rs/songbird/latest/songbird/events/enum.Event.html)で、利用する機能の仕様を確認できます。

空の作業フォルダで次のコードを `lab.py` に保存し、Python 3.13 で `python lab.py` を実行します。

```python
import asyncio
async def main():
    loop=asyncio.get_running_loop()
    pending={}
    def register(key):
        pending[key]=loop.create_future()
        return pending[key]
    def emit(key,reason):
        f=pending.get(key)
        if f and not f.done(): f.set_result(reason)
    async def wait(key,f):
        try: return await asyncio.wait_for(f,0.1)
        except TimeoutError: return "unknown"
        finally: pending.pop(key,None)
    a=register(1)
    emit(1,"end")
    print(await wait(1,a))
    b=register(2)
    loop.call_soon(emit,1,"end")
    loop.call_soon(emit,2,"error")
    assert await wait(2,b)=="error"
    print(await wait(3,register(3)),len(pending))
asyncio.run(main())
```

検証結果

```text
end
unknown 0
```

3番は通知なしなのでunknownに残し、待機用の表からは取り除きます。Rust側では再生前にTrackへハンドラを登録するか、一時停止したトラックのハンドルに次のように登録し、成功後にplayを呼びます。ハンドラには再生IDと送信チャネルを持たせ、act内から理由を送ります。登録失敗なら停止して待機を解除します。以下のRust部分は組み込み例です。

```rust
use songbird::{Event, EventHandler, TrackEvent, tracks::TrackHandle};

fn watch<H: EventHandler + 'static>(handle: &TrackHandle, handler: H)
    -> Result<(), String> {
    handle.add_event(Event::Track(TrackEvent::End), handler)
        .map_err(|e| e.to_string())?;
    handle.play().map_err(|e| e.to_string())
}
```

関連記事　[Discord音声処理](/insights/discord-audio-processing-boundaries/)
