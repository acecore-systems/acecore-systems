---
title: L’exemple du design system est-il le seul à être correct ? Détecter avec Playwright les écarts par rapport au CSS distribué
description: Comment trouver avec Playwright les décorations présentes uniquement sur l’écran de l’exemple. Chargez les mêmes composants, avec le CSS de distribution, dans des pages distinctes et comparez les valeurs calculées.
date: "2026-12-24T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-ux-and-code-quality-cover-v2.webp
tags:
  - Playwright
  - CSS
  - Design system
processFigure:
  eyebrow: Schéma de composition
  title: Comparer le même composant dans deux environnements
  steps:
    - title: HTML identique
      description: Fixer l’élément sélectionné
      icon: i-lucide-inbox
    - title: 2 pages indépendantes
      description: Charger le CSS de l’exemple et celui de la distribution
      icon: i-lucide-settings
    - title: Valeurs calculées
      description: Afficher des propriétés différentes
      icon: i-lucide-check
---

Dans le catalogue de composants, l’élément sélectionné est souligné, mais pas sur le site de déploiement. Même en comparant le contenu des fichiers CSS, si la cause est une surcharge ajoutée côté catalogue, la différence n’apparaît pas.

La personne qui distribue les composants détecte dans le CI un rognage du texte sur écran étroit que l’exemple CSS masquait.

Date de vérification : 2026-12-21

## Vérifier le test avec un exemple volontairement cassé

Installez playwright dans Python et préparez une version contrôlée de Chromium avec python -m playwright install chromium. Le HTML est commun ; un soulignement supplémentaire est ajouté d’un seul côté. Les valeurs finales déterminées par le navigateur sont lues depuis le même élément.

Avec Python 3.13, enregistrez le code suivant dans `example.py`, puis exécutez `python example.py`.

```python
from playwright.sync_api import sync_playwright
base = """[aria-current] { color: white; background: navy;
          font-weight: 700; text-decoration: none }"""
extra = "[aria-current] { text-decoration: underline }"
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    def inspect(css):
        page = browser.new_page(viewport={"width":375,"height":700})
        page.set_content(f"<style>{css}</style><a aria-current='page'>選択中</a>")
        result = page.locator("a").evaluate("""el => {
          const s = getComputedStyle(el);
          return [s.color,s.backgroundColor,s.fontWeight,s.textDecorationLine];
        }""")
        page.close()
        return result
    shipped = inspect(base)
    demo = inspect(base + extra)
    print(shipped[-1], demo[-1])
    assert shipped[:3] == demo[:3] and shipped != demo
    assert inspect(base) == shipped
    browser.close()
```

Résultat d’exécution

```text
none underline
```

À gauche de la sortie se trouve la version distribuée, à droite l’exemple. La couleur, l’arrière-plan et l’épaisseur sont identiques ; seul le soulignement diffère. Après suppression de la surcharge, les 4 éléments correspondaient. Dans la correction réelle également, nous avons supprimé la décoration propre à la page d’exemple et validé le CSS destiné aux 41 environnements de déploiement. Cela ne signifie pas que tous les écrans de tous les sites ont été examinés.

Pour vérifier la spécification, utilisez [getComputedStyle de MDN](https://developer.mozilla.org/ja/docs/Web/API/Window/getComputedStyle).

## Remplacer l’exemple par de vrais composants

Remplacez le texte transmis à inspect par le CSS issu du build et par le CSS ajouté côté exemple. Faites varier un à un la largeur de l’appareil, le mode sombre, la sélection et le focus. Si vous chargez successivement 2 types sur la même page, les règles précédentes persistent ; c’est pourquoi l’exemple crée une nouvelle page à chaque fois.

Le retour à la ligne du texte et les parties manquantes des icônes ne se détectent pas à partir de la correspondance des 4 éléments. Placez un libellé long et comparez également la hauteur des éléments et des captures d’écran.

Consultez également les [assertions Playwright](https://playwright.dev/docs/test-assertions).

## Prendre comme témoin un exemple qui ne casse que sur écran étroit

Créez un état dans lequel seul l’exemple peut effectuer un retour à la ligne au milieu d’une longue chaîne. La différence entre scrollWidth et clientWidth lorsque la largeur d’affichage change permet de déterminer si le contenu dépasse le cadre.

Vous pouvez vérifier les spécifications des fonctionnalités utilisées dans [l’installation de Playwright](https://playwright.dev/python/docs/intro).

Dans un dossier de travail vide, enregistrez le code suivant dans `lab.py`, puis, avec Python 3.13, exécutez `python lab.py`.

```python
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser=p.chromium.launch()
    for width in (320,768):
        flags=[]
        for extra in ("","button{overflow-wrap:anywhere}"):
            page=browser.new_page(viewport={"width":width,"height":480})
            page.set_content("<button>"+"W"*44+"</button>")
            page.add_style_tag(content="button{width:100%;font:16px monospace;white-space:normal}"+extra)
            page.evaluate("document.fonts.ready")
            flags.append(page.locator("button").evaluate("e=>e.scrollWidth>e.clientWidth+1"))
            page.close()
        print(width,flags)
        assert flags==[width==320,False]
    browser.close()
```

Résultat de la vérification

```text
320 [True, False]
768 [False, False]
```

À 320px, seule la version distribuée renvoie True. Dans un test réel, chargez le résultat du build avec page.add_style_tag(path="dist/components.css") et utilisez le même HTML et les mêmes polices. Vérifiez d’abord l’échec du témoin, puis, après correction, attendez-vous à ce que les deux renvoient False. Si, en cas d’échec, vous enregistrez l’écran avec page.screenshot, vous pourrez distinguer le rognage du texte du défilement horizontal intentionnel.

Article connexe : [Vérification des opérations au clavier](/insights/astro-accessibility-guide/)
