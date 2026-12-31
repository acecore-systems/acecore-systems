---
title: "Planifier la génération d’images avec Cloudflare Queues et Cron : conception pour les cas sans aucun vote après le dernier vote"
description: Nous faisons progresser la génération d’images — qui ne se déclencherait pas après l’échéance avec les seuls votes — grâce à une évaluation périodique et à une file d’attente. Nous testons aussi les doublons en cas de déclenchements simultanés.
date: "2026-12-31T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-ai-contact-chat-cover-v2.webp
tags:
  - Cloudflare Queues
  - Cron
  - Génération d’images
processFigure:
  eyebrow: Schéma de configuration
  title: Parcours de génération depuis l’échéance et les votes
  steps:
    - title: Vote / échéance atteinte
      description: Appeler la même fonction d’évaluation
      icon: i-lucide-inbox
    - title: Registre de génération
      description: "Clé unique : candidat et génération"
      icon: i-lucide-settings
    - title: Consommateur Queue
      description: Terminer si déjà terminé
      icon: i-lucide-check
---

Même si, à chaque vote reçu, vous vérifiez si « 1 semaine s’est écoulée depuis la publication », si le dernier 1 vote arrive au jour 6, personne ne réévaluera ensuite la situation. Pour un traitement dont la condition évolue avec le temps écoulé, un déclenchement par l’horloge est également nécessaire.

Les développeurs qui créent un Worker sélectionnant la cible de génération par vote combinent un déclenchement horaire et l’acquisition d’un droit d’exécution capable de résister aux livraisons dupliquées.

Dernière vérification : le 21/12/2026

## Lorsque le vote et Cron remplissent simultanément les conditions

Prenons un seuil hypothétique de 5 votes, permettant une génération dès 5 votes après 24 heures, ou dès 1 vote après 168 heures. Inclure l’origine du déclenchement dans la clé du job amènerait le vote et Cron à demander séparément deux générations.

Avec Python 3.13, enregistrez le code suivant dans `example.py` et exécutez `python example.py`.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE job(candidate, generation, state, PRIMARY KEY(candidate,generation))")
def schedule(age, votes):
    if not ((age >= 24 and votes >= 5) or (age >= 168 and votes >= 1)):
        return 0
    return db.execute("INSERT OR IGNORE INTO job VALUES('a',2,'ready')").rowcount
print([schedule(h,v) for h,v in [(144,1),(168,0),(168,1),(168,2)]])
def claim():
    return db.execute("""UPDATE job SET state='running'
        WHERE candidate='a' AND generation=2 AND state='ready'""").rowcount
assert [claim(),claim()] == [1,0]
print(db.execute("SELECT * FROM job").fetchall())
```

Résultat de l’exécution

```text
[0, 0, 1, 0]
[('a', 2, 'running')]
```

Le simple avancement de l’horloge ne suffit pas si le nombre de votes valides est nul. Avec 1 vote, 1 élément est enregistré, et la tentative numéro 2 pour la même génération en enregistre 0. Lors du passage en production, la génération et la publication de 44 images ont été vérifiées, sans aucune génération en double produite par ce traitement.

Pour vérifier les spécifications, utilisez [les garanties de livraison de Cloudflare Queues](https://developers.cloudflare.com/queues/reference/delivery-guarantees/).

## Combler le vide après l’envoi dans la file d’attente

Un arrêt peut également survenir entre l’enregistrement dans le registre et l’envoi dans la file. Prévoyez de récupérer périodiquement les lignes non envoyées et de transmettre à Queue le candidat et la génération. Les livraisons dupliquées sont absorbées par une mise à jour conditionnelle côté destinataire.

Dans l’exemple, si le processus s’arrête alors qu’il est toujours en running, il ne peut pas reprendre. En production, enregistrez également l’heure de début du traitement et l’ID de demande externe, puis interrogez la destination de génération après un certain délai. Cela permet d’éviter d’émettre une nouvelle demande facturable alors que l’image est déjà terminée.

Consultez également [les nouvelles tentatives de Cloudflare Queues](https://developers.cloudflare.com/queues/configuration/batching-retries/).

## Créer un cas où le Worker s’arrête avant l’enregistrement du succès de l’envoi

Dans Wrangler, attribuez à la base D1 un binding nommé JOBS en tant que producteur Queues, et enregistrez un consommateur pour la même file. Pour triggers.crons, définissez par exemple ["*/5 * * * *"]. Le tableau ci-dessous sert de substitut à la file, et due représente le délai en secondes jusqu’à 7 jours après la publication.

Vous pouvez vérifier les spécifications des fonctionnalités utilisées dans [la configuration des Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/) et [l’envoi et la réception via Queues](https://developers.cloudflare.com/queues/get-started/).

Dans un dossier vide, exécutez successivement `npm init -y` et `npm install --save-exact miniflare@4.20260722.0`. Avec Node.js 24, enregistrez le code suivant dans `lab.mjs` et lancez l’environnement local avec `node lab.mjs`. Aucun déploiement sur Cloudflare n’est nécessaire.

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
    "CREATE TABLE job(id TEXT,gen INTEGER,due INTEGER,state TEXT,PRIMARY KEY(id,gen))",
  ).run();
  await sql("INSERT INTO job VALUES('A',2,10,'ready')").run();
  const queue = [];
  async function scan(now, send, crash = false) {
    const { results } = await sql(
      "SELECT id,gen FROM job WHERE due<=? AND state='ready' LIMIT 20",
    )
      .bind(now)
      .all();
    for (const j of results) {
      await send(j);
      if (crash) return;
      await sql(
        "UPDATE job SET state='queued' WHERE id=? AND gen=? AND state='ready'",
      )
        .bind(j.id, j.gen)
        .run();
    }
  }
  async function claim(j) {
    const r = await sql(
      "UPDATE job SET state='running' WHERE id=? AND gen=? AND state IN ('ready','queued')",
    )
      .bind(j.id, j.gen)
      .run();
    return r.meta.changes;
  }
  const send = (j) => queue.push(j);
  await scan(9, send);
  assert.equal(queue.length, 0);
  await scan(10, send, true);
  await scan(11, send);
  const wins = await Promise.all(queue.map(claim));
  assert.equal(
    wins.reduce((a, b) => a + b),
    1,
  );
  console.log("messages", queue.length, "claims", wins.filter(Boolean).length);
} finally {
  await mf.dispose();
}
```

Résultats de la vérification

```text
messages 2 claims 1
```

Ces 2 éléments sont des messages simulés placés dans un tableau. Avec `Promise.all`, nous avons lancé en parallèle le traitement de récupération de 2 éléments, et 1 élément a réussi la mise à jour conditionnelle. Nous n’avons pas mesuré l’ordre de livraison réel de Queues ni le délai avant redélivraison. À titre d’essai, si l’argument numéro 3 de `scan(10, send, true)` est défini sur `false`, l’enregistrement d’envoi reste en place et aucun renvoi n’a lieu lors du prochain passage.

Depuis scheduled, appelez scan(Math.floor(event.scheduledTime/1000), j => env.JOBS.send(j)). Dans queue, effectuez le claim pour chaque message.body, et seul le traitement ayant modifié 1 ligne passe à la génération. Même si un message est livré en premier, il peut être récupéré depuis l’état ready et ne sera pas ramené en arrière par une mise à jour queued ultérieure. Lors d’un changement de génération, annulez les lignes en attente de l’ancienne génération. Transmettez le même id et le même gen à la demande de génération, et si la réponse est inconnue, laissez celle-ci en attente de vérification.
