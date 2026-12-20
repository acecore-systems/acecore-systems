---
title: "Asteriskの通話にリアルタイム字幕を付ける。8kHz音声の区切り方と遅延の測り方"
description: "G.711 μ-lawをPCMへ変換し、通話字幕の処理時間と区間がたまるまでの待ち時間を分けます。2分の模擬通話の測定例も紹介します。"
date: "{{PUBLISH_DATE}}"
author: gui
image: /images/insights/covers/nextcloud-talk-operations-notifications-cover-v1.webp
tags: ["Asterisk", "音声認識", "Python"]
processFigure:
  eyebrow: 構成図
  title: "通話から字幕まで"
  steps:
    - title: "通話音声"
      description: "8kHzのμ-lawデータ"
      icon: i-lucide-inbox
    - title: "区間バッファ"
      description: "PCMに変換して認識へ"
      icon: i-lucide-settings
    - title: "字幕表示"
      description: "時刻と区間番号を記録"
      icon: i-lucide-check
---

4秒ごとにまとめて音声を認識する構成で、処理時間が0.56秒だったとします。区間の冒頭で話した言葉は、字幕になるまでにその前の約4秒も待っています。字幕の速さを比べるには、タイマーをどこで押したかが重要です。

## 先に音声の長さをバイト数で確かめる

ここで扱う入力はヘッダーを除いたモノラルのG.711 μ-lawです。1サンプル1バイトなら、8,000Hzで4秒は32,000バイト。RTPパケット全体やWAVファイルをそのまま渡さないでください。

Python 3.13 での実行例です。

```python
from statistics import median
import struct
def pcm(u):
    u ^= 255
    mag = (((u & 15) << 3) + 132) << ((u >> 4) & 7)
    return 132 - mag if u & 128 else mag - 132
assert [pcm(b) for b in (255,127,0,128)] == [0,0,-32124,32124]
rate = 8000
audio = bytes([255]) * (rate * 120)
chunks = [audio[i:i+4*rate] for i in range(0,len(audio),4*rate)]
samples = b"".join(struct.pack("<h",pcm(b)) for b in chunks[0])
print(len(chunks), len(samples))
# 以下はタイマーの計算を試す架空の秒数
end, shown = [4,8,12], [4.9,8.5,12.6]
lag = [round(y-x,2) for x,y in zip(end,shown)]
print(median(lag), round(shown[0]-0.2,2))
```

実行結果

```text
30 64000
0.6 4.7
```

無音120秒を30区間に分けると、最初の区間は16ビットPCMで64,000バイト。架空の3区間では処理の中央値は0.6秒でも、0.2秒時点の発話から最初の表示までは4.7秒です。

## 認識器を接続してから測ること

Asteriskの録音や音声取得経路で出力形式を確かめ、認識器が要求するサンプルレートに合わせます。通話ごとに区間番号を振り、音声追記・認識完了・表示の時刻を同じ時計で記録します。終話時の4秒未満の残りも処理してください。

別の試験では公開音声を変換し、2分相当の模擬通話で30区間の期待語を確認しました。音声追記から字幕まで初回1.94秒、中央値0.56秒でした。実回線の遅延や全文の正解率は測っていません。音声を短く切ると待ち時間は減りますが、語の途中で切れる例も試してから長さを決めます。

## 参考資料

- [AsteriskのMixMonitor](https://docs.asterisk.org/Latest_API/API_Documentation/Dialplan_Applications/MixMonitor/)
- [RFC 3551の音声形式](https://www.rfc-editor.org/rfc/rfc3551.html)
- [音声の記録と文字起こし](/insights/discord-audio-processing-boundaries/)
