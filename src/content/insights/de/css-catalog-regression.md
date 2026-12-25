---
title: Ist nur das Beispiel des Designsystems korrekt? Mit Playwright Unterschiede zum ausgelieferten CSS erkennen
description: So finden Sie mit Playwright Dekorationen, die nur auf dem Bildschirm des Beispiels vorkommen. Laden Sie dieselben Komponenten wie im Auslieferungs-CSS auf getrennten Seiten und vergleichen Sie die berechneten Werte.
date: "2026-12-24T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-ux-and-code-quality-cover-v2.webp
tags:
  - Playwright
  - CSS
  - Designsystem
processFigure:
  eyebrow: Strukturdiagramm
  title: Dieselben Komponenten in zwei Umgebungen vergleichen
  steps:
    - title: Identisches HTML
      description: Das ausgewählte Element fixieren
      icon: i-lucide-inbox
    - title: 2 unabhängige Seiten
      description: Beispielversion und Auslieferungsversion laden
      icon: i-lucide-settings
    - title: Berechnete Werte
      description: Unterschiedliche Eigenschaften anzeigen
      icon: i-lucide-check
---

Im Komponenten-Katalog ist das ausgewählte Element unterstrichen, bei den Einführungsumgebungen dagegen nicht. Selbst wenn man die CSS-Dateien vergleicht, ist der Unterschied nicht zu erkennen, wenn ein im Katalog hinzugefügtes Override die Ursache ist.

Wer Komponenten verteilt, erkennt in der CI abgeschnittenen Text bei schmaler Bildschirmbreite, der im CSS-Beispiel verborgen geblieben wäre.

Geprüft am: 2026-12-21

## Den Test mit einem defekten Beispiel überprüfen

Installieren Sie playwright in Python und bereiten Sie mit python -m playwright install chromium eine verwaltete Version von Chromium vor. Das HTML ist gemeinsam, nur zu einer der beiden Varianten wird eine zusätzliche Unterstreichung hinzugefügt. Die vom Browser ermittelten Endwerte werden aus demselben Element ausgelesen.

Speichern Sie mit Python 3.13 den folgenden Code in `example.py` und führen Sie `python example.py` aus.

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

Ausführungsergebnis

```text
none underline
```

Links in der Ausgabe steht die ausgelieferte Version, rechts das Beispiel. Farbe, Hintergrund und Strichstärke sind gleich, nur die Unterstreichung ist anders. Nachdem das Override entfernt wurde, stimmten 4 Eigenschaften überein. Auch bei der eigentlichen Korrektur wurde die nur auf der Beispielseite vorhandene Dekoration entfernt und das CSS für 41 Bereitstellungsumgebungen überprüft. Das bedeutet nicht, dass alle Bildschirme der gesamten Website geprüft wurden.

Zur Überprüfung der Spezifikation verwenden wir [getComputedStyle von MDN](https://developer.mozilla.org/ja/docs/Web/API/Window/getComputedStyle).

## Beim Ersetzen durch echte Komponenten

Ersetzen Sie die an inspect übergebene Zeichenfolge durch das erstellte CSS und das auf der Beispielseite zusätzlich hinzugefügte CSS. Ändern Sie Gerätebreite, Dunkelmodus, Auswahl und Fokus jeweils einzeln. Da beim aufeinanderfolgenden Laden von 2 Varianten auf derselben Seite die vorherige Angabe bestehen bleibt, wird im Beispiel jedes Mal eine neue Seite erstellt.

Textumbruch oder fehlende Icons lassen sich aus der Übereinstimmung der 4 Eigenschaften nicht erkennen. Verwenden Sie lange Beschriftungen und vergleichen Sie auch die Höhe des Elements und Screenshots.

Siehe auch [Playwright-Assertions](https://playwright.dev/docs/test-assertions).

## Ein nur auf schmalen Bildschirmen fehlerhaftes Beispiel als Kontrolle verwenden

Schaffen Sie einen Zustand, in dem nur das Beispiel einen Zeilenumbruch mitten in einer langen Zeichenfolge zulässt. Ob der Rahmen überschritten wurde, lässt sich an der Differenz zwischen scrollWidth und clientWidth beurteilen, wenn die Anzeigebreite geändert wird.

In der [Playwright-Einführung](https://playwright.dev/python/docs/intro) können Sie die Spezifikation der verwendeten Funktionen überprüfen.

Speichern Sie den folgenden Code in einem leeren Arbeitsordner in `lab.py` und führen Sie `python lab.py` mit Python 3.13 aus.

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

Verifizierungsergebnis

```text
320 [True, False]
768 [False, False]
```

Nur die ausgelieferte Version ist bei 320px True. Im eigentlichen Test wird das Build-Artefakt mit page.add_style_tag(path="dist/components.css") gelesen und dasselbe HTML mit derselben Schriftart verwendet. Bestätigen Sie zunächst das Fehlschlagen der Kontrolle, und erwarten Sie nach der Korrektur für beide Seiten False als Erwartungswert. Wenn bei einem Fehler mit page.screenshot der Bildschirm gespeichert wird, lassen sich abgeschnittener Text und beabsichtigtes horizontales Scrollen unterscheiden.

Verwandter Artikel: [Praktische Verbesserungen der Barrierefreiheit für eine Astro-Website](/insights/astro-accessibility-guide/)
