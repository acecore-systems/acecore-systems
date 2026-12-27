---
title: Mit Ardour und sfizz Blasinstrumenten Dynamik verleihen. Die Wirkung von CC11 an derselben MIDI-Note vergleichen
description: Diese Anleitung erklärt das Vorgehen, mit Mido 2 MIDI-Dateien mit identischer Tonhöhe und Dauer zu erstellen und in Ardour und sfizz nur CC11 zu verändern, um den Klang zu vergleichen.
date: "2026-12-27T11:30:00+09:00"
author: gui
image: /images/insights/covers/nextcloud-talk-operations-notifications-cover-v1.webp
tags:
  - Ardour
  - sfizz
  - MIDI
processFigure:
  eyebrow: Aufbaudiagramm
  title: Dynamikvergleich
  steps:
    - title: MIDI-Spur
      description: Tonhöhe und Velocity fixieren
      icon: i-lucide-inbox
    - title: sfizz
      description: Klangquelle, die CC11 empfängt
      icon: i-lucide-settings
    - title: Export
      description: Denselben Abschnitt im Vergleich anhören
      icon: i-lucide-check
---

Bei einem langen Flötenton soll der Anfang leise sein und der Luftstrom im Verlauf stärker werden. Wird die Note neu erstellt, wird auch der Anschlag erneut eingefügt. Wir senden daher während des gehaltenen Tons unterwegs einen Control Change.

Wer in Ardour und sfizz die Dynamik eines Tons einstellt, misst, wie stark sich die Lautstärke innerhalb derselben Note verändert.

Geprüft am: 2026-12-21

## Nur ein Parameter wird verändert

Bereiten Sie die Umgebung mit python -m pip install mido vor. Schreiben Sie eine Note mit 120 BPM und 4 Schlägen in zwei Dateien. In der einen bleibt CC11 konstant, in der anderen wird er schrittweise angehoben. Führen Sie dies in einem leeren Arbeitsordner aus.

Speichern Sie den folgenden Code mit Python 3.13 unter `example.py` und führen Sie `python example.py` aus.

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

Ausführungsergebnis

```text
steady 2.0 [64, 64, 64, 64]
rise 2.0 [24, 48, 80, 112]
```

Die 2 Dateien haben dieselbe Länge von 2 Sekunden, und nur die ausgelesenen CC11-Werte ändern sich. Da vorhandene Dateien nicht überschrieben werden, stoppt eine erneute Ausführung im selben Ordner beim Erstellen.

Nutzen Sie [die MIDI-Bearbeitung in Ardour](https://manual.ardour.org/working-with-midi/) zur Überprüfung der Spezifikation.

## Wenn sich der Klang in Ardour nicht verändert

Stellen Sie das Projekt auf 120 BPM ein und laden Sie die 2 Dateien in getrennte Takte derselben MIDI-Spur. Laden Sie in sfizz dieselbe SFZ-Klangquelle und stellen Sie sicher, dass ihr Tonumfang die MIDI-Notennummer 72 umfasst und dass sie sich länger als 2 Sekunden halten lässt. Fixieren Sie den Fader und hören Sie beide nacheinander an.

Wenn keine Veränderung zu hören ist, prüfen Sie zunächst, ob in der MIDI-CC11-Spur 4 Punkte vorhanden sind. Untersuchen Sie anschließend in der Definition der Klangquelle, welchem Parameter CC11 zugeordnet ist. Einstellungen, die nur die Lautstärke ändern, klingen anders als Einstellungen, die Samples mit unterschiedlicher Klangfarbe mischen.

Bei früheren Testtönen für die Flöte konnten wir Veränderungen der Lautstärke und Helligkeit bestätigen, und die Einstellungen blieben auch nach dem Speichern und erneuten Öffnen erhalten. Der vorliegende Code überprüft MIDI-Events und die Länge. Wenn bei Ihrer eigenen Klangquelle eine deutliche Stufe zu hören ist, fügen Sie Zwischenpunkte hinzu und hören Sie mit derselben Tonhöhe erneut hin.

Siehe auch [die MIDI-Dateiein- und -ausgabe von Mido](https://mido.readthedocs.io/en/stable/files/midi.html) und [die Amplitudensteuerung in SFZ](https://sfzformat.com/opcodes/amplitude_onccN/).

## Erste und zweite Hälfte der exportierten WAV numerisch vergleichen

Kalibrieren Sie zunächst die Messseite mit einem synthetisierten Prüfton. Bereiten Sie eine Sinuswelle vor, deren Peak um das 4-Fache steigt und die 2 Sekunden lang ist, und entnehmen Sie aus dem ersten und letzten Schlag jeweils 0.3 Sekunden. Dies gilt nur für Mono-Dateien im 16-Bit-Ganzzahl-PCM-Format mit einem Notenbeginn bei 0 Sekunden.

Unter [WAV-Lesen und -Schreiben in Python](https://docs.python.org/ja/3/library/wave.html) und [SFZ-Minimalkonfiguration](https://sfzformat.com/tutorials/basic_sfz_file/) können Sie die Spezifikation der verwendeten Funktionen überprüfen.

Speichern Sie den folgenden Code in einem leeren Arbeitsordner unter `lab.py` und führen Sie ihn mit Python 3.13 als `python lab.py` aus.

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

Prüfergebnis

```text
12.04 dB
```

12.04 dB ist der Bestätigungswert des Messgeräts. Tatsächlich schalten Sie bei derselben Klangquelle Normalisierung und Kompressor aus und exportieren jeweils 2 Sekunden als steady.wav und rise.wav. Wenn Sie am Ende print(measure("rise.wav") - measure("steady.wav")) hinzufügen, können Sie die natürliche Abnahme des ursprünglichen Tons herausrechnen und vergleichen. Sind beide Werte annähernd gleich, legen Sie Ihre lange einzelne Note als tone.wav in denselben Ordner und laden Sie die folgende Definition als test.sfz. Dies ist ein Einstellungsbeispiel, das nur die durch CC11 verursachte Amplitudenänderung testet; Klangfarbe und Natürlichkeit der Interpretation beurteilen Sie durch Anhören.

```ini
<region> sample=tone.wav key=72 amplitude=0 amplitude_oncc11=100
```

Verwandter Artikel: [Verwaltung von Klangquellen und Produktionsdaten](/insights/git-dvc-creative-restore/)
