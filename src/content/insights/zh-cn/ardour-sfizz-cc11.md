---
title: 在 Ardour 和 sfizz 中为管乐器添加强弱。比较同一 MIDI 音符上 CC11 的作用效果
description: 本文介绍使用 Mido 创建 2 个音高和长度相同的 MIDI 文件，并在 Ardour 与 sfizz 中仅改变 CC11 进行试听的步骤。
date: "2026-12-27T11:30:00+09:00"
author: gui
image: /images/insights/covers/nextcloud-talk-operations-notifications-cover-v1.webp
tags:
  - Ardour
  - sfizz
  - MIDI
processFigure:
  eyebrow: 构成图
  title: 强弱对比试听
  steps:
    - title: MIDI 音轨
      description: 固定音高和力度
      icon: i-lucide-inbox
    - title: sfizz
      description: 接收 CC11 的音源
      icon: i-lucide-settings
    - title: 导出
      description: 对比试听相同区段
      icon: i-lucide-check
---

在吹奏长笛的长音时，希望开头较弱、中间逐渐加强气息。如果重新输入音符，连起音也会重新进入。保持长音不变，试着在中途发送控制变化。

使用 Ardour 和 sfizz 调整音量强弱的人，可以测量同一音符中途的音量变化程度。

确认日期　2026年12月21日

## 只改变一个参数

使用 python -m pip install mido 进行准备。将 120 BPM、4 拍的音符写入两个文件。一个文件将 CC11 保持不变，另一个文件则逐步递增。请在空的工作文件夹中执行。

使用 Python 3.13，将以下代码保存为 `example.py`，然后运行 `python example.py`。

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

执行结果

```text
steady 2.0 [64, 64, 64, 64]
rise 2.0 [24, 48, 80, 112]
```

2个文件的长度均为2秒，仅重新读取的CC11的值会发生变化。由于不会覆盖现有文件，在同一文件夹中重新运行会在创建时停止。

有关规格确认，请参见 [Ardour 的 MIDI 编辑](https://manual.ardour.org/working-with-midi/)。

## 在 Ardour 中声音没有变化时

将项目设置为 120 BPM，将 2 个文件导入同一 MIDI 轨道的不同小节。在 sfizz 中加载同一 SFZ 音源，并确认其音域包含第 72 号，且可延长 2 秒以上。固定推子，逐个试听。

如果没有变化，首先检查 MIDI 的 CC11 通道中是否有 4 个点。接着检查音源定义中 CC11 被分配到了哪个参数。仅改变音量的设置与混合不同音色采样的设置，听感会有所不同。

在之前的长笛测试音色中，我们确认了音量和明亮度的变化，并且保存后重新打开，设置依然保留。本次代码验证的是 MIDI 事件和时长。如果您手头的音源听起来有阶梯感，请增加中间点，并以相同音高重新试听。

请同时参阅 [Mido 的 MIDI 文件读写](https://mido.readthedocs.io/en/stable/files/midi.html) 和 [SFZ 的振幅控制](https://sfzformat.com/opcodes/amplitude_onccN/)。

## 用数值比较导出 WAV 的前半段和后半段

首先使用合成的校准音来校准测量端。准备峰值为 4 倍、时长为 2 秒的正弦波，并从最初和最后的节拍中各取 0.3 秒。仅适用于单声道、16 位整数 PCM、音符起始时间为 0 秒的文件。

通过 [Python 的 WAV 读写](https://docs.python.org/ja/3/library/wave.html) 和 [SFZ 的最小配置](https://sfzformat.com/tutorials/basic_sfz_file/)，可以确认所用功能的规格。

在空的工作文件夹中将以下代码保存为 `lab.py`，并使用 Python 3.13 运行 `python lab.py`。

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

验证结果

```text
12.04 dB
```

12.04 dB 是测量仪器的确认值。实际上，使用同一音源关闭归一化和压缩器，并将各 2 秒分别导出为 steady.wav 和 rise.wav。在末尾添加 print(measure("rise.wav") - measure("steady.wav"))，即可减去原始声音中自然的衰减进行比较。如果两者程度相近，请将手边较长的单音作为 tone.wav 放到同一文件夹中，并将以下定义作为 test.sfz 加载。这是仅测试由 CC11 引起的振幅变化的设置示例；音色和演奏的自然程度请通过试听判断。

```ini
<region> sample=tone.wav key=72 amplitude=0 amplitude_oncc11=100
```

相关文章　[音源与制作数据的管理](/insights/git-dvc-creative-restore/)
