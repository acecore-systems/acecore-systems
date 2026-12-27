---
title: Adicionar dinâmica a instrumentos de sopro no Ardour e no sfizz. Comparar o efeito do CC11 na mesma nota MIDI
description: Explica como criar 2 arquivos MIDI com a mesma altura e duração no Mido e ouvir no Ardour e no sfizz, alterando apenas o CC11.
date: "2026-12-27T11:30:00+09:00"
author: gui
image: /images/insights/covers/nextcloud-talk-operations-notifications-cover-v1.webp
tags:
  - Ardour
  - sfizz
  - MIDI
processFigure:
  eyebrow: Diagrama
  title: Comparação auditiva da dinâmica
  steps:
    - title: Faixa MIDI
      description: Fixar a altura e a velocidade
      icon: i-lucide-inbox
    - title: sfizz
      description: Instrumento que recebe o CC11
      icon: i-lucide-settings
    - title: Exportação
      description: Ouvir o mesmo trecho para comparar
      icon: i-lucide-check
---

Em uma nota longa de flauta, quero começar fraco e fortalecer o sopro no meio. Se reescrever a nota, o ataque também volta. Mantendo o som sustentado, vou enviar um control change no meio.

Quem ajusta a dinâmica no Ardour e no sfizz mede quanto o volume muda no meio da mesma nota.

Data de verificação: 21 de 12 de 2026

## Alterar apenas um parâmetro

Prepare com python -m pip install mido. A 120 BPM, escreva uma nota de 4 tempos em dois arquivos. Um mantém o CC11 constante e o outro o aumenta gradualmente. Execute em uma pasta de trabalho vazia.

No Python 3.13, salve o código a seguir como `example.py` e execute `python example.py`.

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

Resultado da execução

```text
steady 2.0 [64, 64, 64, 64]
rise 2.0 [24, 48, 80, 112]
```

Os 2 arquivos têm 2 segundos de duração, e apenas os valores de CC11 relidos mudam. Como os arquivos existentes não são substituídos, executar novamente na mesma pasta é interrompido na criação.

Para verificar a especificação, use [Edição MIDI no Ardour](https://manual.ardour.org/working-with-midi/).

## Quando o som não muda no Ardour

Defina o projeto para 120 BPM e carregue os 2 arquivos em compassos separados da mesma faixa MIDI. Carregue a mesma fonte sonora SFZ no sfizz e confirme que o alcance inclui a nota 72 e que ela pode ser sustentada por mais de 2 segundos. Com o fader fixo, ouça cada um separadamente.

Se não houver mudança, primeiro confirme se a faixa de CC11 no MIDI tem 4 pontos. Em seguida, verifique a qual parâmetro o CC11 está atribuído na definição do instrumento. Uma configuração que altera apenas o volume soa diferente de uma que mistura amostras com timbres diferentes.

Em um teste anterior com flauta, foram confirmadas mudanças de volume e brilho, e as configurações permaneceram depois de salvar e reabrir. O código atual verifica os eventos MIDI e a duração. Se houver degraus audíveis no instrumento que você tem em mãos, adicione mais pontos intermediários e ouça novamente na mesma altura.

Consulte também [Entrada e saída de arquivos MIDI no Mido](https://mido.readthedocs.io/en/stable/files/midi.html) e [Controle de amplitude no SFZ](https://sfzformat.com/opcodes/amplitude_onccN/).

## Comparar numericamente a primeira e a segunda metade do WAV exportado

Primeiro, calibre o lado da medição com um som de teste sintetizado. Prepare uma onda senoidal de 2 segundos com pico de 4 vezes e extraia 0.3 segundos do primeiro e do último tempo. Destina-se apenas a um arquivo mono em PCM inteiro de 16 bits, com início da nota em 0 segundos.

Você pode confirmar as especificações dos recursos usados em [Leitura e escrita de WAV no Python](https://docs.python.org/ja/3/library/wave.html) e [Configuração mínima do SFZ](https://sfzformat.com/tutorials/basic_sfz_file/).

Em uma pasta de trabalho vazia, salve o código a seguir como `lab.py` e, no Python 3.13, execute `python lab.py`.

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

Resultado da verificação

```text
12.04 dB
```

12.04 dB é o valor de confirmação do medidor. Na prática, use o mesmo instrumento, desligue a normalização e o compressor e exporte cada trecho de 2 segundos como steady.wav e rise.wav. Adicionar print(measure("rise.wav") - measure("steady.wav")) no final permite comparar subtraindo o decaimento natural do som original. Se os dois forem semelhantes, coloque uma nota longa e isolada do seu instrumento como tone.wav na mesma pasta e carregue a seguinte definição como test.sfz. Este é um exemplo de configuração para testar apenas a variação de amplitude pelo CC11; o timbre e o naturalismo da interpretação devem ser julgados ouvindo.

```ini
<region> sample=tone.wav key=72 amplitude=0 amplitude_oncc11=100
```

Artigo relacionado: [Restaurar materiais de edição de vídeo e música com Git e DVC: verificar reprodução e edição separadamente](/insights/git-dvc-creative-restore/)
