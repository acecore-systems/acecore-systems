---
title: "デザインシステムの見本だけが正しい？ Playwrightで配布CSSとの差を検出する"
description: "見本の画面にしかない装飾をPlaywrightで見つける方法。配布用CSSと同じ部品を別々のページに読み込み、計算後の値を比較します。"
date: "{{PUBLISH_DATE}}"
author: gui
image: /images/insights/covers/astro-ux-and-code-quality-cover-v2.webp
tags: ["Playwright", "CSS", "デザインシステム"]
processFigure:
  eyebrow: 構成図
  title: "同じ部品を二つの環境で比較"
  steps:
    - title: "同一のHTML"
      description: "選択中の要素を固定"
      icon: i-lucide-inbox
    - title: "独立した2ページ"
      description: "見本用と配布用を読み込む"
      icon: i-lucide-settings
    - title: "計算後の値"
      description: "異なるプロパティを表示"
      icon: i-lucide-check
---

部品カタログでは選択中の項目に下線が付いているのに、導入先では付かない。CSSファイルの内容を比較しても、カタログ側で追加した上書きが原因なら差が見えません。

## 壊した見本でテストを確かめる

Pythonに playwright をインストールし、python -m playwright install chromium で管理版Chromiumを用意します。HTMLは共通で、片方だけに余分な下線を加えます。ブラウザが決めた最終値を同じ要素から読み取ります。

Python 3.13 での実行例です。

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

実行結果

```text
none underline
```

出力の左は配布版、右は見本です。色・背景・太さは同じで下線だけが違います。上書きを外すと4項目が一致しました。実際の修正でも見本ページ独自の装飾を取り除き、41配布先向けのCSSを検証しました。全サイトの全画面を見たという意味ではありません。

## 本物の部品に替えるとき

inspect に渡す文字列を、ビルドしたCSSと見本側で追加されるCSSに置き換えます。端末幅、ダークモード、選択とフォーカスを一つずつ変えます。同じページで2種類を続けて読み込むと先の指定が残るため、例では毎回新しいページを作ります。

文字の折り返しやアイコンの欠けは4項目の一致からは分かりません。長いラベルを置き、要素の高さとスクリーンショットも比較します。

## 参考資料

- [MDNのgetComputedStyle](https://developer.mozilla.org/ja/docs/Web/API/Window/getComputedStyle)
- [Playwrightのアサーション](https://playwright.dev/docs/test-assertions)
- [キーボード操作の検証](/insights/astro-accessibility-guide/)
