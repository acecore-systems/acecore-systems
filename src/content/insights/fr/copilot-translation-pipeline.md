---
title: "Comment gérer un blog multilingue avec Sveltia CMS"
description: "Publier huit traductions statiques du japonais : protection des nombres, URL et code dans OpenAI Batch, validation complète avant écriture, PR, CI et publication liée à GitHub."
date: 2026-06-07T17:00
lastUpdated: "2026-12-21T17:54:00+09:00"
author: gui
tags: ["Technologie", "GitHub Copilot", "i18n", "CMS", "SEO"]
image: "/images/insights/covers/copilot-translation-pipeline-cover-v2.webp"
callout:
  type: tip
  title: Traduire l'interface n'est pas publier en multilingue
  text: "La traduction du navigateur ou d'un widget aide le lecteur, mais elle ne crée pas d'URL, title, description, liens internes, flux RSS, sitemap ni hreflang par langue. Pour les moteurs de recherche, il faut publier du HTML statique traduit."
processFigure:
  eyebrow: Translation Workflow
  title: "De la source japonaise à la PR validée"
  description: "Restaurer nombres, URL et code ; valider tout avant écriture."
  variant: inline
  steps:
    - title: "Éditer le japonais"
      description: "Utiliser main actuel et regrouper les modifications."
      icon: i-lucide-file-pen-line
      accent: brand
    - title: "Protéger et envoyer Batch"
      description: "Tokeniser nombres, URL, placeholders et code."
      icon: i-lucide-shield-check
      accent: amber
    - title: "Tout valider puis écrire"
      description: "Contrôler sourceHash, tokens et contenu ; consigner et arrêter les échecs."
      icon: i-lucide-languages
      accent: emerald
    - title: "PR, CI et publication"
      description: "Publier via GitHub et contrôler le contenu."
      icon: i-lucide-check-check
      accent: slate
compareTable:
  title: Différence entre traduction de l’interface et génération de pages propres à chaque langue
  before:
    label: Traduction de l’interface
    items:
      - "Le navigateur ou le widget de traduction de l’utilisateur traduit au moment de l’affichage"
      - "L’URL, title, description et OGP restent souvent dans la langue source"
      - "Il est difficile de publier des pages par langue dans sitemap, RSS et hreflang"
      - "Le texte des URL partagées et des résultats de recherche reste proche de la langue source"
  after:
    label: Pages multilingues statiques
    items:
      - "Des URL par langue comme `/{locale}/blog/{slug}/` peuvent être publiées"
      - "title, description, corps, FAQ et données structurées peuvent être propres à chaque langue"
      - "hreflang indique aux moteurs de recherche la relation entre les versions linguistiques"
      - "RSS, sitemap, liens internes et Search Console peuvent être gérés par langue"
checklist:
  title: Décisions à prendre lors de l’adoption
  items:
    - text: "Traiter l’article japonais comme source de traduction"
      checked: true
    - text: "Conserver le même slug pour les fichiers traduits et l’article japonais"
      checked: true
    - text: "Déclencher la traduction depuis les changements japonais sur main"
      checked: true
    - text: "Ne pas casser les URL, path d’images, blocs de code ni ID de tags pendant la traduction"
      checked: true
    - text: "Vérifier au build les sorties hreflang, canonical, RSS et sitemap"
      checked: true
linkCards:
  - href: /fr/blog/cms-selection-and-turnstile/
    title: Guide d'installation de Sveltia CMS
    description: Mise en place de Sveltia CMS dans un site statique Astro.
    icon: i-lucide-badge-check
  - href: /fr/blog/astro-i18n-blog-translation/
    title: Architecture multilingue Astro
    description: Routes, fallback, hreflang, RSS et sitemap pour 9 langues.
    icon: i-lucide-globe-2
faq:
  title: FAQ
  items:
    - question: La traduction d'interface suffit-elle ?
      answer: "Elle est utile pour lire une page, mais elle ne crée pas d'actifs par langue pour le SEO, les flux RSS, les sitemaps et les liens internes."
    - question: La traduction par IA est-elle mauvaise pour le SEO ?
      answer: "Le problème n'est pas l'IA elle-même, mais la publication massive de pages sans valeur. Terminologie, faits, liens et naturel doivent être relus."
    - question: Les pages traduites sont-elles du contenu dupliqué ?
      answer: "Google indique que des pages localisées ne sont considérées comme doublons que si le contenu principal n'est pas traduit. Il faut relier les variantes avec hreflang."
articleKind: implementation
---

Pour commencer un flux multilingue, générez le HTML localisé d’un article représentatif et vérifiez texte, title, description et liens internes. Associez les seules versions existantes selon [Google: Localized Versions](https://developers.google.com/search/docs/specialty/international/localized-versions), en distinguant réussite du service de traduction et pages publiques achevées.

> **Vérifié le 14 octobre 2026 :** La traduction actuelle utilise OpenAI Batch. Les étapes Copilot restent le bilan de juin 2026. Diagrammes et flux actuels protègent la source et valident tous les résultats avant écriture.

## Flux actuel : protection, validation et PR

À la réception de la traduction, comparez l’année, le mois et le jour avec l’original. Si le 3 décembre est devenu le 12 mars, corrigez la traduction et régénérez le HTML.

> Mise à jour du 17 novembre 2026 : les nouvelles traductions utilisaient alors OpenAI Responses Batch avec `gpt-6.1-terra` et le raisonnement `medium`. Dans le [PR de collecte réel #189](https://github.com/acecore-systems/acecore-systems/pull/189), sept langues ont utilisé Batch et cinq dates allemandes ont été corrigées selon la source. Collecte, validation, fusion et publication sont vérifiées séparément.

Sur Systems, après une modification des articles ou de l’interface en japonais sur main, le [dépôt](https://github.com/acecore-systems/acecore-systems/blob/main/.github/workflows/submit-openai-translation-batch.yml) démarre 15 minutes plus tard sur la dernière version de main. La [collecte](https://github.com/acecore-systems/acecore-systems/blob/main/.github/workflows/collect-openai-translation-batch.yml) a lieu à la minute 2 de chaque heure. Aux minutes 17, 32 et 47, elle est ignorée si aucun dépôt n’a été lancé depuis 30 heures. Nous comparons les résultats au `sourceHash` japonais avant de créer la PR. Le [processus de fusion](https://github.com/acecore-systems/acecore-systems/blob/main/.github/workflows/merge-openai-translation-pr.yml) publie via GitHub les PR satisfaisant aux contrôles CI et autres critères. Vérifiez séparément programmation, fin du Batch, fusion et publication.

Avant l’envoi, nombres, URL, placeholders existants, inline code et fenced code deviennent des tokens uniques. La collecte restaure l’original depuis la source japonaise correspondante et rejette tokens manquants, dupliqués, modifiés ou ajoutés. Cette protection évite les changements du modèle sur ces détails ; validation après restauration et revue restent nécessaires.

La [documentation OpenAI Batch](https://developers.openai.com/api/docs/guides/batch) indique que l’ordre peut changer ; `custom_id` associe langue, source path et sourceHash. La [modification de collecte](https://github.com/acecore-systems/acecore-systems/pull/131) valide tous les résultats avant d’écrire. Un résultat invalide, dupliqué ou périmé ultérieur ne laisse pas les traductions précédentes appliquées partiellement. Un artifact enregistre langue, source path, Batch ID et cause. Ce n’est pas une transaction du système de fichiers contre une panne disque pendant l’écriture.

Nous avons vérifié 27 tests automatisés et, hors ligne, la protection et la restitution de 55 sources japonaises × 8 langues, soit 440 résultats. Nous n’avons pas tout retraduit via l’API du modèle.

Depuis décembre 2026, les révisions japonaises et leurs traductions ont des PR distinctes. Conservez le lien entre chaque traduction et sa source. Si celle-ci change encore, vérifiez quelle version a été traduite. Actualiser uniquement le hachage masque les passages à retraduire.

<figure class="article-diagram" data-layout="flow" data-tone="green" data-count="3" aria-labelledby="diagram-copilot-translation-pipeline">
  <figcaption>
    <strong id="diagram-copilot-translation-pipeline">Contrôler source protégée et tous les résultats</strong>
    <span>Un échec ne doit pas modifier seulement certaines langues. Batch terminé n’est pas publication.</span>
  </figcaption>
  <ol class="article-diagram__nodes">
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">1</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 3h10l4 4v14H5z"/><path d="M15 3v5h5M8 12h8M8 16h6"/></svg></span>
      <strong>Protéger la source</strong>
      <span>Tokens uniques pour nombres, URL et code.</span>
    </li>
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">2</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5M8 10l2 2 3-4"/></svg></span>
      <strong>Valider source actuelle et résultats</strong>
      <span>Associer custom_id, sourceHash et tokens puis restaurer.</span>
    </li>
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">3</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg></span>
      <strong>PR vers publication</strong>
      <span>Écrire après validation, puis CI et revue.</span>
    </li>
  </ol>
</figure>

## Historique du déploiement de juin 2026

Acecore édite principalement ses contenus en japonais, mais publie le blog en 9 langues. Le point essentiel est que **traduire le texte affiché** et **publier de vraies pages localisées** sont deux choses différentes.

La traduction du navigateur ou d'un widget peut aider le lecteur. Mais elle ne génère pas d'URL `/fr/blog/.../`, de métadonnées localisées, de RSS, de sitemap ou de liens `hreflang`.

Si le multilingue vise aussi la recherche organique, la traduction doit faire partie du processus de publication.

## Structure utilisée

- Source japonaise : `src/content/blog/{slug}.md`
- Traductions : `src/content/blog/{locale}/{slug}.md`
- URLs : `/blog/{slug}/`, `/en/blog/{slug}/`, `/fr/blog/{slug}/`
- Édition : Sveltia CMS
- Traduction : PR GitHub Copilot
- Publication : build et revue

Sveltia CMS sert d'interface d'édition pour la source japonaise. Les traductions passent par des pull requests afin de garder un historique, une revue et une validation CI.

## Quand la traduction d'interface suffit

Elle convient pour une lecture interne, une consultation ponctuelle, des écrans d'administration, ou des pages qui ne visent pas de trafic de recherche.

Ce modèle est léger, car aucun fichier traduit n'est maintenu. Mais il ne crée pas non plus de pages indexables par langue.

## Bénéfices SEO des pages localisées

Les moteurs de recherche, les aperçus sociaux et les lecteurs RSS travaillent avec des URLs et du HTML.

Si seule la page japonaise existe, le navigateur peut la traduire pour l'utilisateur, mais le `title`, la `description`, le RSS et le sitemap restent ceux de la page japonaise.

Avec des pages statiques, chaque langue a sa propre URL.

```txt
/blog/copilot-translation-pipeline/
/en/blog/copilot-translation-pipeline/
/fr/blog/copilot-translation-pipeline/
/de/blog/copilot-translation-pipeline/
```

### 1. Chaque langue est directement crawlable

Google peut traiter JavaScript, mais sa documentation rappelle aussi les limites de JavaScript et recommande le rendu statique ou côté serveur comme solution plus stable. Pour les autres crawlers et lecteurs RSS, le HTML initial traduit est encore plus important.

### 2. Les métadonnées sont localisées

Le frontmatter peut être traduit :

```yaml
title: "Comment gérer un blog multilingue avec Sveltia CMS"
description: "Flux avec Sveltia CMS et GitHub Copilot pour créer des PR de traduction."
```

Cela influence les résultats de recherche, l'OGP, les cartes liées et le RSS.

### 3. hreflang relie les variantes

Google recommande `hreflang` lorsque différentes URLs correspondent à différentes langues ou régions. Avec une traduction seulement côté interface, il n'existe pas d'URL localisée à relier.

### 4. RSS et sitemap deviennent multilingues

Des fichiers traduits permettent de générer `/fr/rss.xml` et des URLs localisées dans le sitemap.

## Rôle de Sveltia CMS

Sveltia CMS ne traduit pas. Il garde simple l'édition de la source japonaise :

- articles japonais
- auteurs
- tags
- JSON source japonais
- images
- frontmatter comme date, FAQ et linkCards

La mise en place du CMS est détaillée dans le [Guide d'installation de Sveltia CMS](/fr/blog/cms-selection-and-turnstile/).

## Règles pour Copilot

La PR de traduction doit préserver les identifiants et localiser le texte.

```md
Keep:

- slug
- image path
- author id
- tag ids
- external URLs
- code blocks

Localize:

- title
- description
- FAQ
- body text
- internal blog URLs when locale-specific URLs exist
```

## Leçons des PR

- Les anciens articles mentionnaient encore Pages CMS après la migration vers Sveltia CMS.
- Si `date` reste ancien, l'article ne remonte pas en tête du blog.
- Le slug doit rester identique entre les langues.
- Les liens internes doivent respecter la locale du lecteur.
- L'IA accélère la traduction, mais la relecture reste nécessaire.

## Liens traduits — Test local

Dans un dossier vide, enregistrez le code sous `check.mjs` et lancez `node check.mjs`. Node.js 24.24.0 suffit.

```js
const source = ["/a/", "/b/", "/a/"];
const key = (links) => JSON.stringify([...links].sort());
for (const links of [
  ["/a/", "/a/", "/b/"],
  ["/a/", "/b/"],
  ["/a/", "/a/", "/a/"],
]) {
  console.log(key(links) === key(source) ? "ok" : "review");
}
```

**Sortie vérifiée (2026-12-21)**

```text
ok
review
review
```

Comptez les occurrences pour accepter les permutations et détecter omissions ou doublons. Associez d’abord les URL locales aux articles.

## Références

- [Google Search Central: Localized Versions of your Pages](https://developers.google.com/search/docs/advanced/crawling/localized-versions?hl=en&rd=1&visit_id=638856769088389068-716743185)
- [Google Search Central: Managing Multi-Regional and Multilingual Sites](https://developers.google.com/search/docs/advanced/crawling/managing-multi-regional-sites)
- [Google Search Central: JavaScript SEO Basics](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics)
- [Google Search Central: Spam Policies](https://developers.google.com/search/docs/essentials/spam-policies)
- [Guide d'installation de Sveltia CMS](/fr/blog/cms-selection-and-turnstile/)

## Résumé

La traduction d'interface aide à lire une page. Les pages statiques localisées transforment chaque langue en véritable contenu du site.

Sveltia CMS gère le japonais, GitHub Copilot crée les PR de traduction, et Astro build valide le résultat avant publication.
