---
title: Séparer le numéro principal, le numéro direct et le fax dans l’OCR de cartes de visite sur iPhone. Transformer les résultats de reconnaissance de Vision en candidats de saisie
description: Méthode pour classer les lignes d’une carte de visite lues par Vision en numéros directs, numéros principaux et numéros de fax. Définir les conditions de correction manuelle à partir d’exemples de lignes comportant des chiffres pleine largeur ou plusieurs en-têtes.
date: "2027-01-02T11:30:00+09:00"
author: gui
image: /images/insights/covers/profile-import-draft-boundaries-cover-v1.webp
tags:
  - iOS
  - Vision
  - OCR
processFigure:
  eyebrow: Schéma de composition
  title: De la carte de visite aux candidats à l’enregistrement
  steps:
    - title: Caméra
      description: Aligner le cadrage de la carte de visite
      icon: i-lucide-inbox
    - title: Vision
      description: Récupérer les lignes reconnues et leurs positions
      icon: i-lucide-settings
    - title: Écran d’enregistrement
      description: Séparer les candidats des éléments à confirmer
      icon: i-lucide-check
---

Après la lecture d’une carte de visite, tous les chiffres étaient corrects, mais le numéro de fax s’est retrouvé dans le champ du numéro de téléphone. En séparant le traitement qui lit les caractères de celui qui détermine à quel champ de saisie chaque numéro correspond, vous pouvez améliorer ce dernier sans avoir à prendre la même photo à nouveau.

La personne qui conçoit l’écran d’importation des cartes de visite relie, à l’aide de leurs coordonnées, les libellés et les numéros reconnus séparément par Vision.

Date de vérification : 21/12/2026

## Commencer par tester la classification avec des lignes de reconnaissance fictives uniquement

Nous partons d’une carte de visite horizontale où le libellé et le numéro se trouvent sur la même ligne. Nous normalisons les chiffres pleine largeur et ne conservons que les lignes comportant un seul libellé et un seul numéro. Les numéros qui suivent sont donnés à titre d’exemple.

Avec Python 3.13, enregistrez le code suivant dans `example.py` et exécutez `python example.py`.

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

Résultat de l’exécution

```text
{'代表': ['00-0000-0001'], '直通': ['00-0000-0002'], 'FAX': ['00-0000-0003']}
review ['TEL / FAX 00-0000-0004']
```

Le numéro principal, le numéro direct et le fax deviennent des candidats distincts, et seules les lignes à double usage restent en attente de confirmation. Lorsque le même libellé apparaît plusieurs fois, le tableau est conservé au lieu d’être écrasé par la seule dernière valeur. Cette expression régulière se limite aux exemples avec tirets.

Pour vérifier les spécifications, utilisez [la reconnaissance de texte dans les images avec Apple Vision](https://developer.apple.com/documentation/vision/recognizing-text-in-images).

## Comment transmettre les résultats de Vision

Voici un exemple de lecture des lignes reconnues à partir d’un CGImage dont l’orientation a été corrigée. La reconnaissance est exécutée dans un processus qui n’empêche pas le rendu à l’écran. Pour une mise en page en 2 colonnes, ne conservez pas uniquement les chaînes de caractères : gardez le boundingBox de chaque ligne et donnez la priorité aux candidats situés dans la même colonne.

Pendant le développement, nous avons réexaminé les noms accompagnés du poste, les numéros multiples et l’annulation de la prise de vue, puis nous avons distribué une version destinée à un usage interne. Ici, le résultat d’exécution porte uniquement sur la classification des chaînes de caractères. Sur papier, nous faisons varier l’inclinaison et l’éclairage, et nous évaluons séparément l’exactitude des numéros eux-mêmes et celle de leur affectation aux champs correspondants.

Ce qui suit est un extrait destiné à l’intégration. Il n’est pas inclus dans le résultat d’exécution ci-dessus.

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

Consultez également [VNRecognizeTextRequest d’Apple](https://developer.apple.com/documentation/vision/vnrecognizetextrequest).

## Comment mesurer la proximité lorsqu’un numéro direct se trouve juste sous le numéro de fax

Dans le callback d’achèvement de VNDocumentCameraViewController, nous récupérons scan.imageOfPage(at:), corrigeons la rotation, puis le transmettons aux lines précédentes. Nous conservons minX, midY et height pour chaque rectangle. Ce qui suit concerne une carte de visite à une colonne, avec le libellé à gauche et le numéro à droite.

[La numérisation de documents avec VisionKit](https://developer.apple.com/documentation/visionkit/vndocumentcameraviewcontroller) vous permet de vérifier les spécifications des fonctionnalités utilisées.

Dans un dossier de travail vide, enregistrez le code suivant dans `lab.py`, puis exécutez `python lab.py` avec Python 3.13.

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

Résultat de la vérification

```text
[('0001', 'FAX'), ('0002', '直通'), ('0003', '確認')]
```

Un facteur de 0.55 fois la hauteur correspond à la marge de tolérance utilisée pour les tests. Le candidat n° 3 atteint les deux lignes, nous suspendons donc la saisie automatique. Dans une mise en page à plusieurs colonnes, nous limitons d’abord les candidats en fonction de la plage de chaque colonne, et si plusieurs numéros restent pour le même libellé, nous les envoyons ensemble en confirmation. Lors de l’affichage superposé de pages, nous convertissons le rectangle dont l’origine est en bas à gauche en une distance depuis le bord supérieur, calculée par 1−maxY, et nous ajoutons la marge de l’image.

Article connexe : [Vérification du brouillon avant l’enregistrement](/insights/profile-import-draft-boundaries/)
