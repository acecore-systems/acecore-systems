---
title: Quand le SQL des Durable Objects lit trop de lignes, récupérez le dernier historique par produit grâce à un index
description: Comparez le plan de requête SQLite avant et après l’ajout d’un index. Nous expliquons pourquoi les lectures ont diminué avec des données synthétiques pour 477 produits, et où effectuer les mesures avec les Durable Objects.
date: "2026-12-23T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-performance-tuning-cover-v2.webp
tags:
  - Cloudflare
  - SQLite
  - Durable Objects
processFigure:
  eyebrow: Schéma
  title: Décision de synchronisation par produit
  steps:
    - title: Traitement de synchronisation
      description: Transmettre un seul ID de produit
      icon: i-lucide-inbox
    - title: Table d’historique
      description: Rechercher par ID de produit et numéro de séquence
      icon: i-lucide-settings
    - title: Décision d’envoi
      description: Comparer la dernière version confirmée
      icon: i-lucide-check
---

Lorsque nous avons reproduit la synchronisation de produits qui s’exécute chaque minute avec des données synthétiques pour 477 produits, les lectures effectuées par la recherche dans l’historique ont dépassé dix millions de lignes. En effet, chaque vérification de la « dernière version envoyée » pour chaque produit relisait un historique confirmé en constante augmentation.

Ceci s’adresse aux développeurs qui exécutent une synchronisation par produit sur des Durable Objects dotés d’un backend SQLite. Nous soumettons la même requête 2 fois à un objet local afin de déterminer si le nombre de lignes lues peut être réduit sans modifier la valeur retournée.

Date de vérification : le 21 12 2026

## Même avec LIMIT 1, le nombre de lignes examinées ne diminue pas

Prenons l’exemple d’un registre dans lequel un numéro de séquence augmente pour chaque produit. Ce que nous recherchons, c’est la valeur associée au numéro de séquence maximal d’un produit donné. Placez l’ID du produit au début des conditions de recherche, suivi de la clé de tri. Commencez par vérifier localement, séparément, la valeur retournée et le plan de requête.

Avec Python 3.13, enregistrez le code suivant dans `example.py`, puis exécutez `python example.py`.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE log(item INTEGER, rev INTEGER, value TEXT)")
db.executemany("INSERT INTO log VALUES(?,?,?)",
               [(i, n, f"{i}-{n}") for n in range(40) for i in range(477)])
q = "SELECT value FROM log WHERE item=? ORDER BY rev DESC LIMIT 1"
def read():
    plan = db.execute("EXPLAIN QUERY PLAN " + q, (42,))
    print([row[3] for row in plan])
    return db.execute(q, (42,)).fetchone()
before = read()
db.execute("CREATE UNIQUE INDEX latest ON log(item, rev DESC)")
assert read() == before == ("42-39",)
assert db.execute(q, (999,)).fetchone() is None
print(before[0])
```

Résultats de l’exécution

```text
['SCAN log', 'USE TEMP B-TREE FOR ORDER BY']
['SEARCH log USING INDEX latest (item=?)']
42-39
```

Le plan initial affiche SCAN, et après la création, SEARCH ainsi que le nom de l’index. Dans les deux cas, la réponse est 42-39. Le nom affiché du plan varie selon la version de SQLite ; ici, nous vérifions automatiquement uniquement les valeurs.

Pour vérifier la spécification, utilisez [les plans de requête SQLite](https://www.sqlite.org/eqp.html).

## Avant de passer aux Durable Objects

Pour un objet doté d’un backend SQLite, transmettez le même SELECT à ctx.storage.sql.exec et enregistrez la valeur rowsRead du curseur. Mesurez séparément la création de l’index au premier démarrage et les lectures en fonctionnement normal. Si vous répétez le traitement pour chaque produit, additionnez les résultats sur 1 passage complet.

Voici un extrait destiné à l’intégration. Il n’est pas inclus dans les résultats d’exécution ci-dessus.

```javascript
// SQLite バックエンドの Durable Object 内で、上と同じ表を使う例
const cursor = ctx.storage.sql.exec(
  "SELECT value FROM log WHERE item=? ORDER BY rev DESC LIMIT 1",
  itemId,
);
const row = cursor.toArray()[0];
console.log({ rowsRead: cursor.rowsRead, found: Boolean(row) });
```

Par ailleurs, lors d’un test reproduisant dans Workerd la synchronisation de 477 produits, la recherche dans l’historique est passée de 10,011,276 lignes à 43,880 lignes. Le chiffre d’environ 99.56 % concerne uniquement cette recherche. Le petit registre ci-dessus est un exemple destiné à observer le plan de requête ; il ne reflète ni les coûts de facturation ni le taux de réduction global en production.

Si un registre existant contient des doublons du même numéro de séquence, la création d’un index unique échouera. Pour un registre ne comportant que des horodatages, choisissez d’abord un ID permettant de déterminer l’ordre des entrées portant le même horodatage.

Consultez également [l’API de stockage SQLite des Durable Objects](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/).

## Mesurer le nombre de lignes sur un Durable Object réel

Créez ensuite un objet et mesurez, sur la même instance, l’état avant et après la création de l’index. Pour un usage uniquement local, démarrez à chaque fois depuis un espace vide. Comme vous souhaitez rendre unique la combinaison de l’ID du produit et du numéro de séquence, vérifiez avant la migration l’absence de doublons avec GROUP BY item, rev HAVING COUNT(*) > 1.

Vous pouvez vérifier les spécifications des fonctionnalités utilisées dans [la création des Durable Objects](https://developers.cloudflare.com/durable-objects/get-started/).

Dans un dossier vide, exécutez successivement `npm init -y` et `npm install --save-exact miniflare@4.20260722.0`. Avec Node.js 24, enregistrez le code suivant dans `lab.mjs`, puis lancez l’environnement local avec `node lab.mjs`. Aucun déploiement sur Cloudflare n’est nécessaire.

```javascript
import { Miniflare } from "miniflare";
import assert from "node:assert/strict";
const mf = new Miniflare({
  modules: true,
  compatibilityDate: "2025-06-01",
  durableObjects: { LOG: { className: "Log", useSQLite: true } },
  script: `
    export class Log {
      constructor(ctx) { this.sql = ctx.storage.sql; }
      async fetch() {
        const sql = this.sql;
        sql.exec("CREATE TABLE IF NOT EXISTS log(item INTEGER,rev INTEGER)");
        if (!sql.exec("SELECT 1 FROM log LIMIT 1").toArray().length) {
          for (let i=0;i<1000;i++)
            sql.exec("INSERT INTO log VALUES (?,?)",i%50,Math.floor(i/50));
        }
        function measure() {
          const c = sql.exec("SELECT rev FROM log WHERE item=? ORDER BY rev DESC LIMIT 1", 7);
          const rev = c.toArray()[0].rev;
          return {rev,read:c.rowsRead};
        }
        const before = measure();
        sql.exec("CREATE UNIQUE INDEX IF NOT EXISTS latest ON log(item,rev DESC)");
        return Response.json([before,measure()]);
      }
    }
    export default {fetch(req,env) {
      return env.LOG.get(env.LOG.idFromName("trial")).fetch(req);
    }}`,
});
try {
  const [a, b] = await (await mf.dispatchFetch("https://local.test/")).json();
  assert.equal(a.rev, 19);
  assert.equal(b.rev, a.rev);
  assert.ok(b.read < a.read);
  console.log(a.rev, a.read, b.read);
} finally {
  await mf.dispose();
}
```

Résultats de la vérification

```text
19 1020 1
```

La sortie affiche le numéro de séquence le plus récent, le nombre de lignes sans index et le nombre de lignes avec index. Si vous réutilisez le même objet une deuxième fois, l’index existe déjà et aucune comparaison de l’amélioration n’est possible. Arrêtez le processus de mesure et recommencez depuis le début. En production, retirez la création de la table et le chargement des données initiales du traitement des requêtes, puis comparez d’abord, sur un seul objet, les temps d’écriture et les lectures.

Article associé : [Synchronisation des données de recherche](/insights/cloudflare-vectorize-safe-implementation/)
