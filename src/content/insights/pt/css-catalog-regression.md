---
title: A amostra do Design System é a única correta? Detectar com o Playwright a diferença em relação ao CSS distribuído
description: Como encontrar com o Playwright decorações que existem apenas na tela da amostra. Carregue o mesmo componente do CSS distribuído em páginas separadas e compare os valores calculados.
date: "2026-12-24T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-ux-and-code-quality-cover-v2.webp
tags:
  - Playwright
  - CSS
  - Design System
processFigure:
  eyebrow: Diagrama de composição
  title: Comparar o mesmo componente em dois ambientes
  steps:
    - title: HTML idêntico
      description: Fixar o elemento selecionado
      icon: i-lucide-inbox
    - title: 2 páginas independentes
      description: Carregar a amostra e a versão distribuída
      icon: i-lucide-settings
    - title: Valores calculados
      description: Exibir propriedades diferentes
      icon: i-lucide-check
---

No catálogo de componentes, o item selecionado aparece sublinhado, mas no ambiente de implantação não. Mesmo comparando o conteúdo dos arquivos CSS, se a causa for uma sobrescrita adicionada pelo lado do catálogo, a diferença não aparece.

Quem distribui o componente detecta no CI o corte de texto em uma tela estreita que estava oculto na amostra de CSS.

Data de verificação: 21/12/2026

## Verificar o teste com uma amostra quebrada

Instale o Playwright no Python e prepare a versão gerenciada do Chromium com python -m playwright install chromium. O HTML é comum aos dois; adicione um sublinhado extra apenas a um deles. Leia o valor final definido pelo navegador a partir do mesmo elemento.

Com o Python 3.13, salve o código a seguir em `example.py` e execute `python example.py`.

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

Resultado da execução

```text
none underline
```

Na saída, a versão distribuída fica à esquerda e a amostra fica à direita. A cor, o fundo e a espessura são iguais; apenas o sublinhado difere. Ao remover a substituição, 4 itens coincidiram. Na correção real, também removemos a decoração específica da página de amostra e validamos o CSS para 41 destinos de implantação. Isso não significa que vimos todas as telas de todo o site.

Para verificar a especificação, use [o getComputedStyle da MDN](https://developer.mozilla.org/ja/docs/Web/API/Window/getComputedStyle).

## Quando substituir pelo componente real

Substitua a string passada para inspect pelo CSS compilado e pelo CSS adicionado no lado da amostra. Altere um a um a largura do dispositivo, o modo escuro, a seleção e o foco. Carregar 2 tipos consecutivamente na mesma página mantém as especificações anteriores, portanto, no exemplo, criamos uma nova página a cada vez.

Apenas a correspondência dos 4 itens não revela quebras de texto nem falhas em ícones. Coloque um rótulo longo e compare também a altura do elemento e a captura de tela.

Consulte também [as asserções do Playwright](https://playwright.dev/docs/test-assertions).

## Comparar com uma amostra que quebra apenas em telas estreitas

Crie uma condição em que apenas a amostra possa quebrar linhas no meio de uma longa sequência de caracteres. Determine, pela diferença entre scrollWidth e clientWidth ao mudar a largura de exibição, se a caixa foi ultrapassada.

Em [Introdução ao Playwright](https://playwright.dev/python/docs/intro), é possível verificar as especificações dos recursos utilizados.

Em uma pasta de trabalho vazia, salve o código a seguir em `lab.py` e execute `python lab.py` no Python 3.13.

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

Resultado da verificação

```text
320 [True, False]
768 [False, False]
```

Apenas a versão distribuída em 320px retorna True. No teste real, carregue o resultado da compilação com page.add_style_tag(path="dist/components.css") e use o mesmo HTML e a mesma fonte. Primeiro, confirme a falha do caso de referência e, após a correção, defina False como o valor esperado para ambos. Ao salvar a tela com page.screenshot em caso de falha, é possível distinguir o corte de texto da rolagem horizontal intencional.

Artigo relacionado: [Melhorias práticas de acessibilidade para um site Astro](/insights/astro-accessibility-guide/)
