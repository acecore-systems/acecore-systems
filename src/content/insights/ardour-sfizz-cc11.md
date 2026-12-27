---
title: "Ardourとsfizzで管楽器に強弱を付ける。CC11の効き方を同じMIDIノートで比べる"
description: "Midoで音程と長さが同じMIDIファイルを2つ作り、ArdourとsfizzでCC11だけを変えて試聴する手順を解説します。"
date: "2026-12-27T11:30:00+09:00"
author: gui
image: /images/insights/covers/nextcloud-talk-operations-notifications-cover-v1.webp
tags: ["Ardour", "sfizz", "MIDI"]
processFigure:
  eyebrow: 構成図
  title: "強弱の聴き比べ"
  steps:
    - title: "MIDIトラック"
      description: "音程とベロシティを固定"
      icon: i-lucide-inbox
    - title: "sfizz"
      description: "CC11を受け取る音源"
      icon: i-lucide-settings
    - title: "書き出し"
      description: "同じ区間を聴き比べる"
      icon: i-lucide-check
---

フルートの長い音で、吹き始めは弱く、途中から息を強くしたい。ノートを打ち直すとアタックまで入り直してしまいます。音を伸ばしたまま、途中でコントロールチェンジを送ってみます。

Ardourとsfizzで音の強弱を調整する人が、同じノートの途中でどれだけ音量が変わったかを測ります。

確認日　2026年12月21日

## 動かすのは一つのパラメーターだけ

python -m pip install mido で準備します。120 BPM、4拍のノートを二つのファイルに書き出します。片方はCC11を一定にし、もう片方は段階的に上げます。空の作業フォルダで実行してください。

Python 3.13 で、次のコードを `example.py` に保存し、`python example.py` を実行します。

```python
from mido import MidiFile, MidiTrack, Message, MetaMessage
from pathlib import Path

for name, values in [("steady",[64]*4), ("rise",[24,48,80,112])]:
    mid = MidiFile(type=0, ticks_per_beat=480)
    t = MidiTrack()
    mid.tracks.append(t)
    t.append(MetaMessage("set_tempo", tempo=500000, time=0))
    t.append(Message("control_change", control=11, value=values[0], time=0))
    t.append(Message("note_on", note=72, velocity=80, time=0))
    for value in values[1:]:
        t.append(Message("control_change", control=11, value=value, time=480))
    t.append(Message("note_off", note=72, velocity=0, time=480))
    path = Path(name + ".mid")
    with path.open("xb") as out:
        mid.save(file=out)
    check = MidiFile(path)
    cc = [m.value for m in check.tracks[0]
          if m.type == "control_change" and m.control == 11]
    assert cc == values and check.length == 2
    print(name, check.length, cc)
```

実行結果

```text
steady 2.0 [64, 64, 64, 64]
rise 2.0 [24, 48, 80, 112]
```

2ファイルとも長さは2秒で、読み直したCC11の値だけが変わります。既存ファイルを上書きしないため、同じフォルダでの再実行は作成時に止まります。

仕様の確認には[ArdourのMIDI編集](https://manual.ardour.org/working-with-midi/)を使います。

## Ardourで音が変わらないとき

プロジェクトを120 BPMにし、同じMIDIトラックの別々の小節へ2ファイルを読み込みます。sfizzに同じSFZ音源を読み込み、音域に72番が含まれ、2秒以上伸ばせることを確かめます。フェーダーは固定して片方ずつ試聴します。

変化がなければ、まずMIDIのCC11レーンに4点があるか確認します。次に音源の定義でCC11がどのパラメーターに割り当てられているかを調べます。音量だけを変える設定と、音色の異なるサンプルを混ぜる設定では聴こえ方が異なります。

以前のフルート用テスト音では音量と明るさの変化を確認し、保存後に開き直しても設定が残りました。今回のコードが検証するのはMIDIイベントと長さです。手元の音源で段差が聞こえる場合は、途中の点を増やし、同じ音程で聴き直してください。

[MidoのMIDIファイル入出力](https://mido.readthedocs.io/en/stable/files/midi.html)、[SFZの振幅コントロール](https://sfzformat.com/opcodes/amplitude_onccN/)も参照してください。

## 書き出したWAVの前半と後半を数値で比べる

まず合成した確認音で測定側を校正します。ピークが4倍になる2秒の正弦波を用意し、最初と最後の拍から各0.3秒を取り出します。モノラル、16ビット整数PCM、ノート開始が0秒のファイル専用です。

[PythonのWAV読み書き](https://docs.python.org/ja/3/library/wave.html)、[SFZの最小構成](https://sfzformat.com/tutorials/basic_sfz_file/)で、利用する機能の仕様を確認できます。

空の作業フォルダで次のコードを `lab.py` に保存し、Python 3.13 で `python lab.py` を実行します。

```python
import math, wave, struct
from io import BytesIO
def measure(src):
    with wave.open(src,"rb") as w:
        assert (w.getnchannels(),w.getsampwidth())==(1,2)
        rate=w.getframerate()
        def rms(t):
            w.setpos(round(rate*t))
            n=round(rate*.3)
            v=struct.unpack("<%dh"%n,w.readframes(n))
            return math.sqrt(sum(x*x for x in v)/n)
        a,b=rms(.1),rms(1.6)
        if min(a,b)==0: raise ValueError("silence")
        return 20*math.log10(b/a)
buf=BytesIO()
with wave.open(buf,"wb") as w:
    w.setparams((1,2,8000,0,"NONE","PCM"))
    values=[round((2000 if i<8000 else 8000)*math.sin(2*math.pi*440*i/8000))
            for i in range(16000)]
    w.writeframes(struct.pack("<16000h",*values))
buf.seek(0)
delta=measure(buf)
assert abs(delta-12.04)<.02
print(round(delta,2),"dB")
```

検証結果

```text
12.04 dB
```

12.04 dBは測定器の確認値です。実際には同じ音源でノーマライズとコンプレッサーを切り、各2秒をsteady.wavとrise.wavに書き出します。末尾にprint(measure("rise.wav") - measure("steady.wav"))を加えると、元の音にある自然な減衰を差し引いて比較できます。両者が同程度なら、手元の長い単音をtone.wavとして同じフォルダに置き、次の定義をtest.sfzとして読み込みます。CC11による振幅変化だけを試すための設定例で、音色や演奏の自然さは試聴で判断します。

```ini
<region> sample=tone.wav key=72 amplitude=0 amplitude_oncc11=100
```

関連記事　[音源と制作データの管理](/insights/git-dvc-creative-restore/)
