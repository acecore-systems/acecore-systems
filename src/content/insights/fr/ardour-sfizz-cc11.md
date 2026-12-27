---
title: "Ajouter des nuances aux instruments à vent avec Ardour et sfizz : comparer l’effet du CC11 sur une même note MIDI"
description: Ce guide explique comment créer 2 fichiers MIDI de même hauteur et de même durée avec Mido, puis les écouter dans Ardour et sfizz en ne modifiant que le CC11.
date: "2026-12-27T11:30:00+09:00"
author: gui
image: /images/insights/covers/nextcloud-talk-operations-notifications-cover-v1.webp
tags:
  - Ardour
  - sfizz
  - MIDI
processFigure:
  eyebrow: Schéma de principe
  title: Comparaison des nuances
  steps:
    - title: Piste MIDI
      description: Hauteur et vélocité fixes
      icon: i-lucide-inbox
    - title: sfizz
      description: Instrument recevant le CC11
      icon: i-lucide-settings
    - title: Export
      description: Écoute comparative du même passage
      icon: i-lucide-check
---

Pour une longue note de flûte, je veux commencer doucement, puis renforcer le souffle en cours de note. Si je réécris la note, l’attaque se rejoue aussi. Essayons d’envoyer un message Control Change en cours de note, tout en laissant le son se prolonger.

Ceux qui ajustent l’intensité du son avec Ardour et sfizz mesurent l’ampleur de la variation de volume au milieu d’une même note.

Date de vérification : 2026-12-21

## Un seul paramètre à modifier

Préparez l’environnement avec python -m pip install mido. Exportez à 120 BPM une note de 4 temps dans deux fichiers. L’un maintient le CC11 constant, l’autre l’augmente progressivement. Exécutez le tout dans un dossier de travail vide.

Avec Python 3.13, enregistrez le code suivant dans `example.py` et exécutez `python example.py`.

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

Résultat de l’exécution

```text
steady 2.0 [64, 64, 64, 64]
rise 2.0 [24, 48, 80, 112]
```

Les 2 fichiers ont la même durée de 2 secondes, et seules les valeurs CC11 relues diffèrent. Comme les fichiers existants ne sont pas écrasés, une réexécution dans le même dossier s’arrête au moment de la création.

Pour vérifier ces spécifications, utilisez [l’édition MIDI dans Ardour](https://manual.ardour.org/working-with-midi/).

## Quand le son ne change pas dans Ardour

Réglez le projet sur 120 BPM et importez les 2 fichiers dans des mesures distinctes de la même piste MIDI. Chargez le même instrument SFZ dans sfizz et vérifiez que la tessiture inclut le numéro 72 et que les notes peuvent être tenues au moins 2 secondes. Laissez le fader fixe et écoutez chaque fichier séparément.

S’il n’y a aucun changement, vérifiez d’abord si la voie CC11 de la piste MIDI comporte 4 points. Examinez ensuite, dans la définition de l’instrument, le paramètre auquel le CC11 est affecté. Le résultat à l’écoute diffère selon que le réglage modifie uniquement le volume ou mélange des échantillons de timbres différents.

Avec un ancien son de test pour flûte, j’avais constaté des variations de volume et de brillance, et les réglages restaient en place après l’enregistrement et la réouverture. Le code actuel vérifie les événements MIDI et la durée. Si votre instrument produit des paliers audibles, ajoutez des points intermédiaires et réécoutez avec la même hauteur.

Consultez aussi [l’import/export de fichiers MIDI avec Mido](https://mido.readthedocs.io/en/stable/files/midi.html) et [le contrôle d’amplitude SFZ](https://sfzformat.com/opcodes/amplitude_onccN/).

## Comparer numériquement le début et la fin du fichier WAV exporté

Calibrez d’abord le dispositif de mesure avec un son de contrôle synthétisé. Préparez une onde sinusoïdale dont le pic est multiplié par 4 et qui dure 2 secondes, puis extrayez 0.3 seconde du premier et du dernier temps. Ce fichier est réservé au mono, en PCM entier 16 bits, avec un début de note à 0 seconde.

Vous pouvez vérifier le comportement des fonctions utilisées grâce à [la lecture/écriture WAV en Python](https://docs.python.org/ja/3/library/wave.html) et à [la configuration minimale en SFZ](https://sfzformat.com/tutorials/basic_sfz_file/).

Dans un dossier de travail vide, enregistrez le code suivant dans `lab.py` et, avec Python 3.13, exécutez `python lab.py`.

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

Résultat de la vérification

```text
12.04 dB
```

La valeur de contrôle de l’appareil de mesure est de 12.04 dB. En pratique, avec le même instrument, désactivez la normalisation et le compresseur, puis exportez 2 secondes dans steady.wav et dans rise.wav. Ajouter print(measure("rise.wav") - measure("steady.wav")) à la fin permet de comparer en soustrayant l’atténuation naturelle du son d’origine. Si les deux valeurs sont du même ordre, placez une longue note isolée de votre instrument sous le nom tone.wav dans le même dossier et chargez la définition suivante comme test.sfz. Cet exemple de réglage sert uniquement à tester la variation d’amplitude par le CC11 ; le timbre et le naturel du jeu se jugent à l’écoute.

```ini
<region> sample=tone.wav key=72 amplitude=0 amplitude_oncc11=100
```

Article connexe : [Gestion des instruments et des données de production](/insights/git-dvc-creative-restore/)
