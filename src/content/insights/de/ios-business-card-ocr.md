---
title: Haupt-, Direkt- und Faxnummer bei der iPhone-Visitenkarten-OCR trennen. Vision-Erkennungsergebnisse in Eingabekandidaten verwandeln
description: So werden die mit Vision gelesenen Zeilen einer Visitenkarte in Direkt-, Haupt- und Faxnummer klassifiziert. Anhand von Zeilen mit Vollbreitenziffern und mehreren Überschriften legen wir die Bedingungen für manuelle Korrekturen fest.
date: "2027-01-02T11:30:00+09:00"
author: gui
image: /images/insights/covers/profile-import-draft-boundaries-cover-v1.webp
tags:
  - iOS
  - Vision
  - OCR
processFigure:
  eyebrow: Aufbauübersicht
  title: Von der Visitenkarte zum Registrierungskandidaten
  steps:
    - title: Kamera
      description: Visitenkartenbereich ausrichten
      icon: i-lucide-inbox
    - title: Vision
      description: Erkennungszeilen und Positionen abrufen
      icon: i-lucide-settings
    - title: Registrierungsbildschirm
      description: Kandidaten und zu prüfende Einträge trennen
      icon: i-lucide-check
---

Nach dem Einlesen einer Visitenkarte stimmten alle Zahlen, aber die Faxnummer landete im Feld für die Telefonnummer. Wenn man das Erkennen der Zeichen von der Entscheidung trennt, welchem Eingabefeld sie zugeordnet werden, kann man Letzteres verbessern, ohne dasselbe Foto erneut aufnehmen zu müssen.

Wer den Importbildschirm für Visitenkarten erstellt, verknüpft die von Vision getrennt erkannten Beschriftungen und Nummern anhand ihrer Koordinaten miteinander.

Prüfdatum: 2026-12-21

## Zuerst die Klassifizierung nur mit fiktiven Erkennungsergebnissen testen

Gehen wir von einer Visitenkarte aus, bei der Beschriftung und Nummer in derselben Zeile stehen und die horizontal ausgerichtet ist. Wir normalisieren Vollbreitenziffern und verwenden nur Zeilen mit jeweils genau einer Beschriftung und einer Nummer. Die folgenden Nummern dienen als Beispiele.

Speichern Sie den folgenden Code mit Python 3.13 in `example.py` und führen Sie `python example.py` aus.

```python
import re, unicodedata
rows = ["代表 ００-００００-０００１","直通 00-0000-0002",
        "FAX 00-0000-0003","TEL / FAX 00-0000-0004"]
by_label, review = {}, []
for raw in rows:
    line = unicodedata.normalize("NFKC", raw).upper()
    labels = re.findall("直通|代表|FAX|TEL", line)
    numbers = re.findall(r"(?<!\d)0\d{1,3}-\d{1,4}-\d{4}(?!\d)", line)
    if len(labels) == len(numbers) == 1:
        by_label.setdefault(labels[0], []).append(numbers[0])
    else:
        review.append(line)
assert len(review) == 1 and by_label["直通"] == ["00-0000-0002"]
print(by_label)
print("review", review)
```

Ausführungsergebnis

```text
{'代表': ['00-0000-0001'], '直通': ['00-0000-0002'], 'FAX': ['00-0000-0003']}
review ['TEL / FAX 00-0000-0004']
```

Haupt-, Direkt- und Faxnummer werden jeweils zu eigenen Kandidaten, und nur Zeilen mit Doppelbelegung bleiben zur Prüfung ausstehend. Auch wenn dieselbe Beschriftung mehrfach vorkommt, bleibt das Array erhalten und wird nicht nur mit dem letzten Wert überschrieben. Dieser reguläre Ausdruck ist auf die Beispiele mit Bindestrichen beschränkt.

Zur Prüfung der Spezifikation verwenden wir [Texterkennung in Bildern mit Apple Vision](https://developer.apple.com/documentation/vision/recognizing-text-in-images).

## So übergeben Sie die Vision-Ergebnisse

Das Folgende ist ein Beispiel dafür, wie Erkennungszeilen aus einem ausrichtungskorrigierten CGImage gelesen werden. Die Erkennung läuft an einer Stelle, die das Zeichnen des Bildschirms nicht behindert. Bei einem Layout mit 2 Spalten speichern wir nicht nur die Zeichenfolge, sondern behalten außerdem die boundingBox jeder Zeile bei und priorisieren Kandidaten aus derselben Spalte und Spaltenposition.

Während der Entwicklung haben wir Namen mit Titel, mehrere Nummern und abgebrochene Aufnahmen überprüft und einen Build für den internen Gebrauch verteilt. Das Ausführungsergebnis hier betrifft nur die Klassifizierung der Zeichenfolgen. Auf Papier variieren wir Neigung und Beleuchtung und zählen getrennt, ob die Nummer selbst korrekt ist und ob sie dem richtigen Feld zugeordnet wurde.

Das Folgende ist ein Auszug zur Einbindung. Er ist im obigen Ausführungsergebnis nicht enthalten.

```swift
import Vision
import CoreGraphics

func lines(_ image: CGImage) throws -> [(String, CGRect)] {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["ja-JP", "en-US"]
    try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
    return (request.results ?? []).compactMap { row in
        guard let best = row.topCandidates(1).first else { return nil }
        return (best.string, row.boundingBox)
    }
}
```

Siehe auch [VNRecognizeTextRequest von Apple](https://developer.apple.com/documentation/vision/vnrecognizetextrequest).

## Wie die Nähe gemessen wird, wenn sich eine Direktnummer direkt unter der Faxnummer befindet

Im Abschluss-Callback von VNDocumentCameraViewController holen wir scan.imageOfPage(at:) ab, korrigieren die Drehung und übergeben das Ergebnis an die vorherigen lines. Für jedes Rechteck behalten wir minX, midY und height bei. Das Folgende zeigt eine einspaltige Visitenkarte mit Beschriftung links und Nummer rechts.

In [Dokumentenscan mit VisionKit](https://developer.apple.com/documentation/visionkit/vndocumentcameraviewcontroller) können Sie die Spezifikation der verwendeten Funktionen prüfen.

Speichern Sie in einem leeren Arbeitsordner den folgenden Code in `lab.py` und führen Sie mit Python 3.13 `python lab.py` aus.

```python
labels=[("FAX",.1,.81,.04),("直通",.1,.75,.04)]
numbers=[("0001",.3,.80,.04),("0002",.3,.75,.04),("0003",.3,.78,.08)]
def match(number):
    digits,x,y,h=number
    hits=[name for name,lx,ly,lh in labels
          if 0<x-lx<.45 and abs(y-ly)<=max(h,lh)*.55]
    return hits[0] if len(hits)==1 else "確認"
result=[(n[0],match(n)) for n in numbers]
assert [v for _,v in result]==["FAX","直通","確認"]
print(result)
```

Prüfergebnis

```text
[('0001', 'FAX'), ('0002', '直通'), ('0003', '確認')]
```

Das 0.55-Fache der Höhe ist die für Tests zulässige Toleranzbreite. Der 3. Eintrag erreicht beide Zeilen, daher setzen wir die automatische Eingabe aus. Bei mehreren Spalten schränken wir die Kandidaten zunächst anhand des Bereichs pro Spalte ein; wenn für dieselbe Beschriftung mehrere Nummern übrig bleiben, werden sie gesammelt zur Prüfung weitergeleitet. Wenn die Seite überlagert dargestellt wird, wandeln wir das Rechteck mit Ursprung unten links in den Abstand von der Oberkante (1−maxY) um und fügen die Ränder des Bildes hinzu.

Verwandter Artikel: [Überprüfung des Entwurfs vor der Registrierung](/insights/profile-import-draft-boundaries/)
