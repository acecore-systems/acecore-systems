---
title: Empêcher l’affichage d’anciens articles dans la recherche Vectorize. Comment vérifier avec la version publiée de D1
description: Essayez, avec un petit jeu de données, une méthode pour rapprocher les candidats Vectorize du registre public D1 afin d’exclure les articles retirés et les extraits antérieurs à une révision.
date: "2026-12-28T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-cloudflare-site-architecture-cover-v2.webp
tags:
  - Vectorize
  - Cloudflare D1
  - Recherche sur le site
processFigure:
  eyebrow: Schéma d’architecture
  title: Des candidats de recherche aux résultats publiés
  steps:
    - title: Index
      description: Renvoie des ID incluant la version
      icon: i-lucide-inbox
    - title: Registre public
      description: Vérification par ID de document et version
      icon: i-lucide-settings
    - title: Écran de recherche
      description: Affichage uniquement du contenu publié
      icon: i-lucide-check
---

Juste après la mise en privé d’un article, un ancien extrait peut encore subsister dans les résultats de recherche. Dans une architecture où l’index de recherche et les réglages de publication sont mis à jour séparément, des recherches peuvent en effet s’exécuter pendant la mise à jour de l’index.

Ce guide explique comment, pour une recherche d’articles créée avec Vectorize, supprimer les articles non publiés et les anciennes versions tout en préservant le classement des résultats.

Date de vérification : le 21/12/2026

## Un exemple où le nombre total correspond, mais où d’anciens ID sont récupérés

Associez l’ID de l’article et le numéro de version. L’index ne renvoie que les ID candidats, et le texte à afficher est récupéré du registre public après vérification. Dans l’exemple suivant, les deux ensembles comptent 3 éléments, mais seulement 1 peut effectivement être affiché.

Avec Python 3.13, enregistrez le code suivant dans `example.py`, puis exécutez `python example.py`.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE live(doc TEXT PRIMARY KEY,rev INT,title TEXT)")
db.executemany("INSERT INTO live VALUES(?,?,?)",
               [("a",2,"改訂後"),("b",1,"手順"),("d",1,"新着")])
hits = [("a",1), ("c",1), ("b",1)]
expected = set(db.execute("SELECT doc,rev FROM live"))
print("missing", sorted(expected-set(hits)))
print("stale", sorted(set(hits)-expected))
def show():
    return [title for key in hits for title, in db.execute(
        "SELECT title FROM live WHERE doc=? AND rev=?", key)]
assert show() == ["手順"]
db.execute("DELETE FROM live WHERE doc='b'")
assert show() == []
print("after removal", show())
```

Résultat de l’exécution

```text
missing [('a', 2), ('d', 1)]
stale [('a', 1), ('c', 1)]
after removal []
```

L’ancienne version de a et le c non publié sont exclus, et le résultat devient vide après le retrait de b. Masquer un ancien titre n’a aucun sens si l’extrait de l’index est renvoyé tel quel. Appliquez la même vérification à la mise en surbrillance et aux suggestions.

Pour vérifier ces spécifications, utilisez le [filtrage par métadonnées de Vectorize](https://developers.cloudflare.com/vectorize/reference/metadata-filtering/).

## Distinguer la vérification des candidats de la vérification de l’ensemble de l’index

Lors de la vérification exhaustive, nous avons comparé les 883 entrées du D1 public aux ID d’index dédiés et exclu 2 anciennes versions des résultats de recherche. La différence d’ensembles ci-dessus n’est applicable que lorsque tous les ID sont disponibles. On ne peut pas conclure que les autres résultats ne sont pas encore enregistrés en se basant uniquement sur les premiers résultats d’une recherche par similarité.

En production, interrogez les candidats par lots et rétablissez leur ordre d’origine. Le pré-filtrage par métadonnées réduit les récupérations inutiles, mais si l’on tient compte de la période qui suit immédiatement une mise en privé, un contrôle de publication côté diffusion est nécessaire. Si la vérification est impossible, ne renvoyez pas l’ancien contenu et suspendez temporairement la recherche.

Consultez également [les requêtes et l’exécution par lot avec D1](https://developers.cloudflare.com/d1/worker-api/d1-database/).

## Rapprocher les résultats de recherche des données publiées avec une seule requête SQL

Fixez les ID de l’index à une combinaison d’un article et de sa version. Dans le Worker, on suppose que vous transmettez le tableau obtenu par const { matches } = await env.INDEX.query(embedding, { topK: 8 }). Pour les embeddings, utilisez le même modèle que lors de l’enregistrement. Ci-dessous, nous ne fixons que cette réponse et nous préparons une table réservée au public dans le D1 local.

Vous pouvez vérifier les spécifications des fonctionnalités utilisées dans [la configuration initiale de Vectorize](https://developers.cloudflare.com/vectorize/get-started/intro/) et [les placeholders de D1](https://developers.cloudflare.com/d1/worker-api/prepared-statements/).

Dans un dossier vide, exécutez successivement `npm init -y` et `npm install --save-exact miniflare@4.20260722.0`. Avec Node.js 24, enregistrez le code suivant dans `lab.mjs`, puis démarrez l’environnement local avec `node lab.mjs`. Aucun déploiement sur Cloudflare n’est nécessaire.

```javascript
import { Miniflare } from "miniflare";
import assert from "node:assert/strict";
const mf = new Miniflare({
  modules: true,
  script: "export default {fetch(){return new Response()}}",
  compatibilityDate: "2025-06-01",
  d1Databases: ["DB"],
});
try {
  const db = await mf.getD1Database("DB");
  const sql = (text) => db.prepare(text);
  await sql(
    "CREATE TABLE live(doc TEXT PRIMARY KEY, vector_id TEXT UNIQUE, title TEXT)",
  ).run();
  await sql("INSERT INTO live VALUES('a','a:2','A'),('b','b:1','B')").run();
  async function hydrate(matches) {
    const ids = [...new Set(matches.map((m) => m.id))];
    if (!ids.length) return [];
    const marks = ids.map(() => "?").join(",");
    const { results } = await sql(
      "SELECT vector_id,title FROM live WHERE vector_id IN (" + marks + ")",
    )
      .bind(...ids)
      .all();
    const lookup = new Map(results.map((r) => [r.vector_id, r.title]));
    return ids.filter((id) => lookup.has(id)).map((id) => lookup.get(id));
  }
  const hits = ["c:1", "b:1", "a:1", "b:1", "a:2"].map((id) => ({ id }));
  assert.deepEqual(await hydrate(hits), ["B", "A"]);
  await sql("DELETE FROM live WHERE doc='b'").run();
  assert.deepEqual(await hydrate([]), []);
  console.log(await hydrate(hits));
} finally {
  await mf.dispose();
}
```

Résultat de la vérification

```text
[ 'A' ]
```

B disparaît et seul A subsiste. Ne vous fiez pas à l’ordre de retour de la clause IN : reconstruisez le résultat à partir de l’ordre des candidats. La table publique est remplacée en premier ; cette conception tolère des omissions dans la recherche tant que l’enregistrement de la nouvelle version dans l’index n’est pas terminé. En cas de dépublication, videz également le cache de recherche. Pour un contenu réservé aux membres, séparez-le de la table publique et ajoutez les autorisations d’accès aux conditions SQL.

Article connexe : [Mise en place de la recherche avec Vectorize](/insights/cloudflare-vectorize-implementation-guide/)
