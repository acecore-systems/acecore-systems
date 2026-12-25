---
title: Только ли пример дизайн-системы правильный? Выявляем с помощью Playwright различия с распространяемым CSS
description: Способ обнаружения с помощью Playwright оформления, которое встречается только на экране примера. Один и тот же компонент с распространяемым CSS загружается на отдельные страницы, и сравниваются вычисленные значения.
date: "2026-12-24T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-ux-and-code-quality-cover-v2.webp
tags:
  - Playwright
  - CSS
  - Дизайн-система
processFigure:
  eyebrow: Схема
  title: Сравнение одного и того же компонента в двух окружениях
  steps:
    - title: Один и тот же HTML
      description: Зафиксировать выбранный элемент
      icon: i-lucide-inbox
    - title: Независимые 2 страницы
      description: Загрузить версию для примера и версию для распространения
      icon: i-lucide-settings
    - title: Вычисленные значения
      description: Отобразить разные свойства
      icon: i-lucide-check
---

В каталоге компонентов у выбранного элемента есть подчёркивание, а на стороне внедрения — нет. Даже если сравнивать содержимое CSS-файлов, разница не будет видна, если причиной является переопределение, добавленное со стороны каталога.

Специалист, распространяющий компоненты, выявляет в CI обрезку текста на узком экране, которая скрыта в CSS-примере.

Дата проверки: 2026 год 12 месяц 21 день

## Проверка теста на намеренно испорченном примере

Установите playwright в Python и подготовьте управляемую версию Chromium с помощью python -m playwright install chromium. Используйте общий HTML и добавьте лишнее подчёркивание только в один из вариантов. Считывайте итоговое значение, определённое браузером, из одного и того же элемента.

В Python 3.13 сохраните следующий код в `example.py` и выполните `python example.py`.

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

Результат выполнения

```text
none underline
```

Слева в выводе — распространяемая версия, справа — пример. Цвет, фон и толщина одинаковые, отличается только подчёркивание. После удаления переопределения совпали 4 элемента. При реальном исправлении также убрали оформление, характерное только для страницы примера, и проверили CSS для 41 места внедрения. Это не означает, что были просмотрены все экраны всего сайта.

Для проверки спецификации используйте [getComputedStyle на MDN](https://developer.mozilla.org/ja/docs/Web/API/Window/getComputedStyle).

## Когда заменять на настоящий компонент

Строку, передаваемую в inspect, замените на собранный CSS и CSS, добавляемый на стороне примера. По одному изменяйте ширину устройства, тёмный режим, выбранное состояние и фокус. Если на одной странице подряд загружать 2 вида, предыдущие правила сохранятся, поэтому в примере каждый раз создаётся новая страница.

Переносы текста и отсутствующие части иконок не определяются по совпадению 4 элементов. Поместите длинную подпись и сравните также высоту элемента и снимок экрана.

См. также [утверждения Playwright](https://playwright.dev/docs/test-assertions).

## Контрольный пример с поломкой только на узком экране

Создайте состояние, при котором перенос в середине длинной строки возможен только в примере. По разнице между scrollWidth и clientWidth при изменении ширины отображения определяйте, не выходит ли элемент за пределы контейнера.

В разделе [Установка Playwright](https://playwright.dev/python/docs/intro) можно проверить спецификацию используемых функций.

В пустой рабочей папке сохраните следующий код в `lab.py`, а в Python 3.13 выполните `python lab.py`.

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

Результат проверки

```text
320 [True, False]
768 [False, False]
```

Только распространяемая версия при 320px возвращает значение True. В реальном тесте с помощью page.add_style_tag(path="dist/components.css") загружайте результат сборки и используйте те же HTML и шрифт. Сначала убедитесь, что контрольный пример завершается с ошибкой, а после исправления ожидайте False для обоих вариантов. Если при ошибке сохранять экран с помощью page.screenshot, можно различить обрезку текста и намеренную горизонтальную прокрутку.

Статья по теме: [Практические улучшения доступности сайта на Astro](/insights/astro-accessibility-guide/)
