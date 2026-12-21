---
title: "Traiter l’audio des réunions Discord : enregistrement, transcription et vérifications à l’arrêt"
description: "Comment concevoir séparément le traitement, de la réception audio à la transcription, et les vérifications du consentement, de la conservation et de l’achèvement à l’arrêt."
date: "2026-11-17T12:00:00+09:00"
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
image: /images/insights/covers/nextcloud-talk-operations-notifications-cover-v1.webp
tags: ["Discord", "Audio", "Exploitation"]
processFigure:
  title: "Décisions"
  steps:
    - title: "Entrée"
      description: "lines"
      icon: i-lucide-inbox
    - title: "Contrôle"
      description: "Décisions"
      icon: i-lucide-settings
    - title: "Résultat"
      description: "review / ok"
      icon: i-lucide-check
articleKind: implementation
---

Dans un système qui produit des comptes rendus à partir de l’audio des réunions, il faut concevoir non seulement la réception, mais aussi les informations fournies aux participants, la destination des données audio et les traitements restant à effectuer à l’arrêt. Sans publier de conversation ni d’enregistrement réel, nous présentons les limites du traitement vérifié.

<figure class="article-diagram" data-layout="flow" data-tone="blue" data-count="3" aria-labelledby="diagram-discord-audio-processing-boundaries">
  <figcaption><strong id="diagram-discord-audio-processing-boundaries">Traiter l’audio des réunions Discord : enregistrement, transcription et vérifications à l’arrêt</strong><span>Comment concevoir séparément le traitement, de la réception audio à la transcription, et les vérifications du consentement, de la conservation et de l’achèvement à l’arrêt.</span></figcaption>
  <ol class="article-diagram__nodes">
    <li><strong>Avant de rejoindre la réunion</strong><span>Expliquer l’enregistrement, la destination des données et leur conservation.</span></li>
    <li><strong>Réception et découpage</strong><span>Découper l’audio et suivre le nombre de segments en cours de traitement.</span></li>
    <li><strong>Arrêt</strong><span>Fermer la réception et attendre les segments en cours de traitement.</span></li>
  </ol>
</figure>

## Concevoir séparément l’enregistrement et la transcription

Avant de commencer, informez les participants de l’enregistrement éventuel, de la destination des données, de leur durée de conservation et de leur finalité, et définissez les modalités pour les personnes qui ne souhaitent pas participer ou être enregistrées. Une notification compréhensible est également nécessaire pour les personnes qui rejoignent la réunion en cours de route ou lors d’une reprise. L’audio et les transcriptions pouvant contenir des données personnelles, définissez à l’avance les droits d’accès, les méthodes de suppression et les informations à conserver dans les journaux.

Sur le plan technique, la connexion, la réception audio, le découpage en segments, la transcription et la création du compte rendu sont des étapes distinctes. Vérifiez les prérequis de connexion dans la [documentation de Discord sur les connexions vocales](https://docs.discord.com/developers/topics/voice-connections), ainsi que les conditions de la bibliothèque et du fournisseur effectivement utilisés.

## Libérer les tâches terminées et attendre à l’arrêt

Dans la version Rust de notre bot de réunion interne, l’audio est découpé environ toutes les 15 secondes ou lors d’un silence, et le nombre de transcriptions simultanées est limité. Conserver les tâches terminées jusqu’à l’arrêt faisait apparaître celles-ci parmi les traitements en attente ; nous avons donc modifié le suivi pour ne conserver que les tâches en cours d’exécution. À l’arrêt, l’audio déjà reçu est pris en charge, la réception de nouveaux segments est fermée, puis le système attend les segments en cours de traitement.

Le test de régression a confirmé que le nombre de tâches suivies revenait à zéro après le traitement consécutif de 16 segments, et que le système enregistrait le dernier segment en cours de traitement avant de s’arrêter. Il s’agit d’un test du mécanisme de contrôle : il ne démontre ni l’évolution de la mémoire lors de longues réunions en production, ni la qualité audio de tous les participants.

## Comparer la fin de la transcription et celle du compte rendu

Pour une réunion d’environ 81 minutes examinée en décembre 2026, les traces allaient jusqu’à 8 secondes de la fin. L’extraction des décisions s’arrêtait à 774 éléments sur 1 490. La durée de connexion et la dernière sauvegarde ne révélaient pas cette lacune.

Le texte dépassait la longueur admise. Nous avons condensé les répétitions et relié les décisions aux interventions. Lors du déploiement, il restait à vérifier la dernière décision d’une autre réunion longue.

Simulez une discussion proposant mercredi puis retenant vendredi en fin de séance. Le compte rendu doit indiquer vendredi et citer cette dernière intervention.

## Commencer les tests avec de l’audio synthétique

À l’aide de courts extraits audio fictifs, testez les silences, les prises de parole continues, la saturation des capacités de traitement et les segments précédant immédiatement l’arrêt. Vérifiez séparément jusqu’où la réception, la conversion, l’envoi et l’enregistrement ont été effectués, puis définissez les méthodes de nouvelle tentative et de suppression en cas d’échec. Ne déployez le système dans des réunions réelles qu’après avoir informé les participants, obtenu leur consentement et vérifié les autorisations et la durée de conservation. Date de vérification : 17/11/2026.

## Décisions — Test local

Dans un dossier vide, enregistrez le code sous `check.mjs` et lancez `node check.mjs`. Node.js 24.24.0 suffit.

```js
const lines = [
  [1, "水曜"],
  [8, "保留"],
  [12, "金曜"],
];
const [id, day] = lines.at(-1);
for (const [ref, value] of [
  [1, "水曜"],
  [1, "金曜"],
  [12, "金曜"],
]) {
  console.log(ref, value, ref === id && value === day ? "ok" : "review");
}
```

**Sortie vérifiée (2026-12-21)**

```text
1 水曜 review
1 金曜 review
12 金曜 ok
```

Même avec le bon jour, refusez une justification fondée sur la proposition initiale. Faites annoter la décision finale par une personne.
