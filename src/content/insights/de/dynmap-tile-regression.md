---
title: Automatisieren Sie Render-Tests für Paper und Dynmap. Kehrt die Karte zurück, wenn Sie das Terrain wiederherstellen?
description: Vergleichen Sie in einer Minecraft-Testwelt die Zeitpunkte vor und nach einer Blockänderung und deren Entfernung. Hier erfahren Sie, wie Sie verhindern, dass eine Karte mit gestopptem Rendern fälschlich als bestanden gilt.
date: "2026-12-26T11:30:00+09:00"
author: gui
image: /images/insights/covers/minecraft-latency-investigation-cover-v1.webp
tags:
  - Minecraft
  - Paper
  - Dynmap
processFigure:
  eyebrow: Strukturdiagramm
  title: Abgleich von Rendering und Wiederherstellung
  steps:
    - title: Testwelt
      description: Anfängliches Rendern speichern
      icon: i-lucide-inbox
    - title: Terrainänderung
      description: Auf Änderung der Zielkachel warten
      icon: i-lucide-settings
    - title: Terrain wiederherstellen
      description: Erneut abgleichen, ob die Differenz verschwunden ist
      icon: i-lucide-check
---

Wenn die geöffnete Kartenansicht nach einer Blockänderung noch immer das alte Bild zeigt, ist das Update zum Stillstand gekommen. Wer nur den Ausgangszustand und den Zustand nach der Wiederherstellung vergleicht, lässt auch eine Karte bestehen, die nie aktualisiert wurde.

Wer automatisch prüfen möchte, ob Terrainänderungen in Paper in Dynmap übernommen wurden, erstellt einen Test, der zwischen erneuter Komprimierung von Kacheln und Renderänderungen unterscheidet.

Datum der Überprüfung: 2026-12-21

## Auch Änderungen im Verlauf als Bestehensbedingung festlegen

In einer Testwelt mit gleichen Renderbedingungen speichern wir die normalen Kacheln vor der Änderung, nach der Änderung und nach dem Entfernen in getrennten Ordnern. Das folgende Beispiel prüft nur die Vergleichslogik. Statt Bildern werden kleine Bytefolgen verwendet, sodass Sie es auch ohne Server ausprobieren können.

Speichern Sie mit Python 3.13 den folgenden Code in `example.py` und führen Sie `python example.py` aus.

```python
from pathlib import Path
from hashlib import sha256
from tempfile import TemporaryDirectory

def snapshot(folder):
    return {p.relative_to(folder).as_posix(): sha256(p.read_bytes()).hexdigest()
            for p in folder.rglob("*.png")}
def diff(a,b):
    return sorted(k for k in a.keys() | b.keys() if a.get(k) != b.get(k))

with TemporaryDirectory() as temp:
    root = Path(temp)
    files = [root/f"{i}.png" for i in range(3)]
    for p in files:
        p.write_bytes(b"original")
    before = snapshot(root)
    assert before
    for p in files[:2]:
        p.write_bytes(b"changed")
    middle = snapshot(root)
    for p in files[:2]:
        p.write_bytes(b"original")
    after = snapshot(root)
    assert diff(before,middle) == ["0.png","1.png"]
    assert before == after
    print(diff(before,middle), diff(before,after))
```

Ausführungsergebnis

```text
['0.png', '1.png'] []
```

Nur die 2 Kacheln des Änderungsbereichs haben sich verändert, und die Differenz nach der Wiederherstellung ist leer. Auch in einem tatsächlichen Isolierungstest haben wir mit Paper 1.21.4 und 26.2 64 Blöcke geändert und die Veränderung bei 2 normalen Kacheln sowie die Übereinstimmung nach dem Entfernen bestätigt. Die Anzahl der Kacheln hängt von der Position des Terrains und dem Renderbereich ab.

Zur Überprüfung der Spezifikation dient [Paper-Aufgabenausführung und Threads](https://docs.papermc.io/paper/dev/scheduler/).

## Worauf in einer realen Welt gewartet wird

Fixieren Sie in einer flachen Testumgebung Koordinaten und Perspektive und schließen Sie zuerst das vollständige Rendern ab. Als Nächstes platzieren wir auf derselben Höhe einen auffälligen Block der Größe 8×8 und warten auf die Aktualisierung des Zielbilds. Damit der Zustand nicht als stabil eingestuft wird, bevor sich das Ziel verändert hat, prüfen wir nacheinander die Erkennung der Änderung, die Auflösung der ausstehenden Renderaufträge und die Übereinstimmung bei aufeinanderfolgenden erneuten Lesevorgängen. Ein Timeout gilt als Fehler.

Blockoperationen werden im geeigneten Ausführungsthread auf der Serverseite vorgenommen, der Bildvergleich an einen separaten Prozess übergeben. Ändert sich das PNG-Komprimierungsverfahren, unterscheidet sich die Datei auch bei gleichem Bild. Tritt ein Unterschied auf, vergleichen Sie auch die Pixel nach der Dekodierung.

Siehe auch [Dynmap-Quellcode und Konfiguration](https://github.com/webbukkit/dynmap).

## PNG in Pixel zurückverwandeln und auf 2 aufeinanderfolgende Übereinstimmungen warten

Bereiten Sie die Umgebung mit python -m pip install Pillow vor. Ziel ist die 1 Kachel einer festen Tageskarte mit fester Zoomstufe. In der Annahme, dass die Anzahl der ausstehenden Renderaufträge und die Kachel zum selben Zeitpunkt abgerufen werden können, wird die Prüfung zunächst mit PNGs im Arbeitsspeicher versucht.

Die Spezifikation der verwendeten Funktionen lässt sich in [Dynmap-Bedienungsbefehlen](https://github.com/webbukkit/dynmap/wiki/Commands) und [Laden von Bildern mit Pillow](https://pillow.readthedocs.io/en/stable/reference/Image.html) überprüfen.

Speichern Sie in einem leeren Arbeitsordner den folgenden Code als `lab.py` und führen Sie mit Python 3.13 `python lab.py` aus.

```python
from io import BytesIO
from PIL import Image
from hashlib import sha256
def tile(color,level):
    b=BytesIO()
    Image.new("RGB",(32,32),color).save(b,"PNG",compress_level=level)
    return b.getvalue()
def pixels(data):
    with Image.open(BytesIO(data)) as image:
        return image.size,sha256(image.convert("RGBA").tobytes()).digest()
def wait(samples,previous):
    last=None
    for n,(jobs,data) in enumerate(samples,1):
        current=pixels(data)
        if jobs or current==previous:
            last=None
            continue
        if current==last: return n,current
        last=current
    raise TimeoutError
a,b,c=tile("green",0),tile("red",6),tile("green",9)
assert a!=c and pixels(a)==pixels(c)
n,changed=wait([(0,a),(1,b),(0,b),(0,b)],pixels(a))
m,restored=wait([(0,b),(0,a),(0,c)],changed)
assert restored==pixels(a)
print(n,m,restored==pixels(a))
try: wait([(0,a)]*4,pixels(a))
except TimeoutError: print("unchanged")
else: raise AssertionError
```

Prüfergebnis

```text
4 3 True
unchanged
```

Die Änderung steht im 4. Durchlauf fest, die Wiederherstellung im 3. Durchlauf. Auf einem echten Server speichern wir in einer isolierten Testwelt Blockzustand und Kacheln an einer sichtbaren Position und setzen den Marker im Server-Thread. Ein separater Prozess überwacht dies 1 Mal pro Sekunde, höchstens 60 Mal. Auch im Fehlerfall wird über finally eine Rücksetzung auf den ursprünglichen Blockzustand vorgemerkt. Nach der Wiederherstellung warten wir erneut auf Grundlage der Pixel zum Zeitpunkt der Änderung. Aus dem Bild allein lässt sich die Anzahl ausstehender Renderaufträge nicht erkennen; lässt sie sich nicht ermitteln, wird sie als nicht bestätigt protokolliert.

Verwandter Artikel: [Migration von Kartenkacheln](/insights/dynmap-512-migration/)
