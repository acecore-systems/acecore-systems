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

Asteriskから認識器に音声を渡す人が、符号化形式を見分けてTCPから4秒ごとの音声を切り出す処理を作ります。

確認日　2026年12月21日

## 先に音声の長さをバイト数で確かめる

ここで扱う入力はヘッダーを除いたモノラルのG.711 μ-lawです。1サンプル1バイトなら、8,000Hzで4秒は32,000バイト。RTPパケット全体やWAVファイルをそのまま渡さないでください。

Python 3.13 で、次のコードを `example.py` に保存し、`python example.py` を実行します。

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

仕様の確認には[AsteriskのMixMonitor](https://docs.asterisk.org/Latest_API/API_Documentation/Dialplan_Applications/MixMonitor/)を使います。

## 認識器を接続してから測ること

Asteriskの録音や音声取得経路で出力形式を確かめ、認識器が要求するサンプルレートに合わせます。通話ごとに区間番号を振り、音声追記・認識完了・表示の時刻を同じ時計で記録します。終話時の4秒未満の残りも処理してください。

別の試験では公開音声を変換し、2分相当の模擬通話で30区間の期待語を確認しました。音声追記から字幕まで初回1.94秒、中央値0.56秒でした。実回線の遅延や全文の正解率は測っていません。音声を短く切ると待ち時間は減りますが、語の途中で切れる例も試してから長さを決めます。

[RFC 3551の音声形式](https://www.rfc-editor.org/rfc/rfc3551.html)も参照してください。

## AudioSocketの受信側で4秒に満たない末尾も取り出す

検証用内線のextensions.confで下のように接続します。UUIDは例示用です。同時通話では呼ごとに生成します。AudioSocketの0x10はすでに8kHz、16ビット符号付きリトルエンディアンのモノラルPCMです。前のμ-law変換をもう一度通すと音が壊れます。

[AudioSocketのフレーム形式](https://docs.asterisk.org/Configuration/Channel-Drivers/AudioSocket/)、[AudioSocketの接続引数](https://docs.asterisk.org/Latest_API/API_Documentation/Dialplan_Applications/AudioSocket/)、[asyncioのストリーム受信](https://docs.python.org/ja/3/library/asyncio-stream.html)で、利用する機能の仕様を確認できます。

空の作業フォルダで次のコードを `lab.py` に保存し、Python 3.13 で `python lab.py` を実行します。

```python
import asyncio, struct, uuid
async def windows(reader):
    buf = bytearray()
    call_id = None
    seq = 1
    while True:
        kind, n = struct.unpack(">BH", await reader.readexactly(3))
        data = await reader.readexactly(n)
        if kind == 0:
            break
        if kind == 1:
            if call_id is not None:
                raise ValueError("duplicate UUID")
            call_id = uuid.UUID(bytes=data)
            continue
        if kind == 3:
            continue
        if call_id is None or kind != 16 or n % 2:
            raise ValueError((call_id, kind, n))
        buf.extend(data)
        while len(buf) >= 64000:
            yield call_id, seq, bytes(buf[:64000])
            seq += 1
            del buf[:64000]
    if buf:
        yield call_id, seq, bytes(buf)

def packet(kind, data):
    return struct.pack(">BH", kind, len(data)) + data

async def simulate(num):
    reader = asyncio.StreamReader()
    uid = uuid.UUID(int=num)
    frame = bytes([num]) * 320
    stream = packet(1, uid.bytes) + packet(16, frame) * 201 + packet(0, b"")
    async def feed():
        for i in range(0, len(stream), 127):
            reader.feed_data(stream[i:i+127])
            await asyncio.sleep(0)
        reader.feed_eof()
    task = asyncio.create_task(feed())
    rows = []
    async for call_id, seq, pcm in windows(reader):
        assert call_id == uid and pcm == bytes([num]) * len(pcm)
        rows.append((call_id.int, seq, len(pcm)))
    await task
    assert rows == [(num, 1, 64000), (num, 2, 320)]
    return rows

async def test():
    for rows in await asyncio.gather(simulate(1), simulate(2)):
        print(rows)

asyncio.run(test())
```

検証結果

```text
[(1, 1, 64000), (1, 2, 320)]
[(2, 1, 64000), (2, 2, 320)]
```

左から試験用の呼IDを整数にした値、区間の連番、PCMのバイト数です。2接続に違う値の音声を127バイトずつ交互に流し、どちらも4秒分と最後の20ミリ秒分を取り出せました。先頭の `packet(1, uid.bytes)` を外すと、呼IDのない音声を受け取った時点で `ValueError` になります。実装では接続ごとに受信処理を作り、認識結果が前後しても呼IDごとに連番順で表示します。

長さ欄はビッグエンディアンです。受信側はasyncio.start_serverで127.0.0.1の9092番を待ち受け、接続ごとにwindows(reader)を回します。認識器にはサンプルレート8000とともに渡し、別タスクで認識して呼IDと連番で表示します。途中切断のIncompleteReadErrorは正常な終話と分けて記録します。以下の内線接続と音声認識はこのバイト列試験の対象外です。

```ini
[lab]
exten => 600,1,Answer()
 same => n,AudioSocket(40325ec2-5efd-4bd3-805f-53576e581d13,127.0.0.1:9092)
 same => n,Hangup()
```

関連記事　[音声の記録と文字起こし](/insights/discord-audio-processing-boundaries/)
