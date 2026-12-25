---
title: ¿Solo el ejemplo del sistema de diseño es correcto? Detectar con Playwright las diferencias respecto al CSS de distribución
description: Un método para detectar con Playwright decoraciones que solo aparecen en la pantalla de ejemplo. El mismo componente utilizado por el CSS de distribución se carga en páginas independientes y se comparan los valores calculados.
date: "2026-12-24T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-ux-and-code-quality-cover-v2.webp
tags:
  - Playwright
  - CSS
  - Sistema de diseño
processFigure:
  eyebrow: Diagrama de estructura
  title: Comparar el mismo componente en dos entornos
  steps:
    - title: HTML idéntico
      description: Fijar el elemento seleccionado
      icon: i-lucide-inbox
    - title: 2 páginas independientes
      description: Cargar la versión de ejemplo y la de distribución
      icon: i-lucide-settings
    - title: Valores calculados
      description: Mostrar propiedades diferentes
      icon: i-lucide-check
---

En el catálogo de componentes, el elemento seleccionado tiene un subrayado, pero en el entorno de destino no lo tiene. Aunque se compare el contenido de los archivos CSS, si la causa es una sobrescritura añadida en el catálogo, la diferencia no se apreciará.

Quien distribuye los componentes detecta en la CI el texto cortado en pantallas estrechas que estaba oculto en los ejemplos de CSS.

Fecha de verificación: 2026-12-21

## Confirmar la prueba con un ejemplo roto a propósito

Se instala playwright en Python y se prepara un Chromium gestionado con python -m playwright install chromium. El HTML es común y solo a uno se le añade un subrayado adicional. Los valores finales determinados por el navegador se leen del mismo elemento.

Con Python 3.13, el siguiente código se guarda en `example.py` y se ejecuta `python example.py`.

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

Resultado de la ejecución

```text
none underline
```

La salida muestra a la izquierda la versión distribuida y a la derecha el ejemplo. El color, el fondo y el grosor son iguales; solo difiere el subrayado. Al eliminar la sobrescritura, coincidieron 4 elementos. En la corrección real también se eliminó la decoración propia de la página de ejemplo y se verificó el CSS para 41 destinos de distribución. Esto no significa que se hayan revisado todas las pantallas de todo el sitio.

Para comprobar la especificación, se utiliza [getComputedStyle de MDN](https://developer.mozilla.org/ja/docs/Web/API/Window/getComputedStyle).

## Al sustituirlo por un componente real

La cadena que se pasa a inspect se sustituye por el CSS compilado y el CSS que se añade en el lado del ejemplo. El ancho del dispositivo, el modo oscuro, la selección y el foco se cambian uno a uno. Si en la misma página se cargan 2 tipos de forma consecutiva, la especificación anterior permanece, por lo que en el ejemplo se crea una página nueva en cada ejecución.

El ajuste del texto y los iconos que faltan no pueden detectarse únicamente a partir de la coincidencia de 4 elementos. Se coloca una etiqueta larga y también se comparan la altura del elemento y la captura de pantalla.

Consulte también [las aserciones de Playwright](https://playwright.dev/docs/test-assertions).

## Tomar como control un ejemplo que solo se rompe en pantallas estrechas

Solo en el ejemplo se crea un estado en el que las cadenas largas pueden dividirse con un salto de línea a la mitad. Al cambiar el ancho de visualización, la diferencia entre scrollWidth y clientWidth permite determinar si se ha superado el contenedor.

[La instalación de Playwright](https://playwright.dev/python/docs/intro) permite comprobar las especificaciones de las funciones utilizadas.

En una carpeta de trabajo vacía, el siguiente código se guarda en `lab.py`; con Python 3.13, se ejecuta `python lab.py`.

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

Resultado de la verificación

```text
320 [True, False]
768 [False, False]
```

Solo la versión distribuida a 320px devuelve True. En la prueba real, page.add_style_tag(path="dist/components.css") carga el artefacto compilado y se utilizan el mismo HTML y las mismas fuentes. Primero se confirma el fallo del caso de control y, tras la corrección, se espera que ambos devuelvan False. Si al producirse un fallo se guarda la pantalla con page.screenshot, es posible distinguir el texto cortado del desplazamiento horizontal intencional.

Artículo relacionado: [Verificación de la navegación con teclado](/insights/astro-accessibility-guide/)
