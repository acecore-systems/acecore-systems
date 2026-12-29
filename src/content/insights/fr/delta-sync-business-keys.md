---
title: Que comparer dans une synchronisation différentielle de CSV ? Séparer l'horodatage de récupération des données métier
description: Méthode pour n'envoyer, à partir d'un CSV mis à jour quotidiennement, que les nouvelles lignes et les corrections. Explication à partir d'exemples portant sur les changements d'horodatage de récupération, les lignes manquantes et la réexécution des mêmes données.
date: "2026-12-29T11:30:00+09:00"
author: gui
image: /images/insights/covers/private-dashboard-access-and-aggregation-cover-v1.webp
tags:
  - Python
  - CSV
  - Synchronisation des données
processFigure:
  eyebrow: Schéma de composition
  title: Relation entre le fichier d'origine et le registre d'envoi
  steps:
    - title: Source de récupération
      description: Conserver le fichier d'origine et l'horodatage de récupération
      icon: i-lucide-inbox
    - title: Détection des différences
      description: Comparer les champs métier à l'aide d'un ID fixe
      icon: i-lucide-settings
    - title: Destinataire
      description: Mettre à jour le registre après confirmation d'application
      icon: i-lucide-check
---

Le fichier est mis à jour tous les jours, mais seul l'horodatage de récupération a réellement changé. Si les envois sont décidés à partir du hachage du fichier d'origine, toutes les lignes deviennent candidates à une mise à jour chaque matin.

Nous créons un mécanisme qui permet, lors de la synchronisation d'un CSV vers un système externe, de retransmettre la même modification sans manquer aucune mise à jour.

Date de vérification : 21/12/2026

## Ligne identique et valeurs identiques

Utilisez l'ID d'établissement, inchangé côté données source, comme clé de rapprochement. Le nom est corrigé, il doit donc faire partie des éléments comparés. L'ordre des colonnes du tableau et l'horodatage de récupération sont exclus de la décision d'envoi, mais ils sont conservés dans le fichier d'origine à des fins d'investigation.

Avec Python 3.13, enregistrez le code suivant dans `example.py`, puis exécutez `python example.py`.

```python
import csv, io
def parse(text):
    rows = {}
    for r in csv.DictReader(io.StringIO(text)):
        key = r["id"].strip()
        if not key or key in rows:
            raise ValueError("missing or repeated id")
        rows[key] = (r["name"].strip(), r["area"].strip())
    return rows
old = parse("id,name,area,at\n01,A,東,月\n02,B,西,月\n04,D,北,月")
new = parse("id,name,area,at\n01,A,東,火\n02,B,南,火\n03,C,西,火")
def diff():
    return [k for k in new if old.get(k) != new[k]]
print("send", diff(), "review", sorted(old.keys()-new.keys()))
assert diff() == ["02","03"]
for k in diff():  # 模擬の受領確認
    old[k] = new[k]
assert diff() == []
print("repeat", diff())
```

Résultat de l'exécution

```text
send ['02', '03'] review ['04']
repeat []
```

Pour 01, seul l'horodatage a changé ; 02 correspond à une correction et 03 est un nouvel enregistrement. 04, désormais introuvable, reste en attente de vérification. Ainsi, même les jours où la récupération s'arrête au milieu d'une page, les établissements restants ne sont pas supprimés.

Pour vérifier la spécification, utilisez [l'UPSERT de SQLite](https://www.sqlite.org/lang_upsert.html).

## Le jour où l'accusé de réception ne revient pas

Si le processus s'arrête entre l'envoi et la mise à jour du registre, la même différence apparaîtra au prochain passage. Côté destinataire, l'ID source et la version de la modification sont enregistrés ensemble, de sorte que la retransmission d'une même version n'augmente pas l'historique. Les jours où les règles de normalisation des noms sont modifiées, comparez d'abord le nombre d'enregistrements sans rien envoyer.

Nous avons aussi essayé, dans l'outil de collecte réel, une modification qui exclut les changements limités à l'horodatage de récupération ou au hachage du fichier d'origine, et qui empêche les écritures simultanées entre les exécutions ponctuelles et les traitements planifiés. Cet exemple ne vérifie que la détection des différences. Le fonctionnement continu sans intervention et la réussite de la récupération depuis des sites externes sont mesurés séparément.

Consultez aussi [les transactions SQLite](https://www.sqlite.org/lang_transaction.html).

## Enregistrer ensemble les différences et les envois en attente

Voici un exemple de transmission ordonnée, depuis un processus d'import unique, vers le destinataire. Comme les modifications qui restaurent l'état d'origine restent également dans l'historique, juger les doublons uniquement à partir du hachage du contenu serait problématique. A→B→A est donc divisé en trois versions.

Vous pouvez vérifier la spécification des fonctions utilisées grâce à [la lecture de CSV avec Python](https://docs.python.org/ja/3/library/csv.html).

Dans un dossier de travail vide, enregistrez le code suivant dans `lab.py`, puis exécutez `python lab.py` avec Python 3.13.

```python
import csv, sqlite3, io
db = sqlite3.connect(":memory:")
remote = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE current(id TEXT PRIMARY KEY,name TEXT,rev INT);
CREATE TABLE pending(id TEXT,rev INT,name TEXT,PRIMARY KEY(id,rev));
""")
remote.execute("CREATE TABLE history(id TEXT,rev INT,name TEXT,PRIMARY KEY(id,rev))")
def ingest(source):
    with db:
        for row in csv.DictReader(io.StringIO(source)):
            key,name = row["id"],row["name"].strip()
            old = db.execute("SELECT name,rev FROM current WHERE id=?",(key,)).fetchone()
            if old and old[0] == name: continue
            rev = old[1]+1 if old else 1
            db.execute("REPLACE INTO current VALUES(?,?,?)",(key,name,rev))
            db.execute("INSERT INTO pending VALUES(?,?,?)",(key,rev,name))
def send(drop_ack):
    for record in db.execute("SELECT * FROM pending ORDER BY id,rev").fetchall():
        with remote:
            remote.execute("INSERT INTO history VALUES(?,?,?) ON CONFLICT(id,rev) DO NOTHING",record)
        if drop_ack: return
        with db:
            db.execute("DELETE FROM pending WHERE id=? AND rev=?",record[:2])
ingest("id,name,time\n01,A,1\n01,A,2\n01,B,3\n01,A,4")
send(True)
send(False)
rows = remote.execute("SELECT rev,name FROM history ORDER BY rev").fetchall()
assert rows == [(1,"A"),(2,"B"),(3,"A")]
print(rows)
```

Résultats de la vérification

```text
[(1, 'A'), (2, 'B'), (3, 'A')]
```

Nous avons simulé une coupure de communication juste après la réception de l'élément 1. Même après une retransmission, l'historique ne compte que 3 lignes. Si le destinataire met également à jour les valeurs actuelles, il doit écraser uniquement, dans la même transaction que l'ajout à l'historique, lorsque la version reçue est supérieure à la version actuelle. Lisez l'ID source comme une chaîne de caractères afin de conserver le 0 en tête. N'interprétez les lignes manquantes comme des suppressions que si vous pouvez vérifier que la récupération de toutes les lignes a bien eu lieu.

Article associé : [Réimportation de données publiques](/insights/public-register-snapshot-review/)
