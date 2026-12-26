---
title: "Automatiser les tests de rendu Paper et Dynmap : la carte revient-elle à son état initial quand le terrain est restauré ?"
description: Dans un monde de test Minecraft, nous comparons l'avant et l'après d'une modification et d'un retrait de bloc, et nous présentons une méthode pour éviter de juger à tort conforme une carte dont le rendu est bloqué.
date: "2026-12-26T11:30:00+09:00"
author: gui
image: /images/insights/covers/minecraft-latency-investigation-cover-v1.webp
tags:
  - Minecraft
  - Paper
  - Dynmap
processFigure:
  eyebrow: Schéma du processus
  title: Vérification du rendu et de la restauration
  steps:
    - title: Monde de test
      description: Enregistrer le rendu initial
      icon: i-lucide-inbox
    - title: Modifier le terrain
      description: Attendre le changement de la tuile cible
      icon: i-lucide-settings
    - title: Restaurer le terrain
      description: Vérifier à nouveau si la différence a disparu
      icon: i-lucide-check
---

Même si vous ouvrez l'image de la carte, si elle conserve l'ancienne image après la modification d'un bloc, la mise à jour est bloquée. Si l'on ne compare que l'état initial et l'état après restauration, même une carte jamais mise à jour sera jugée conforme.

Pour déterminer automatiquement si une modification du terrain dans Paper est reflétée dans Dynmap, nous créons un test qui distingue une recompression de tuile d'un véritable changement de rendu.

Date de vérification : 21/12/2026

## Faire du changement intermédiaire une condition de réussite

Dans un monde de test soumis aux mêmes conditions de rendu, nous enregistrons les tuiles normales avant modification, après modification et après retrait dans des dossiers distincts. L'exemple ci-dessous teste uniquement le traitement de comparaison. Il utilise une courte séquence d'octets au lieu d'images ; vous pouvez donc l'essayer sans serveur.

Avec Python 3.13, enregistrez le code suivant dans `example.py` et exécutez `python example.py`.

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

Résultat d'exécution

```text
['0.png', '1.png'] []
```

Seules les 2 tuiles concernées par la modification changent, et la différence après restauration est vide. Dans un test isolé réel également, avec Paper 1.21.4 et 26.2, nous avons modifié 64 blocs et confirmé le changement des 2 tuiles normales ainsi que la concordance après retrait. Le nombre de tuiles varie selon l'emplacement du terrain et la zone de rendu.

Pour vérifier les spécifications, utilisez [l'exécution des tâches et les threads dans Paper](https://docs.papermc.io/paper/dev/scheduler/).

## Ce qu'il faut attendre dans un monde réel

Sur un terrain plat de test, fixez les coordonnées et le point de vue, puis terminez d'abord le rendu complet. Placez ensuite, à la même hauteur, un bloc bien visible de 8×8, et attendez la mise à jour de l'image cible. Pour éviter de juger l'image stable avant qu'elle ne change, vérifiez dans l'ordre la détection du changement, la résolution de l'attente de rendu et la concordance lors de rechargements consécutifs. Un délai dépassé constitue un échec.

Les opérations sur les blocs sont effectuées dans le thread d'exécution approprié côté serveur, et la comparaison d'images est déléguée à un processus distinct. Si la méthode de compression PNG change, le fichier diffère même pour la même image. En cas de différence, comparez également les pixels après décodage.

Consultez également [le code source et la configuration de Dynmap](https://github.com/webbukkit/dynmap).

## Attendre 2 correspondances consécutives après le décodage du PNG en pixels

Préparez l'environnement avec python -m pip install Pillow. La cible est la tuile 1 de la carte de jour au zoom fixé. En supposant que le nombre de rendus en attente et la tuile puissent être obtenus au même moment, nous essayons d'abord la vérification avec un PNG en mémoire.

Les pages [les commandes d'administration de Dynmap](https://github.com/webbukkit/dynmap/wiki/Commands) et [le chargement d'images avec Pillow](https://pillow.readthedocs.io/en/stable/reference/Image.html) permettent de vérifier les spécifications des fonctions utilisées.

Dans un dossier de travail vide, enregistrez le code suivant dans `lab.py` avec Python 3.13, puis exécutez `python lab.py`.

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

Résultat de la vérification

```text
4 3 True
unchanged
```

La modification est confirmée à la vérification n° 4, et la restauration à la vérification n° 3. Sur un serveur réel, dans un monde de test isolé, nous enregistrons l'état des blocs et la tuile à un emplacement visible, et nous plaçons un repère dans le thread du serveur. Dans un processus distinct, nous surveillons 1 fois par seconde, jusqu'à 60 fois au maximum, et nous réservons le retour à l'état initial des blocs depuis finally, même en cas d'échec. Après la restauration, nous attendons à nouveau en prenant les pixels de la modification comme référence. L'image seule ne permet pas de connaître le nombre de rendus en attente ; si cette valeur ne peut pas être obtenue, elle est consignée comme non vérifiée.

Article connexe : [Migration des tuiles de carte](/insights/dynmap-512-migration/)
