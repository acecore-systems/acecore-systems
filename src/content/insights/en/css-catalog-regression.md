---
title: Is only the design system sample correct? Using Playwright to detect differences from the distributed CSS
description: How to use Playwright to find decorations that exist only on the sample screen. Load the same components with the distributed CSS on separate pages and compare the computed values.
date: "2026-12-24T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-ux-and-code-quality-cover-v2.webp
tags:
  - Playwright
  - CSS
  - Design system
processFigure:
  eyebrow: Diagram
  title: Compare the same component in two environments
  steps:
    - title: Same HTML
      description: Pin the selected element
      icon: i-lucide-inbox
    - title: 2 independent pages
      description: Load the sample and distributed versions
      icon: i-lucide-settings
    - title: Computed values
      description: Show differing properties
      icon: i-lucide-check
---

The selected item is underlined in the component catalog, but not at the site where it is implemented. Even comparing the CSS files won't reveal the difference if the cause is an extra override added on the catalog side.

Component distributors use CI to detect text truncation on narrow screens hidden in the CSS sample.

Checked on 2026-12-21

## Verify the test with a broken sample

Install playwright in Python, and prepare a managed Chromium with python -m playwright install chromium. Use the same HTML for both, adding an extra underline to only one. Read the browser-resolved final values from the same element.

With Python 3.13, save the following code to `example.py` and run `python example.py`.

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

Execution result

```text
none underline
```

On the left of the output is the distributed version, on the right is the sample. The color, background, and thickness are the same; only the underline differs. When the override was removed, 4 items matched. In the actual fix, we also removed decorations that were unique to the sample page and verified the CSS for 41 distribution targets. This does not mean that every screen across the entire site was checked.

Use [MDN's getComputedStyle](https://developer.mozilla.org/ja/docs/Web/API/Window/getComputedStyle) to check the specification.

## When switching to real components

Replace the string passed to inspect with the built CSS and the CSS added on the sample side. Vary the device width, dark mode, selection, and focus one at a time. Because styles from earlier rules remain when you load 2 types consecutively on the same page, the example creates a new page each time.

Text wrapping and missing icons cannot be detected just from 4 matching items. Use a long label and also compare element height and screenshots.

See also [Playwright assertions](https://playwright.dev/docs/test-assertions).

## Contrast a sample that breaks only on narrow screens

Create a state in which only the sample can break lines in the middle of a long string. Determine whether it overflows its container from the difference between scrollWidth and clientWidth as the display width changes.

See [Installing Playwright](https://playwright.dev/python/docs/intro) to check the specifications of the features you use.

In an empty working folder, save the following code to `lab.py` and run `python lab.py` with Python 3.13.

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

Verification result

```text
320 [True, False]
768 [False, False]
```

Only the distributed version at 320px returns True. In an actual test, load the build output with page.add_style_tag(path="dist/components.css") and use the same HTML and fonts. First confirm that the control case fails, then after the fix expect False for both. If you save the screen with page.screenshot on failure, you can distinguish text truncation from intentional horizontal scrolling.

Related article: [Keyboard operation verification](/insights/astro-accessibility-guide/)
