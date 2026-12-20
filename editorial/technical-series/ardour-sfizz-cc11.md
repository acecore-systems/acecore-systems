---
title: "Ardourとsfizzで管楽器に強弱を付ける。CC11の効き方を同じMIDIノートで比べる"
description: "Midoで音程と長さが同じMIDIファイルを2つ作り、ArdourとsfizzでCC11だけを変えて試聴する手順を解説します。"
date: "{{PUBLISH_DATE}}"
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

## 動かすのは一つのパラメーターだけ

python -m pip install mido で準備します。120 BPM、4拍のノートを二つのファイルに書き出します。片方はCC11を一定にし、もう片方は段階的に上げます。空の作業フォルダで実行してください。

Python 3.13 での実行例です。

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

## Ardourで音が変わらないとき

プロジェクトを120 BPMにし、同じMIDIトラックの別々の小節へ2ファイルを読み込みます。sfizzに同じSFZ音源を読み込み、音域に72番が含まれ、2秒以上伸ばせることを確かめます。フェーダーは固定して片方ずつ試聴します。

変化がなければ、まずMIDIのCC11レーンに4点があるか確認します。次に音源の定義でCC11がどのパラメーターに割り当てられているかを調べます。音量だけを変える設定と、音色の異なるサンプルを混ぜる設定では聴こえ方が異なります。

以前のフルート用テスト音では音量と明るさの変化を確認し、保存後に開き直しても設定が残りました。今回のコードが検証するのはMIDIイベントと長さです。手元の音源で段差が聞こえる場合は、途中の点を増やし、同じ音程で聴き直してください。

## 参考資料

- [ArdourのMIDI編集](https://manual.ardour.org/working-with-midi/)
- [MidoのMIDIファイル入出力](https://mido.readthedocs.io/en/stable/files/midi.html)
- [SFZの振幅コントロール](https://sfzformat.com/opcodes/amplitude_onccN/)
- [音源と制作データの管理](/insights/git-dvc-creative-restore/)
