---
title: Ardour와 sfizz로 관악기에 강약을 입히기. CC11의 효과를 같은 MIDI 노트로 비교하기
description: Mido로 음정과 길이가 같은 MIDI 파일을 2개 만들고, Ardour와 sfizz에서 CC11만 바꿔 청취하는 절차를 설명합니다.
date: "2026-12-27T11:30:00+09:00"
author: gui
image: /images/insights/covers/nextcloud-talk-operations-notifications-cover-v1.webp
tags:
  - Ardour
  - sfizz
  - MIDI
processFigure:
  eyebrow: 구성도
  title: 강약 비교 청취
  steps:
    - title: MIDI 트랙
      description: 음정과 벨로시티를 고정
      icon: i-lucide-inbox
    - title: sfizz
      description: CC11를 받는 음원
      icon: i-lucide-settings
    - title: 내보내기
      description: 같은 구간을 비교 청취
      icon: i-lucide-check
---

긴 플루트 음에서는 처음에는 약하게 불고 중간부터 숨을 강하게 하고 싶습니다. 노트를 다시 입력하면 어택까지 다시 들어가 버립니다. 음을 길게 유지한 채 중간에 컨트롤 체인지를 보내 봅니다.

Ardour와 sfizz에서 소리의 강약을 조정하는 사용자가 같은 노트 중간에 음량이 얼마나 변했는지 측정합니다.

확인일 2026년 12월 21일

## 움직이는 것은 하나의 파라미터뿐

python -m pip install mido로 준비합니다. 120 BPM, 4박 노트를 두 개의 파일로 내보냅니다. 하나는 CC11를 일정하게 유지하고, 다른 하나는 단계적으로 올립니다. 빈 작업 폴더에서 실행해 주세요.

Python 3.13에서 다음 코드를 `example.py`에 저장하고 `python example.py`를 실행합니다.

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

실행 결과

```text
steady 2.0 [64, 64, 64, 64]
rise 2.0 [24, 48, 80, 112]
```

2개 파일 모두 길이는 2초이며, 다시 읽은 CC11의 값만 바뀝니다. 기존 파일을 덮어쓰지 않으므로 같은 폴더에서 다시 실행하면 생성 시점에 중단됩니다.

사양 확인에는 [Ardour의 MIDI 편집](https://manual.ardour.org/working-with-midi/)을 사용합니다.

## Ardour에서 소리가 변하지 않을 때

프로젝트를 120 BPM으로 설정하고, 같은 MIDI 트랙의 서로 다른 마디에 2개 파일을 불러옵니다. sfizz에 동일한 SFZ 음원을 불러오고, 음역에 72번이 포함되어 있으며 2초 이상 길게 늘릴 수 있는지 확인합니다. 페이더는 고정하고 한쪽씩 청취합니다.

변화가 없으면 먼저 MIDI의 CC11 레인에 4개의 점이 있는지 확인합니다. 다음으로 음원 정의에서 CC11가 어떤 파라미터에 할당되어 있는지 확인합니다. 음량만 바꾸는 설정과 음색이 다른 샘플을 섞는 설정에서는 들리는 방식이 다릅니다.

이전 플루트용 테스트 음에서는 음량과 밝기의 변화를 확인했고, 저장한 뒤 다시 열어 봐도 설정이 유지되었습니다. 이번 코드가 검증하는 것은 MIDI 이벤트와 길이입니다. 사용 중인 음원에서 단계 차이가 들리는 경우에는 중간 점을 늘리고 같은 음정으로 다시 청취해 주세요.

[Mido의 MIDI 파일 입출력](https://mido.readthedocs.io/en/stable/files/midi.html), [SFZ의 진폭 컨트롤](https://sfzformat.com/opcodes/amplitude_onccN/)도 참조해 주세요.

## 내보낸 WAV의 전반부와 후반부를 수치로 비교하기

먼저 합성한 확인음으로 측정 측을 교정합니다. 피크가 4배가 되는 2초의 사인파를 준비하고, 처음과 마지막 비트에서 각각 0.3초씩 추출합니다. 모노럴, 16비트 정수 PCM, 노트 시작이 0초인 파일 전용입니다.

[Python의 WAV 읽기/쓰기](https://docs.python.org/ja/3/library/wave.html), [SFZ의 최소 구성](https://sfzformat.com/tutorials/basic_sfz_file/)으로 사용하는 기능의 사양을 확인할 수 있습니다.

빈 작업 폴더에서 다음 코드를 `lab.py`에 저장하고, Python 3.13으로 `python lab.py`를 실행합니다.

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

검증 결과

```text
12.04 dB
```

12.04 dB는 측정기의 확인값입니다. 실제로는 같은 음원에서 노멀라이즈와 컴프레서를 전환하고, 각 2초를 steady.wav와 rise.wav로 내보냅니다. 끝에 print(measure("rise.wav") - measure("steady.wav"))를 추가하면 원래 소리에 있는 자연스러운 감쇠를 빼고 비교할 수 있습니다. 두 결과가 비슷한 정도라면 사용 중인 긴 단음을 tone.wav로 같은 폴더에 두고, 다음 정의를 test.sfz로 불러옵니다. CC11에 의한 진폭 변화만을 시험하기 위한 설정 예로, 음색이나 연주의 자연스러움은 청취로 판단합니다.

```ini
<region> sample=tone.wav key=72 amplitude=0 amplitude_oncc11=100
```

관련 기사 [음원과 제작 데이터 관리](/insights/git-dvc-creative-restore/)
