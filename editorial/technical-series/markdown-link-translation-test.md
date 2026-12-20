---
title: "AI翻訳でMarkdownのリンクが変わる。原稿と生成HTMLを別々に検査する"
description: "Markdownの原稿ではリンク先を保持し、生成HTMLでは言語別の宛先を検証します。翻訳先がないページも含めたテストを作ります。"
date: "{{PUBLISH_DATE}}"
author: gui
image: /images/insights/covers/copilot-translation-pipeline-cover-v2.webp
tags: ["Markdown", "自動翻訳", "Python"]
processFigure:
  eyebrow: 構成図
  title: "翻訳時と公開時の検査"
  steps:
    - title: "原文・訳文"
      description: "リンク先と出現回数を比較"
      icon: i-lucide-inbox
    - title: "サイトのビルド"
      description: "言語別にURLを解決"
      icon: i-lucide-settings
    - title: "生成された本文"
      description: "想定した行き先と照合"
      icon: i-lucide-check
---

翻訳で /pricing/ が勝手に書き換わるのは困ります。一方、英語版の公開ページでは /en/pricing/ を開きたい。原稿のチェックと公開後のチェックに同じ正解を使うと、どちらかが誤検知になります。

## URLだけを取り出し、重複も数える

python -m pip install markdown-it-py でパーサーを用意します。コード例の中に書かれたリンクは数えず、リンク文字列や文中の並び順も比較から外します。

Python 3.13 での実行例です。

```python
from markdown_it import MarkdownIt
from collections import Counter
from html.parser import HTMLParser

def links(text):
    return Counter(t.attrGet("href") for block in MarkdownIt().parse(text)
                   for t in (block.children or []) if t.type == "link_open")
class Anchors(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls = Counter()
    def handle_starttag(self, tag, attrs):
        if tag == "a" and "href" in dict(attrs):
            self.urls[dict(attrs)["href"]] += 1

ja = "[料金](/pricing/) [大会](/race/) `[例](/demo/)`"
en = "[Race](/race/) [Fees](/pricing/)"
assert links(ja) == links(en)
bad = en.replace("/race/","/en/race/")
print("missing", dict(links(ja)-links(bad)))
routes = {"/pricing/": "/en/pricing/", "/race/": "/race/"}
expected = Counter(routes[x] for x in links(en).elements())
html = Anchors()
rendered = MarkdownIt().render("[Race](/race/) [Fees](/en/pricing/)")
html.feed(rendered)
assert expected == html.urls
print("OK", sum(html.urls.values()))
```

実行結果

```text
missing {'/race/': 1}
OK 2
```

架空の大会ページは日本語版しかない設定です。訳文に勝手に言語を足すと /race/ の欠落を検出し、正しい変換後のHTMLなら2件が一致します。対応表に存在しないURLは検査を止めて確認します。

## どこを自動化するか

実際の11記事×8言語の翻訳では88件中30件が検証で止まりました。URL変更はその中で確認した一例です。多言語の別サイトへ飛ぶリンクは、同じ言語のページが存在するかを調べ、原稿側から言語別に記す例外も必要でした。

公開前には本文に限定してアンカーを抽出し、目次や言語切り替えを除きます。このサンプルは通常のMarkdownリンクを対象とし、画像、HTML直書き、独自コンポーネントは対象外です。最後に実URLを開き、リダイレクト後の言語まで確認すると、リンク先の実在と意図した導線を別々に判定できます。

## 参考資料

- [markdown-it-pyのトークン解析](https://markdown-it-py.readthedocs.io/en/latest/using.html)
- [PythonのHTMLParser](https://docs.python.org/ja/3/library/html.parser.html)
- [翻訳処理の全体像](/insights/copilot-translation-pipeline/)
