---
title: "Empêcher l’IA de promettre ce qu’elle ne peut pas tenir"
description: "Éviter les promesses d’actions impossibles : contexte, fréquentation mesurée, fraîcheur et échecs, annonces cohérentes avec la personnalité, textes similaires et contrôles avant envoi."
date: "2026-10-06T01:10:00+09:00"
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
image: /images/insights/covers/ai-reply-capability-guardrails-cover-v1.webp
tags: ["AI", "Security", "Web"]
callout:
  type: note
  title: "Cas généralisé ; aucune conversation précise n’est publiée"
  text: "Ce cas couvre des changements de politique et de classification, des contrôles avant envoi, des tests, une mise en production et une observation opérationnelle limitée. Il ne contient ni publications ni comptes d’autres personnes et ne démontre pas qu’on peut empêcher toute formulation de promesse erronée."
processFigure:
  title: "Justificatifs"
  steps:
    - title: "Entrée"
      description: "action + receipt"
      icon: i-lucide-inbox
    - title: "Contrôle"
      description: "Justificatifs"
      icon: i-lucide-settings
    - title: "Résultat"
      description: "notify review"
      icon: i-lucide-check
articleKind: implementation
---

> Mise à jour de novembre 2026 : la demande explicite de l’auteur et l’approbation du texte proposé sont distinctes. Vérifiez état et doublons avant l’envoi ; en cas de résultat incertain, rapprochez les faits sans renvoi automatique. L’approbation ne prouve pas la publication.

Pour l’orientation ou le support, distinguez l’explication d’informations publiques, le transfert à une personne et la réservation effective. [OWASP: Excessive Agency](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/) aide à définir actions autorisées et approbation. La suite traite des limites des réponses, sans procédure d’envoi automatisé propre à une plateforme.

Même une réponse d’information formulée naturellement ne doit pas promettre qu’un membre de l’équipe prendra contact plus tard ou participera à une heure donnée sans preuve que cette action peut être réalisée. Ce récit généralisé d’un flux interne de réponses ne révèle ni plateforme ni conversation.

## Définir ce que l’assistant peut expliquer et ce qu’il peut faire

Expliquer des informations publiques, confirmer les souhaits d’une personne, et réellement la contacter ou participer sont des capacités différentes. Indiquez le rôle de l’assistant dans ses instructions et appliquez-le aux premières réponses, aux suivis et aux contrôles avant envoi. Un réglage qui augmente l’effort de raisonnement ne donne pas le droit d’agir et ne révèle pas l’agenda d’un membre de l’équipe.

## Utiliser l’état de la conversation, pas seulement les mots-clés

Transmettez la publication d’origine, les échanges récents effectivement confirmés, l’existence d’une réponse déjà fournie, les questions encore en attente et la clôture éventuelle de la conversation. Ne classez pas quelqu’un comme intéressé par une participation sur la seule correspondance d’un mot s’il a exprimé une autre préférence. Une promesse erronée rédigée par une IA précédente ne prouve pas non plus que quelqu’un prévoit d’agir.

## Vérifier qui parle et ce que signifie le message avant l’envoi

« Un membre de l’équipe vous contactera plus tard » est une promesse de la personne censée agir. Une citation de l’autre personne et une indication générale sur un événement ont un autre sens. Au lieu d’interdire partout une suite de caractères, vérifiez le rôle, l’état de la conversation et les preuves de l’action. Suspendez une réponse ambiguë et transmettez-la à une personne si nécessaire. Il faut également empêcher la génération de continuer comme si les sources avaient été consultées lorsque la récupération échoue ou renvoie une réponse invalide. Cette condition d’arrêt côté récupération a été confirmée uniquement dans le code modifié et lors de la revue du PR ; son fonctionnement en production n’a pas été confirmé.

## Ne pas confondre des formulations semblables ou des demandes différentes

Distinguez une publication qui cherche des participants du message d’une personne qui souhaite participer. Des formulations proches ne rendent pas équivalents les produits, les éditions ou les conditions d’utilisation ; ne mélangez pas les indications de différents environnements. Vérifiez aussi avant envoi les remerciements sans fondement et les réponses qui considèrent la personne comme déjà acceptée. Même en donnant la priorité aux réponses, utilisez des attentes limitées en cas de limitation de débit et évitez les doublons. N’enregistrez pas une attente ou une réponse omise comme un envoi réussi.

## Répondre en recopiant la consigne

Sur Discord, nous demandions de répondre « `承認` » pour autoriser la publication. Copier les guillemets déclenchait parfois une nouvelle demande. Nous acceptons désormais cette réponse et indiquons le résultat à son auteur.

Essayez `承認`, `「承認」` et `承認しません` (je refuse). Chercher seulement les deux premiers caractères ferait accepter un refus. Même si la personne et le fil sont corrects, vérifiez la version approuvée si le texte a changé.

## Réexaminer les anciens brouillons selon les conditions actuelles

Un brouillon validé à sa création peut devenir obsolète si la conversation ou la politique change. Vérifiez-le à nouveau selon l’état le plus récent juste avant l’envoi et ne transmettez pas les brouillons de conversations closes. Enregistrez séparément l’envoi omis et la clôture, sans les confondre avec un envoi réussi. Il est aussi possible de ne pas répondre lorsqu’une question inutile ne ferait que prolonger l’échange.

## Utiliser les mesures et l’heure d’observation

Les annonces séparent humains en vocal public et total de joueurs simultanés des serveurs Minecraft surveillés. Un indicateur doit atteindre 15 personnes, sans additionner les deux. Toutes les sources Minecraft doivent dater de moins de 30 secondes et le vocal de 120 secondes. Si un seul indicateur est disponible et satisfait la condition, ne décrire que celui-ci.

Une donnée absente ou périmée n’est pas zéro. Réarmer seulement quand les deux sont disponibles et sous le seuil. Ne pas répéter pendant le même pic et attendre au moins 3 heures après l’essai d’envoi précédent. Le sondage de fréquentation seul n’appelle pas l’IA.

## Conserver la personnalité et ignorer les annonces presque identiques

Chaque annonce utilise personnalité et ton partagés ainsi que les 20 dernières annonces, avec une ligne distincte de fréquentation. Le modèle ne fournit ni nombres ni heures : insérer des mesures reprises après génération. Si seuls les nombres changent, régénérer une fois puis ignorer si la similitude reste. Échec, besoin de revue humaine ou changement d’indicateur qualifiant bloquent la publication sans modèle fixe de secours.

Un texte validé ne suffit pas. Revérifier compte, session, restrictions, exclusion mutuelle et fraîcheur avant le clic. Ne pas renvoyer automatiquement un résultat incertain ; le succès exige auteur, texte intégral et heure concordants sur la publication. Implémentation, tests, réglages et contrôles opérationnels limités sont terminés ; un envoi réel réussi après franchissement du seuil reste hors preuve. Vérifié le 14 octobre 2026.

<figure class="article-diagram" data-layout="branches" data-tone="violet" data-count="3" aria-labelledby="diagram-ai-reply-capability-guardrails">
  <figcaption>
    <strong id="diagram-ai-reply-capability-guardrails">Vérifier preuves, fraîcheur et autorisation</strong>
    <span>Un texte naturel n’autorise pas à publier. Absence n’est pas zéro ; contrôler avant l’envoi.</span>
  </figcaption>
  <ol class="article-diagram__nodes">
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">1</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 3h10l4 4v14H5z"/><path d="M15 3v5h5M8 12h8M8 16h6"/></svg></span>
      <strong>Lire contexte et mesures</strong>
      <span>Contrôler locuteur, demande, fréquentation et heure.</span>
    </li>
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">2</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5M8 10l2 2 3-4"/></svg></span>
      <strong>Générer et vérifier avec preuves</strong>
      <span>Comparer capacité, personnalité, similitude et conditions.</span>
    </li>
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">3</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg></span>
      <strong>Envoi autorisé ou attente</strong>
      <span>Vérifier session, fraîcheur et exclusion ; ne pas renvoyer l’incertain.</span>
    </li>
  </ol>
</figure>

## Ce qui a été vérifié et ce qui reste à démontrer

La classification et les contrôles avant envoi ont été révisés, des tests de régression ont été exécutés, les brouillons générés ont été examinés et une observation opérationnelle limitée a suivi la mise en production. Cela ne démontre pas la sécurité pour toutes les conversations, reformulations ou évolutions du modèle. Un envoi externe exige aussi une autorisation et une approbation opérationnelles, en plus des contrôles de contenu. La condition d’arrêt de récupération décrite plus haut a été revue dans le code et dans un PR ; son fonctionnement en production reste à vérifier.

Pour les limites des entrées de recherche, consultez [Synchroniser en sécurité le HTML public avec Vectorize](/fr/insights/cloudflare-vectorize-safe-implementation/) ; pour le rendu, consultez [Afficher en sécurité les liens Markdown des réponses de chat IA](/fr/insights/ai-chat-markdown-link-safety/).

## Justificatifs — Test local

Dans un dossier vide, enregistrez le code sous `check.mjs` et lancez `node check.mjs`. Node.js 24.24.0 suffit.

```js
const allowed = new Set(["notify"]);
for (const [action, receipt] of [
  ["notify", "N1"],
  ["notify", ""],
  ["refund", "R1"],
]) {
  console.log(action, allowed.has(action) && receipt ? "review" : "hold");
}
```

**Sortie vérifiée (2026-12-21)**

```text
notify review
notify hold
refund hold
```

Exigez un reçu du service exécutant. Sans autorisation, bloquez même avec reçu. review impose une vérification humaine avant envoi.
