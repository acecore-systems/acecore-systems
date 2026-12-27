---
title: Как добавить динамику духовым инструментам в Ardour и sfizz. Сравнение действия CC11 на одной и той же MIDI-ноте
description: В статье объясняется, как создать в Mido 2 MIDI-файла с одинаковой высотой и длительностью и прослушать их в Ardour и sfizz, изменяя только CC11.
date: "2026-12-27T11:30:00+09:00"
author: gui
image: /images/insights/covers/nextcloud-talk-operations-notifications-cover-v1.webp
tags:
  - Ardour
  - sfizz
  - MIDI
processFigure:
  eyebrow: Схема процесса
  title: Сравнение динамики на слух
  steps:
    - title: MIDI-дорожка
      description: Фиксированные высота и velocity
      icon: i-lucide-inbox
    - title: sfizz
      description: Источник звука, получающий CC11
      icon: i-lucide-settings
    - title: Экспорт
      description: Сравнительное прослушивание одного и того же фрагмента
      icon: i-lucide-check
---

Для длинной ноты флейты хочется начать тихо, а затем усилить дыхание в середине звучания. Если ввести ноту заново, атаку придётся вводить заново. Мы попробуем отправить сообщение Control Change в середине ноты, не прерывая её звучание.

Те, кто настраивает динамику звука в Ardour и sfizz, измеряют, насколько изменилась громкость в середине одной и той же ноты.

Дата проверки: 2026-12-21

## Изменяется только один параметр

Подготовьте окружение командой python -m pip install mido. Запишите в два файла ноту при 120 BPM длительностью 4 доли. В одном файле CC11 остаётся постоянным, в другом — постепенно повышается. Выполняйте в пустой рабочей папке.

В Python 3.13 сохраните следующий код в файл `example.py` и выполните `python example.py`.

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

Результат выполнения

```text
steady 2.0 [64, 64, 64, 64]
rise 2.0 [24, 48, 80, 112]
```

2 файла имеют длину 2 секунды, и меняется только повторно считанное значение CC11. Поскольку существующие файлы не перезаписываются, повторный запуск в той же папке остановится на этапе создания.

Для проверки спецификации используйте раздел [Редактирование MIDI в Ardour](https://manual.ardour.org/working-with-midi/).

## Когда звук в Ardour не меняется

Установите проекту 120 BPM и импортируйте 2 файла в разные такты одной и той же MIDI-дорожки. Загрузите в sfizz тот же SFZ-инструмент и убедитесь, что диапазон включает ноту 72, а звук можно удерживать не менее 2 секунд. Зафиксируйте фейдер и прослушивайте каждый файл по отдельности.

Если изменений нет, сначала проверьте, есть ли в MIDI-дорожке CC11 4 точки. Затем проверьте в определении инструмента, какому параметру назначен CC11. Настройки, изменяющие только громкость, и настройки, смешивающие сэмплы с различным тембром, звучат по-разному.

Ранее на тестовом звуке флейты удалось подтвердить изменение громкости и яркости, и после сохранения и повторного открытия настройки сохранились. Этот код проверяет MIDI-события и длительность. Если на вашем инструменте слышны ступеньки, добавьте промежуточные точки и переслушайте на той же высоте.

См. также [Ввод и вывод MIDI-файлов в Mido](https://mido.readthedocs.io/en/stable/files/midi.html), [Управление амплитудой в SFZ](https://sfzformat.com/opcodes/amplitude_onccN/).

## Сравнение первой и второй половин экспортированного WAV в числовом выражении

Сначала откалибруйте измерительную часть на синтезированном контрольном звуке. Подготовьте синусоиду с пиком, увеличенным в 4 раза, длительностью 2 секунды и извлеките по 0.3 секунды из первой и последней долей. Это относится только к файлам в моноформате, в виде 16-битного целочисленного PCM, где начало ноты находится на отметке 0 с.

Проверить спецификации используемых функций можно в материалах [Чтение и запись WAV в Python](https://docs.python.org/ja/3/library/wave.html) и [Минимальная конфигурация SFZ](https://sfzformat.com/tutorials/basic_sfz_file/).

Сохраните следующий код в пустой рабочей папке в файл `lab.py` и в Python 3.13 выполните `python lab.py`.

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

Результат проверки

```text
12.04 dB
```

12.04 dB — контрольное значение измерительного прибора. На практике отключите на том же инструменте нормализацию и компрессор и экспортируйте по 2 секунды в steady.wav и rise.wav. Если добавить в конце print(measure("rise.wav") - measure("steady.wav")), можно сравнивать файлы с учётом естественного затухания исходного звука. Если оба значения примерно одинаковы, поместите в ту же папку длинную ноту вашего инструмента как tone.wav и загрузите следующее определение как test.sfz. Это пример настройки только для проверки изменения амплитуды с помощью CC11; тембр и естественность исполнения оценивайте на слух.

```ini
<region> sample=tone.wav key=72 amplitude=0 amplitude_oncc11=100
```

Связанная статья: [Управление звуковыми источниками и производственными данными](/insights/git-dvc-creative-restore/)
