---
title: Si le polling de votre bot Discord s’arrête, à partir de quel message reprendre la lecture ?
description: Pour ne manquer aucun message même si le polling s’interrompt, mettez à jour simultanément l’enregistrement des messages et la position de récupération, et gérez à part les cas où le résultat d’une réponse est inconnu.
date: "2026-12-30T11:30:00+09:00"
author: gui
image: /images/insights/covers/ai-chat-markdown-link-safety-cover-v2.webp
tags:
  - Discord
  - Bot
  - SQLite
processFigure:
  eyebrow: Schéma de structure
  title: Gestion de la position de polling et des réponses
  steps:
    - title: Traitement de polling
      description: Récupération dans l’ordre chronologique
      icon: i-lucide-inbox
    - title: Boîte de réception et avancement
      description: Enregistrement dans une même transaction
      icon: i-lucide-settings
    - title: Traitement des réponses
      description: Recoupement si la livraison est incertaine
      icon: i-lucide-check
---

Le bot a récupéré en bloc 3 messages et s’est arrêté au 2e. Si la reprise repart de l’ID du 3e message vu en dernier, le 2e et le 3e ne seront pas traités. Décidons jusqu’où considérer qu’un message a été « lu ».

Pour un bot qui enregistre l’historique Discord, un développeur crée un traitement de polling qui ne saute aucun message, même si plusieurs pages de messages se sont accumulées pendant l’arrêt.

Date de vérification : 2026/12/21

## Avant de répondre, créez un point de reprise

L’avancement ne progresse qu’une fois le contenu récupéré enregistré localement. Un autre traitement prend en charge les réponses. Ici, nous nous limitons à un seul salon et utilisons des numéros séquentiels comme identifiants de messages fictifs.

Avec Python 3.13, enregistrez le code suivant dans `example.py` et exécutez `python example.py`.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE inbox(id INTEGER PRIMARY KEY, body TEXT, state TEXT);
CREATE TABLE cursor(last INTEGER);
INSERT INTO cursor VALUES(0);
""")
def poll(fail):
    last, = db.execute("SELECT last FROM cursor").fetchone()
    for i in range(last+1, 4):
        with db:
            db.execute("INSERT INTO inbox VALUES(?,?,'new')",(i,str(i)))
            if i == fail:
                raise InterruptedError
            db.execute("UPDATE cursor SET last=?", (i,))
try:
    poll(2)
except InterruptedError:
    print("resume after", db.execute("SELECT last FROM cursor").fetchone()[0])
poll(None)
db.execute("UPDATE inbox SET state='unknown' WHERE id=2")
poll(None)
queued = db.execute("SELECT id FROM inbox WHERE state='new' ORDER BY id").fetchall()
assert queued == [(1,), (3,)]
print("send", queued)
```

Résultat d’exécution

```text
resume after 1
send [(1,), (3,)]
```

Si l’exécution s’arrête pendant l’enregistrement du 2e message, l’insertion dans la boîte de réception et l’avancement sont annulés. Après relecture, si l’on exclut le 2e message, dont le résultat d’envoi est inconnu, de la réponse automatique, il ne reste que le 1 et le 3. Pour une conversation où l’ordre est important, mettez également le 3e en attente.

Pour vérifier ces spécifications, consultez [les limites de requêtes de l’API Discord](https://docs.discord.com/developers/topics/rate-limits).

## Distinguer les tentatives de réessai pour la récupération et pour l’envoi

Dans un bot en production, les GET de rattrapage pour les réponses se sont enchaînés et, en raison des réponses 429, le polling s’est interrompu pendant environ 10 minutes. Nous avons réduit le nombre de lectures et, pour les GET, nous réessayons désormais après avoir attendu le délai indiqué. Si la connexion se coupe après l’envoi d’une réponse, celle-ci a peut-être déjà été publiée. Conservez une marque indiquant un traitement en cours avant l’envoi et, au redémarrage, comparez cette marque à l’historique des envois.

Les identifiants réels ne sont pas séquentiels. Conservez une position de récupération par salon, ne sautez aucune page intermédiaire et enregistrez les identifiants récupérés tels quels.

Consultez également [les transactions SQLite](https://www.sqlite.org/lang_transaction.html).

## Revenir de la page la plus récente vers le passé, puis valider une fois la limite précédente atteinte

Appelez GET /channels/{channel.id}/messages d’abord sans paramètre before, puis, à partir de l’appel suivant, passez en before le plus petit identifiant de la page. Dans le test, nous réduisons 1 page à 2 messages. Conservez les identifiants sous forme de chaînes de caractères lors des échanges et ne les convertissez en entiers Python que pour les comparaisons.

Vous pouvez vérifier les spécifications des fonctionnalités utilisées dans [les communications HTTP avec urllib.request](https://docs.python.org/ja/3/library/urllib.request.html).

Dans un dossier de travail vide, enregistrez le code suivant dans `lab.py`, puis, avec Python 3.13, exécutez `python lab.py`.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE inbox(ch TEXT,id TEXT,PRIMARY KEY(ch,id));
CREATE TABLE cursor(ch TEXT PRIMARY KEY,last TEXT);
INSERT INTO cursor VALUES('a','10');
""")
def page(before):
    return [str(n) for n in (91,73,41,25,10,2) if before is None or n<before][:2]
def poll(ch,fail=False):
    last = int(db.execute("SELECT last FROM cursor WHERE ch=?",(ch,)).fetchone()[0])
    before = None
    high = last
    while ids := page(before):
        low = min(map(int,ids))
        if before is not None and low >= before: raise ValueError("cursor")
        high = max(high,*map(int,ids))
        with db:
            db.executemany("INSERT OR IGNORE INTO inbox VALUES(?,?)",
                           [(ch,i) for i in ids if int(i)>last])
        if fail: return
        if low <= last: break
        before = low
    with db:
        db.execute("UPDATE cursor SET last=? WHERE ch=?",(str(high),ch))
poll("a",True)
assert db.execute("SELECT last FROM cursor").fetchone()[0]=="10"
poll("a")
ids = sorted(int(i) for i, in db.execute("SELECT id FROM inbox"))
assert ids == [25,41,73,91]
print(ids)
```

Résultat de la vérification

```text
[25, 41, 73, 91]
```

Même si l’exécution s’arrête pendant la page 1, la position précédente reste 10. Si vous enregistrez d’abord 91, vous sauterez 25 et 41. En pratique, limitez le polling à un seul traitement par salon et ne convertissez pas les erreurs 429 intermédiaires ni les erreurs d’autorisation en tableau vide. Les réponses sont traitées après la réussite du polling, dans l’ordre chronologique croissant sur la plage validée. Les messages supprimés ne peuvent pas être restaurés par cette méthode.

Article connexe : [Détermination du texte de réponse](/insights/ai-reply-capability-guardrails/)
