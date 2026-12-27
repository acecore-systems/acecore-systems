---
title: Añadir dinámica a instrumentos de viento con Ardour y sfizz. Comparación del efecto de CC11 en una misma nota MIDI
description: Se explica cómo crear 2 archivos MIDI con la misma altura tonal y duración con Mido y escucharlos en Ardour y sfizz cambiando únicamente CC11.
date: "2026-12-27T11:30:00+09:00"
author: gui
image: /images/insights/covers/nextcloud-talk-operations-notifications-cover-v1.webp
tags:
  - Ardour
  - sfizz
  - MIDI
processFigure:
  eyebrow: Diagrama esquemático
  title: Escucha comparativa de la dinámica
  steps:
    - title: Pista MIDI
      description: Altura y velocidad fijas
      icon: i-lucide-inbox
    - title: sfizz
      description: Instrumento que recibe CC11
      icon: i-lucide-settings
    - title: Exportación
      description: Escuchar el mismo tramo para comparar
      icon: i-lucide-check
---

En una nota larga de flauta se empieza con poca intensidad y se quiere más aire a partir de la mitad. Si se vuelve a escribir la nota, el ataque también vuelve a sonar. Se mantiene la nota y se envía un control change en un punto intermedio para probarlo.

Quienes ajustan la intensidad con Ardour y sfizz miden cuánto cambia el volumen en mitad de una misma nota.

Fecha de comprobación: 21/12/2026

## Solo se mueve un parámetro

Prepare el entorno con python -m pip install mido. Escriba en dos archivos una nota de 4 tiempos a 120 BPM. Uno mantiene constante el CC11 y el otro lo aumenta gradualmente. Ejecútelo en una carpeta de trabajo vacía.

Con Python 3.13, guarde el siguiente código en `example.py` y ejecute `python example.py`.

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

Resultado de la ejecución

```text
steady 2.0 [64, 64, 64, 64]
rise 2.0 [24, 48, 80, 112]
```

Los 2 archivos tienen una duración de 2 segundos y al volver a leerlos solo cambian los valores de CC11. Como no se sobrescriben los archivos existentes, si se vuelve a ejecutar en la misma carpeta, el proceso se detiene al crearlos.

Para comprobar las especificaciones, utilice [Edición MIDI en Ardour](https://manual.ardour.org/working-with-midi/).

## Cuando el sonido no cambia en Ardour

Ajuste el proyecto a 120 BPM y cargue los 2 archivos en compases separados de la misma pista MIDI. Cargue el mismo instrumento SFZ en sfizz y compruebe que el rango incluya la nota 72 y que esta pueda prolongarse más de 2 segundos. Fije el fader y escuche cada archivo por separado.

Si no se produce ningún cambio, compruebe primero si el carril MIDI de CC11 contiene 4 puntos. A continuación, averigüe a qué parámetro está asignado CC11 en la definición del instrumento. Una configuración que solo cambia el volumen suena distinta de una que mezcla muestras con un timbre diferente.

En una prueba anterior con un sonido de flauta se confirmó el cambio de volumen y brillo, y la configuración permaneció tras guardar y volver a abrir el archivo. El código actual verifica los eventos MIDI y la duración. Si escucha un salto con su instrumento, añada más puntos intermedios y vuelva a escucharlo con la misma altura.

Consulte también [Entrada y salida de archivos MIDI con Mido](https://mido.readthedocs.io/en/stable/files/midi.html) y [Control de amplitud en SFZ](https://sfzformat.com/opcodes/amplitude_onccN/).

## Comparación numérica de la primera y la segunda mitad del WAV exportado

Primero, calibre el sistema de medición con un sonido de comprobación sintetizado. Prepare una onda sinusoidal de 2 segundos con un pico multiplicado por 4 y extraiga 0.3 segundos del primer tiempo y del último. Esto es específico para archivos mono en PCM entero de 16 bits cuyo inicio de nota esté en 0 segundos.

Puede comprobar las especificaciones de las funciones utilizadas en [Lectura y escritura WAV en Python](https://docs.python.org/ja/3/library/wave.html) y [Configuración mínima de SFZ](https://sfzformat.com/tutorials/basic_sfz_file/).

En una carpeta de trabajo vacía, guarde el siguiente código en `lab.py` y ejecute `python lab.py` con Python 3.13.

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

Resultado de la verificación

```text
12.04 dB
```

12.04 dB es el valor de comprobación del medidor. En la práctica, con el mismo instrumento, desactive la normalización y el compresor y exporte cada tramo de 2 segundos como steady.wav y rise.wav. Si añade al final print(measure("rise.wav") - measure("steady.wav")), podrá comparar los resultados restando la atenuación natural presente en el sonido original. Si ambos presentan una atenuación similar, coloque una nota larga y única de su instrumento como tone.wav en la misma carpeta y cargue la siguiente definición como test.sfz. Es un ejemplo de configuración para probar únicamente la variación de amplitud mediante CC11; el timbre y la naturalidad de la interpretación se juzgan escuchando.

```ini
<region> sample=tone.wav key=72 amplitude=0 amplitude_oncc11=100
```

Artículo relacionado: [Gestión de fuentes de sonido y datos de producción](/insights/git-dvc-creative-restore/)
