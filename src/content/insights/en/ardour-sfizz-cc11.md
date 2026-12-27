---
title: Adding dynamics to wind instruments in Ardour and sfizz. Comparing how CC11 works on the same MIDI note
description: Explains how to create 2 MIDI files with the same pitch and length in Mido, and listen in Ardour and sfizz while changing only CC11.
date: "2026-12-27T11:30:00+09:00"
author: gui
image: /images/insights/covers/nextcloud-talk-operations-notifications-cover-v1.webp
tags:
  - Ardour
  - sfizz
  - MIDI
processFigure:
  eyebrow: Process diagram
  title: Comparing dynamics
  steps:
    - title: MIDI track
      description: Pitch and velocity fixed
      icon: i-lucide-inbox
    - title: sfizz
      description: Sound source receiving CC11
      icon: i-lucide-settings
    - title: Export
      description: Listen and compare the same passage
      icon: i-lucide-check
---

For a long flute note, you want to start softly and strengthen your breath partway through. Re-entering the note would reintroduce the attack. So, while sustaining the note, try sending a control change in the middle.

Anyone adjusting dynamics in Ardour and sfizz can measure how much the volume changed partway through the same note.

Last checked: 2026-12-21

## Changing Only One Parameter

Prepare with python -m pip install mido. Write a 120 BPM, 4-beat note to two files. One keeps CC11 constant, the other raises it in steps. Run this in an empty working folder.

With Python 3.13, save the following code to `example.py` and run `python example.py`.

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

Execution result

```text
steady 2.0 [64, 64, 64, 64]
rise 2.0 [24, 48, 80, 112]
```

Both 2 files are 2 seconds long, and only the re-read CC11 values change. Because existing files are not overwritten, re-running the process in the same folder will stop at file creation.

Use [Ardour MIDI editing](https://manual.ardour.org/working-with-midi/) to check the specification.

## When the Sound Does Not Change in Ardour

Set the project to 120 BPM and load the 2 files into separate measures on the same MIDI track. Load the same SFZ sound source into sfizz and confirm that its range includes note 72 and can sustain for at least 2 seconds. Fix the fader and listen to each one separately.

If nothing changes, first check whether there are 4 points in the MIDI CC11 lane. Next, look in the sound source definition to see which parameter CC11 is assigned to. A setting that only changes volume sounds different from one that blends samples with different timbres.

With the previous flute test sound, we confirmed changes in volume and brightness, and the settings persisted after saving and reopening. The code this time verifies MIDI events and length. If you hear a step in your own sound source, add more intermediate points and listen again at the same pitch.

See also [Mido MIDI file input/output](https://mido.readthedocs.io/en/stable/files/midi.html) and [SFZ amplitude control](https://sfzformat.com/opcodes/amplitude_onccN/).

## Comparing the First and Second Halves of the Exported WAV Numerically

First, calibrate the measurement side with a synthesized test tone. Prepare a 2-second sine wave whose peak becomes 4 times higher, and extract 0.3 seconds each from the first and last beats. This is for files that are mono, 16-bit integer PCM, with the note starting at 0 seconds.

You can check the specifications of the features used in [Python WAV read/write](https://docs.python.org/ja/3/library/wave.html) and [SFZ minimal configuration](https://sfzformat.com/tutorials/basic_sfz_file/).

In an empty working folder, save the following code to `lab.py` and run `python lab.py` with Python 3.13.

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

Verification result

```text
12.04 dB
```

12.04 dB is the meter's confirmation value. In practice, toggle normalization and the compressor for the same sound source, and export each 2-second segment to steady.wav and rise.wav. Adding print(measure("rise.wav") - measure("steady.wav")) at the end lets you compare after subtracting the natural decay present in the original sound. If the two are similar, place your own long single note as tone.wav in the same folder and load the following definition as test.sfz. This example setting is for testing only the amplitude change from CC11; judge timbre and the naturalness of the performance by listening.

```ini
<region> sample=tone.wav key=72 amplitude=0 amplitude_oncc11=100
```

Related article: [Managing sound sources and production data](/insights/git-dvc-creative-restore/)
