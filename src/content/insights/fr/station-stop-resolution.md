---
title: Jusqu’où normaliser les noms de gare pour éviter de proposer des arrêts de bus éloignés quand on cherche Funabashi ?
description: À partir d'un exemple où des arrêts de bus portant le même nom qu'une gare se mêlent à une recherche d'itinéraire, nous présentons un traitement JavaScript qui filtre les candidats en tenant compte de la largeur des caractères, du nom de la ligne et du type de transport.
date: "2027-01-01T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-seo-and-structured-data-cover-v2.webp
tags:
  - Recherche d'itinéraire
  - Unicode
  - JavaScript
processFigure:
  eyebrow: Schéma du processus
  title: Sélection de la gare à partir du terme de recherche
  steps:
    - title: Champ de recherche
      description: Normaliser les espaces et la largeur des caractères
      icon: i-lucide-inbox
    - title: Filtrage des candidats
      description: Vérifier la concordance entre type de transport et nom
      icon: i-lucide-settings
    - title: Groupe de gares
      description: Sélection si unique, présentation si plusieurs
      icon: i-lucide-check
---

En cherchant « JR Funabashi-eki », on obtenait aussi un arrêt de bus nommé « Funabashi » dans une autre région. Supprimer le suffixe « eki » (gare) avant la recherche fait perdre un indice essentiel. La personne cherche à prendre le train.

La personne qui implémente la sélection des candidats de noms de gare crée un traitement qui classe les résultats par proximité avec la position actuelle, tout en conservant les gares homonymes.

Date de vérification : 2026-12-21

## Déterminer les informations à conserver avant la normalisation

Le tableau ci-dessous est un index fictif. Les enregistrements par ligne d'une même gare sont regroupés au moyen d'un ID de groupe. En revanche, les gares homonymes situées dans d'autres régions conservent des ID distincts. Ceci n'est qu'un exemple simplifié qui ne traite que du préfixe JR.

Voici un exemple d'exécution sous Node.js 24. Enregistrez le code suivant dans `example.mjs`, puis exécutez `node example.mjs`.

```javascript
import assert from "node:assert/strict";
const rows = [
  ["船橋", "rail", "R1", "JR"],
  ["船橋", "rail", "R1", "私鉄"],
  ["船橋", "bus", "B1", "市内"],
  ["船橋", "bus", "B2", "郊外"],
  ["中央", "rail", "R2", "JR"],
  ["中央", "rail", "R3", "JR"],
];
function search(raw) {
  let q = raw.normalize("NFKC").replace(/\s+/gu, "");
  const jr = q.startsWith("JR");
  const rail = jr || q.endsWith("駅");
  q = q.replace(/^JR/u, "").replace(/駅$/u, "");
  const hits = rows.filter(
    ([name, kind, id, op]) =>
      name === q && (!rail || kind === "rail") && (!jr || op === "JR"),
  );
  return [...new Set(hits.map((r) => r[2]))];
}
assert.deepEqual(search("ＪＲ　船橋駅"), ["R1"]);
for (const q of ["船橋", "船橋駅", "中央駅"])
  console.log(q, search(q).join(","));
```

Résultat de l'exécution

```text
船橋 R1,B1,B2
船橋駅 R1
中央駅 R2,R3
```

« Funabashi » donne 3 résultats, « Funabashi-eki » en donne 1 et « Chūō-eki » correspond à 2 gares même si l’on limite la recherche au train. Si plusieurs possibilités subsistent, indiquez la région et la ligne. Conservez la requête initiale pour que la personne puisse modifier son choix sans la ressaisir.

Pour vérifier la spécification, utilisez [la normalisation des chaînes JavaScript](https://developer.mozilla.org/ja/docs/Web/JavaScript/Reference/Global_Objects/String/normalize).

## Exemples faciles à manquer dans les données réelles

En pratique, 2 arrêts de bus éloignés portant le même nom compliquaient l’identification de la gare. Dans les données réelles, le nom de certains arrêts se termine lui aussi par « eki ». Cherchez d’abord une correspondance exacte avec le nom officiel et permettez de choisir le type de transport à l’écran.

NFKC convertit d'autres éléments que la seule largeur des caractères. Sans écraser les données sources, séparez la colonne de recherche et appliquez les mêmes règles à la saisie et à l'index. Il est également important de ne pas fonder la création des groupes de gares sur la seule correspondance des noms.

Consultez aussi [la normalisation Unicode en Python](https://docs.python.org/ja/3/library/unicodedata.html).

## Utiliser la position actuelle uniquement pour réordonner les candidats

Utilisez les candidats filtrés selon le nom et le type de transport. L'ID de groupe provient de la table d'équivalence entre les gares reliées par une correspondance. Les coordonnées sont des valeurs fictives fournies à titre d'exemple ; la latitude et la longitude sont transmises en degrés.

[La suppression des doublons avec Set](https://developer.mozilla.org/ja/docs/Web/JavaScript/Reference/Global_Objects/Set) permet de vérifier la spécification des fonctionnalités utilisées.

Sous Node.js 24, enregistrez le code suivant dans `lab.mjs`, puis exécutez `node lab.mjs`.

```javascript
import assert from "node:assert/strict";
const rows = [
  { group: "R2", stop: "a", lat: 35.01, lon: 140 },
  { group: "R2", stop: "b", lat: 35.02, lon: 140 },
  { group: "R3", stop: "c", lat: 35.3, lon: 140 },
];
function rank(hits, origin) {
  const groups = new Map();
  for (const h of hits) {
    const k = Math.PI / 180;
    const d = origin
      ? 6371000 *
        k *
        Math.hypot(
          h.lat - origin.lat,
          (h.lon - origin.lon) * Math.cos(origin.lat * k),
        )
      : null;
    const old = groups.get(h.group);
    if (!old || d < old.d) groups.set(h.group, { ...h, d });
  }
  return [...groups.values()].sort(
    (a, b) => a.d - b.d || a.group.localeCompare(b.group),
  );
}
const near = rank(rows, { lat: 35.29, lon: 140 });
assert.deepEqual(
  near.map((x) => x.group),
  ["R3", "R2"],
);
assert.equal(rank(rows, null).length, 2);
console.log(near.map((x) => [x.stop, Math.round(x.d)]));
```

Résultat de la vérification

```text
[ [ 'c', 1112 ], [ 'b', 30023 ] ]
```

Même si vous placez en tête R3 parce qu'il est le plus proche, R2 reste dans la liste. Pour R2, la distance affichée utilise le quai b le plus proche. Il s'agit d'une distance directe approximative destinée aux courtes distances ; elle n'indique pas le temps de marche à pied. Sans informations de localisation, nous n'affichons pas de distance et nous aidons l'utilisateur à choisir en indiquant le nom de la ligne et la municipalité. L'identifiant transmis après la sélection n'est pas la chaîne affichée, mais l'ID de la table de correspondance.
