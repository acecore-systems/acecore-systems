---
title: "Améliorations pratiques de l’accessibilité d’un site Astro"
description: "Priorisez l’accessibilité Astro à partir d’une tâche réelle, comme un formulaire de contact."
date: 2026-03-25T12:00
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
tags: ["Technologie", "Astro", "Accessibilité"]
image: "/images/insights/covers/astro-accessibility-guide-cover-v2.webp"
callout:
  type: info
  title: "L'accessibilité est une amélioration de l'UX pour tous"
  text: "L'accessibilité ne concerne pas uniquement les personnes en situation de handicap. La navigation au clavier, le contraste et l'affichage du focus contribuent directement à l'ergonomie pour tous les utilisateurs. C'est un investissement qui améliore la qualité globale du site."
processFigure:
  title: Démarche d'amélioration de l'accessibilité
  steps:
    - title: Audit automatisé
      description: Identification automatique des problèmes détectables avec axe DevTools et Lighthouse.
      icon: i-lucide-scan
    - title: Audit manuel
      description: Test réel avec la navigation au clavier et un lecteur d'écran.
      icon: i-lucide-hand
    - title: Corrections
      description: Ajout d'attributs aria, correction des contrastes, ajout de styles de focus.
      icon: i-lucide-wrench
    - title: Revérification
      description: Confirmation d'un score de 100 pour l'accessibilité PageSpeed.
      icon: i-lucide-check-circle
checklist:
  title: Améliorations de l’accessibilité réalisées à l’époque
  items:
    - text: Le ratio de contraste du texte est supérieur à 4.5:1 (3:1 pour les grands textes)
      checked: true
    - text: Tous les éléments interactifs ont un style focus-visible
      checked: true
    - text: Les icônes décoratives ont l'attribut aria-hidden="true"
      checked: true
    - text: Les liens externes comportent une notification pour les lecteurs d'écran
      checked: true
    - text: Les formulaires ont une validation en ligne avec aria-invalid
      checked: true
    - text: Les images ont des attributs width/height (prévention du CLS)
      checked: true
    - text: Les éléments de liste ont role="list" (correctif pour list-style:none)
      checked: true
faq:
  title: Questions fréquentes
  items:
    - question: Quelle est la différence entre axe DevTools et Lighthouse ?
      answer: "Lighthouse est un outil d'audit global incluant la performance et le SEO, ne vérifiant qu'une partie des critères d'accessibilité. axe DevTools est spécialisé dans l'accessibilité et effectue des vérifications plus détaillées avec davantage de règles. Il est recommandé d'utiliser les deux."
    - question: Faut-il ajouter des attributs aria à tous les éléments ?
      answer: "Non. Si la sémantique HTML est correcte, aria n'est pas nécessaire. Les attributs aria servent à compléter les informations que le HTML seul ne peut pas transmettre. Un usage excessif rend la lecture par les lecteurs d'écran trop verbeuse."
    - question: Un score de 100 en accessibilité PageSpeed signifie-t-il une conformité WCAG ?
      answer: "Un score de 100 ne garantit pas une conformité WCAG complète. Lighthouse a un nombre limité de critères vérifiés, et certains critères ne peuvent être vérifiés que manuellement (ordre logique de lecture, pertinence du texte alternatif, etc.). Les tests automatisés et manuels sont tous deux nécessaires."
articleKind: implementation
---

Priorisez l’accessibilité Astro à partir d’une tâche réelle, comme un formulaire de contact. Au clavier, saisissez, corrigez les erreurs et terminez, en confrontant libellés et notifications à [W3C WAI: Forms Tutorial](https://www.w3.org/WAI/tutorials/forms/). Vérifiez l’achèvement de la tâche séparément des scores automatiques.

**Mise à jour du 26 septembre 2026 :** Le code et le score PageSpeed Accessibility de 100 ci-dessous décrivent le site Astro + UnoCSS de mars 2026. Le site de l’entreprise déclare désormais Tailwind CSS 4.3.3. Ces vérifications partielles et ce score automatisé ne démontrent pas la conformité WCAG AA de tout le site. L’évaluation doit définir les pages et parcours complets concernés, puis examiner tous les critères A et AA par des tests automatiques et humains ([exigences du W3C](https://www.w3.org/WAI/WCAG22/Understanding/conformance)).

## Introduction

L'« accessibilité » est souvent un sujet qu'on repousse à plus tard. Pourtant, en y travaillant concrètement, on réalise que l'amélioration du contraste, de la navigation au clavier et de l'affichage du focus contribue directement à l'ergonomie pour tous les utilisateurs.

Cet article présente les améliorations réalisées pour atteindre un score PageSpeed Accessibility de 100 sur un site Astro + UnoCSS, classées par catégorie.

---

## aria-hidden pour les icônes décoratives

Les icônes Iconify d'UnoCSS (`i-lucide-*`) sont souvent utilisées comme éléments décoratifs visuels, mais les lecteurs d'écran les annoncent comme « image » ou « image inconnue », ce qui crée de la confusion.

### Solution

Ajoutez `aria-hidden="true"` aux icônes purement décoratives.

```html
<span class="i-lucide-mail" aria-hidden="true"></span> Contact
```

Cette correction a été appliquée à plus de 30 icônes sur l'ensemble du site. Attention aux icônes dans les composants comme StatBar, Callout, ServiceCard et ProcessFigure, souvent oubliées.

---

## Notification pour lecteur d'écran sur les liens externes

Les liens ouverts avec `target="_blank"` sont visuellement identifiables comme ouvrant un nouvel onglet, mais cette information n'est pas transmise aux utilisateurs de lecteurs d'écran.

### Solution

Ajoutez un texte supplémentaire visuellement masqué aux liens externes.

```html
<a href="https://example.com" target="_blank" rel="noopener noreferrer">
  Example
  <span class="sr-only">(s'ouvre dans un nouvel onglet)</span>
</a>
```

Le plugin `rehype-external-links` permet d'ajouter automatiquement `target="_blank"` et `rel` aux liens externes dans le Markdown. Le texte de notification pour les lecteurs d'écran est ajouté côté template.

---

## Assurer un contraste suffisant

L'insuffisance de contraste est le problème le plus fréquemment signalé par PageSpeed Insights.

### Problèmes courants

Avec la palette de couleurs d'UnoCSS, `text-slate-400` sur fond blanc donne un ratio de contraste d'environ 3:1, ne satisfaisant pas le critère WCAG AA de 4.5:1.

### Solution

Passer de `text-slate-400` à `text-slate-500` (ratio de contraste de 4.6:1) permet de satisfaire le critère. Ce changement est particulièrement fréquent pour les textes auxiliaires comme les dates et les légendes — vérifiez l'ensemble du site.

---

## Styles focus-visible

Pour les utilisateurs naviguant au clavier, l'indicateur de focus est le seul repère visuel de leur position actuelle. Le WCAG 2.4.7 exige l'affichage du focus.

### Implémentation avec UnoCSS

Définissez un style de focus commun pour les boutons et les liens. La fonctionnalité de raccourcis d'UnoCSS permet de l'appliquer globalement à partir d'une seule définition.

```typescript
shortcuts: {
  'ac-btn': '... focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:outline-none',
}
```

`focus-visible` est une pseudo-classe qui n'affiche l'anneau que lors de la navigation au clavier, pas lors d'un clic souris. L'UX est meilleure qu'avec `focus`.

### Éléments souvent oubliés

- Boutons de copie
- Bouton de retour en haut
- Bouton de fermeture des annonces ancrées
- Bouton de fermeture des modales

---

## Soulignement des liens en ligne

PageSpeed peut signaler que « les liens ne sont identifiables que par la couleur ». Les utilisateurs ayant des troubles de la vision des couleurs ne peuvent pas distinguer les liens.

### Solution

Affichez le soulignement en permanence au lieu de ne l'afficher qu'au survol. L'unification via les raccourcis UnoCSS est recommandée.

```typescript
shortcuts: {
  'ac-link': 'underline decoration-brand-300 underline-offset-2 hover:decoration-brand-500 transition-colors',
}
```

---

## Où revient le focus après la recherche ?

Sur ce site, fermer la recherche ouverte depuis le menu repliable rend le focus au menu. Le bouton de recherche peut alors être masqué.

Sans souris, ouvrez le menu puis la recherche, fermez-la et appuyez sur Tab. Voyez-vous le focus et passez-vous facilement à la suite ? Testez les largeurs de part et d’autre du seuil de repli et les langues aux libellés plus longs.

## Accessibilité des formulaires

L'accessibilité est particulièrement importante dans les contextes de saisie utilisateur, comme les formulaires de contact.

### Validation en ligne

Affichez immédiatement les messages d'erreur sur les événements `blur` / `input`, en les associant aux attributs aria suivants :

- `aria-invalid="true"` — signale que la saisie est invalide
- `aria-describedby` — référence l'ID du message d'erreur

```html
<input type="email" aria-invalid="true" aria-describedby="email-error" />
<p id="email-error" role="alert">Veuillez saisir une adresse e-mail valide</p>
```

### Indication des champs obligatoires

Le marqueur visuel `*` seul est insuffisant. Ajoutez un texte complémentaire pour les lecteurs d'écran.

```html
<span aria-hidden="true">*</span> <span class="sr-only">(obligatoire)</span>
```

<figure class="article-diagram" data-layout="layers" data-tone="violet" data-count="3" aria-labelledby="diagram-astro-accessibility-guide">
  <figcaption>
    <strong id="diagram-astro-accessibility-guide">Relier les libellés, l’opération et les annonces du formulaire</strong>
    <span>Schéma conceptuel fondé sur les exemples de mars 2026 ; les contrôles automatisés ne prouvent pas une conformité globale aux WCAG.</span>
  </figcaption>
  <ol class="article-diagram__nodes">
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">1</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M4 5h16 M4 10h16 M4 15h10 M4 20h7"/>
        </svg>
      </span>
      <strong>Champ et libellé</strong>
      <span>Associer un libellé visible à chaque champ et signaler l’obligation autrement que par un astérisque.</span>
    </li>
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">2</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M3 6h18v12H3z M6 9h.01 M9 9h.01 M12 9h.01 M15 9h.01 M18 9h.01 M6 13h.01 M9 13h.01 M12 13h.01 M15 13h.01 M8 16h8"/>
        </svg>
      </span>
      <strong>Focus au clavier</strong>
      <span>Utiliser focus-visible pour repérer le champ actif et vérifier l’accès ainsi que la saisie au clavier.</span>
    </li>
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">3</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M4 5h16v12H9l-5 4z M8 9h8 M8 13h5"/>
        </svg>
      </span>
      <strong>Erreur associée et annonce</strong>
      <span>aria-invalid et aria-describedby relient champ et message ; role=alert annonce les changements. Ajouter une vérification manuelle.</span>
    </li>
  </ol>
</figure>

---

## Attribut role des éléments figure

Définir `role="img"` sur les éléments `<figure>` masque les éléments enfants pour les lecteurs d'écran. Pour les composants contenant des icônes et du texte descriptif (InsightGrid, ProcessFigure, Timeline), changez pour `role="group"` afin de garder le contenu interne accessible.

---

## Attribut role des éléments de liste

Lorsque `list-style: none` est défini en CSS, un bug connu de VoiceOver dans Safari fait que les listes ne sont plus reconnues comme telles.

Ajoutez `role="list"` aux éléments `<ol>` / `<ul>` du fil d'Ariane, de la barre latérale et du pied de page. Vérifiez toutes les listes dont l'apparence a été personnalisée.

---

## Autres améliorations

### Attributs width/height des images

Les images sans `width` et `height` explicites causent un décalage de mise en page (CLS — Cumulative Layout Shift) lors du chargement. Spécifiez les dimensions pour toutes les images, y compris les avatars (32×32, 48×48, 64×64px) et les miniatures YouTube (480×360px).

### aria-live pour le slider Hero

Les sliders à défilement automatique ne transmettent pas les changements aux utilisateurs de lecteurs d'écran. Prévoyez une zone `aria-live="polite"` et notifiez par texte : « Diapositive 1 / 4 : ○○ ».

### aria-labelledby pour les dialog

Référencez l'ID de l'élément titre via `aria-labelledby` sur les éléments `<dialog>` pour que les lecteurs d'écran puissent annoncer l'objet de la modale.

### aria-current pour la pagination

Définissez `aria-current="page"` sur le numéro de page actuel pour indiquer aux lecteurs d'écran qu'il s'agit de la page en cours.

### Mise à jour de l'aria-label du bouton de copie

Lors de la copie réussie dans le presse-papiers, mettez dynamiquement à jour l'`aria-label` en « Copié » pour notifier le changement d'état aux lecteurs d'écran.

---

## Étiquettes — Test local

Dans un dossier vide, enregistrez le code sous `check.mjs` et lancez `node check.mjs`. Node.js 24.24.0 suffit.

```js
const ids = ["name", "mail", "mail"];
for (const target of ["name", "mail", "phone"]) {
  console.log(target, ids.filter((id) => id === target).length);
}
```

**Sortie vérifiée (2026-12-21)**

```text
name 1
mail 2
phone 0
```

Chaque étiquette doit avoir une cible. Corrigez ensemble for et id, puis testez le clic et le lecteur d’écran.

## Conclusion

Chaque amélioration de l'accessibilité est un petit changement en soi, mais leur accumulation améliore considérablement la qualité globale du site. Les trois mesures les plus efficaces ont été :

1. **Application globale de focus-visible** : amélioration radicale de la navigation au clavier
2. **Correction du ratio de contraste** : `text-slate-400` → `text-slate-500` suffit pour satisfaire le WCAG AA
3. **Notification SR pour les liens externes** : traitement automatique de tous les liens en combinaison avec `rehype-external-links`

Nous recommandons de commencer par scanner le site avec axe DevTools et de corriger d'abord les problèmes détectables automatiquement.

---

## Série d'articles associée

Cet article fait partie de la série « [Guide d'amélioration de la qualité d'un site Astro](/blog/website-improvement-batches/) ». Les améliorations de performance, SEO et UX sont présentées dans des articles dédiés.

## Complément : vérifier l’usage lors du passage à Tailwind CSS v4

Ajout du 30 septembre 2026. Lors du passage à Tailwind CSS v4, revérifiez en production les resets CSS face à Preflight, les icônes du CMS, le focus visible et la réduction des animations. Décidez de désactiver Preflight selon les styles existants, sans généraliser à tous les sites.

[Tailwind v4](https://tailwindcss.com/docs/upgrade-guide) / [Preflight](https://tailwindcss.com/docs/preflight)

## Ajout du 6 octobre 2026 : noms accessibles des boutons d’authentification et indications après inscription

Dans une modification anonymisée, les icônes des fournisseurs d’authentification ont été remplacées par leurs icônes officielles et leur affichage en production a été vérifié. Vérifier à la lecture à voix haute que le nom indique l’objectif du contrôle constitue un autre test. Ne vous fiez pas uniquement à l’icône : vérifiez le nom accessible du bouton, le focus au clavier et la destination proposée après l’inscription.

La vérification de l’implémentation des indications à l’écran et du focus est distincte de la recette d’une inscription réellement menée à terme par une personne. Ce compte rendu ne confirme ni le parcours complet d’inscription ni un test avec lecteur d’écran ; il ne prouve pas non plus la compatibilité avec tous les fournisseurs ou toutes les technologies d’assistance.
