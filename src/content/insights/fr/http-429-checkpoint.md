---
title: Que faire si l'API renvoie 429 dès l'entrée 36 ? Comment créer un traitement par lots pouvant reprendre en cours de route
description: À partir d'un exemple où la vérification des frais de port de 47 régions s'arrête à l'entrée 36, nous examinons comment reprendre là où le traitement s'était arrêté uniquement lorsque les conditions d'entrée sont identiques, ainsi que la différence du nombre d'appels.
date: "2026-12-22T11:30:00+09:00"
author: gui
image: /images/insights/covers/public-image-cache-and-api-rate-limits-cover-v1.webp
tags:
  - HTTP
  - Traitement par lots
  - Python
processFigure:
  eyebrow: Schéma
  title: Vérification des frais de port pouvant être reprise
  steps:
    - title: Liste de demandes
      description: Versionner les conditions d'entrée
      icon: i-lucide-inbox
    - title: Stockage
      description: Enregistrer les réussites et la position suivante
      icon: i-lucide-settings
    - title: Reprise
      description: Si les conditions sont identiques, poursuivre
      icon: i-lucide-check
---

En vérifiant dans l'ordre les frais de port des 47 préfectures, nous avons atteint la limite de requêtes dès l'entrée 36. Si nous recommencions depuis le début, nous devrons réinterroger les 35 entrées déjà traitées avec succès alors même que le quota d'utilisation est au plus strict.

Les responsables d'un traitement par lots qui appelle une API de lecture dans l'ordre créent un traitement capable de reprendre là où il s'était arrêté dans un autre processus, même après un 429.

Date de vérification : 2026-12-21

## Ne pas sauter les lignes ayant échoué

Nous enregistrons le prochain numéro à essayer. Si nous avançons le numéro dès le début de la récupération, l'entrée 36 ayant échoué sera omise. Ici, nous n'appelons pas la véritable API ; nous utilisons une fonction qui ne renvoie 429 qu'une seule fois.

Avec Python 3.13, enregistrez le code suivant dans `example.py`, puis exécutez `python example.py`.

```python
def audit(resume, changed=False):
    saved = {}
    calls = 0
    failed = False
    version = "A"
    while len(saved) < 47:
        region = len(saved) + 1
        calls += 1
        status = 429 if region == 36 and not failed else 200
        if status == 429:
            failed = True
            current = "B" if changed else "A"
            if not resume or current != version:
                saved.clear()
            version = current
            continue
        saved[region] = (version, region * 10)
    assert set(saved) == set(range(1, 48))
    assert all(v == version for v, _ in saved.values())
    return calls

print(audit(False), audit(True), audit(True, changed=True))
assert audit(True) == 48
```

Résultat de l'exécution

```text
83 48 83
```

Depuis le début : 36 + 47 = 83 appels ; en reprenant là où le traitement s'était arrêté : 36 + 12 = 48 appels. Si les conditions changent, on revient à 83 appels. Lors d'un test synthétique de vérification des frais de port, nous avons également obtenu 83 et 48 appels. Comme l'entrée 36 est incluse, il reste 12 entrées.

Pour vérifier la spécification, nous utilisons [la documentation MDN sur la réponse 429](https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Status/429).

## Avec une API réelle, ne pas renvoyer immédiatement

Cette boucle est une expérience visant à comparer le nombre d'appels. Dans une implémentation réelle, vérifiez le délai d'attente indiqué par le serveur, enregistrez l'heure à laquelle la reprise est possible, puis terminez le traitement. Définissez également une limite et un nombre maximal de tentatives pour le cas où aucun délai d'attente n'est fourni.

Lors de cet audit, la reprise n'a eu lieu qu'1 fois, dans un délai de 5 minutes au sein du même audit, et les produits, les contenus, les conditions de fabrication et les stocks ont été revérifiés. Lorsque l'exécution s'étend sur plusieurs processus, enregistrez les résultats réussis et la progression dans la même transaction. En cas de traitement parallèle, conservez un ensemble d'identifiants de région réussis plutôt qu'un numéro de séquence. Pour les opérations à effets de bord, telles que la confirmation de commande, cette méthode de vérification seule ne permet pas d'éviter une double exécution.

Consultez également [les nouvelles tentatives HTTP et la signification des méthodes](https://www.rfc-editor.org/rfc/rfc9110.html).

## Enregistrer la fin du délai d'attente et fermer la connexion

En supposant un traitement lancé périodiquement, les heures sont transmises en secondes UTC. Ici, le Retry-After traité n'est pris en charge que sous forme de nombre de secondes. S'il s'agit d'une date HTTP, convertissez-la en date, calculez la différence, et si elle ne peut pas être interprétée, arrêtez les nouvelles tentatives automatiques.

Vous pouvez vérifier les spécifications des fonctionnalités utilisées dans [le format de spécification de Retry-After](https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Headers/Retry-After) et [les communications HTTP avec urllib.request](https://docs.python.org/ja/3/library/urllib.request.html).

Dans un dossier de travail vide, enregistrez le code suivant dans `lab.py`, puis exécutez `python lab.py` avec Python 3.13.

```python
import sqlite3
from contextlib import closing
from urllib.error import HTTPError

calls = []
def get(i):
    calls.append(i)
    if calls == [1,2]:
        raise HTTPError("https://example.org",429,"busy",{"Retry-After":"7"},None)
    return i*10

def tick(now, version):
    with closing(sqlite3.connect("job.db")) as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS done(v TEXT,id INT,val INT,PRIMARY KEY(v,id));
        CREATE TABLE IF NOT EXISTS gate(k TEXT PRIMARY KEY, until_s INT);
        """)
        if db.execute("SELECT 1 FROM gate WHERE k='api' AND until_s>?",(now,)).fetchone():
            return "wait"
        for i in range(1,4):
            if db.execute("SELECT 1 FROM done WHERE v=? AND id=?",(version,i)).fetchone():
                continue
            try:
                value = get(i)
            except HTTPError as e:
                if e.code != 429: raise
                with db:
                    db.execute("REPLACE INTO gate VALUES('api',?)",(now+int(e.headers["Retry-After"]),))
                return "pause"
            with db:
                db.execute("INSERT INTO done VALUES(?,?,?)",(version,i,value))
        return "done"
print([tick(t,"v1") for t in (100,106,107)])
assert calls == [1,2,2,3]
print(calls)
```

Résultat de la vérification

```text
['pause', 'wait', 'done']
[1, 2, 2, 3]
```

À 106 secondes, l'API n'est pas appelée ; à 107 secondes, l'entrée n° 2 est réessayée.

## Est-il possible de reprendre après la fin du processus ?

Copiez `lab.py` dans un nouveau dossier vide et remplacez les 3 lignes commençant par `print([tick` à la fin par les 2 lignes suivantes.

```python
import sys
print(tick(int(sys.argv[1]), "v1"), calls)
```

Dans le même dossier, exécutez `python lab.py 100`, `python lab.py 106` et `python lab.py 107` dans l'ordre. À chaque exécution, Python se termine, et seul `job.db` subsiste pour le processus suivant.

```text
pause [1, 2]
wait []
done [2, 3]
```

Une liste vide indique qu'aucune vérification n'a été effectuée pendant l'attente. Si 1 figure dans la dernière ligne, les résultats réussis n'ont pas été relus. Vérifiez l'emplacement d'exécution et la version des conditions d'entrée.

Pour une connexion réelle, remplacez get par urllib.request.urlopen avec délai expirant, vérifiez la réponse de succès, puis enregistrez-la. Calculez le délai à partir de l'heure à laquelle le 429 a effectivement été reçu. Même si la version des conditions d'entrée change, le délai d'attente de la même API est partagé. S'il existe plusieurs sources d'exécution, sérialisez leur lancement.

Article connexe : [Distribution d'images et limites d'API](/insights/public-image-cache-and-api-rate-limits/)
