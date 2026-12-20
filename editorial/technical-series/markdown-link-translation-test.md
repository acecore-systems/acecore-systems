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

多言語サイトのCIを作る人が、翻訳中のリンク消失とHTML生成時の書き換えを切り分けます。

確認日　2026年12月21日

## URLだけを取り出し、重複も数える

python -m pip install markdown-it-py でパーサーを用意します。コード例の中に書かれたリンクは数えず、リンク文字列や文中の並び順も比較から外します。

Python 3.13 で、次のコードを `example.py` に保存し、`python example.py` を実行します。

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

仕様の確認には[markdown-it-pyのトークン解析](https://markdown-it-py.readthedocs.io/en/latest/using.html)を使います。

## どこを自動化するか

実際の11記事×8言語の翻訳では88件中30件が検証で止まりました。URL変更はその中で確認した一例です。多言語の別サイトへ飛ぶリンクは、同じ言語のページが存在するかを調べ、原稿側から言語別に記す例外も必要でした。

公開前には本文に限定してアンカーを抽出し、目次や言語切り替えを除きます。このサンプルは通常のMarkdownリンクを対象とし、画像、HTML直書き、独自コンポーネントは対象外です。最後に実URLを開き、リダイレクト後の言語まで確認すると、リンク先の実在と意図した導線を別々に判定できます。

[PythonのHTMLParser](https://docs.python.org/ja/3/library/html.parser.html)も参照してください。

## ナビゲーションに同じURLがあっても本文の欠落を検出する

ビルド側で検査対象の本文だけをarticle要素で囲みます。日本語から英語へのパス対応はサイトが生成した一覧を使い、未知のURLは変えません。以下では同じリンクが2回現れる場合を試します。

[Counterでの多重集合の比較](https://docs.python.org/ja/3/library/collections.html)で、利用する機能の仕様を確認できます。

空の作業フォルダで次のコードを `lab.py` に保存し、Python 3.13 で `python lab.py` を実行します。

```python
from collections import Counter
from html.parser import HTMLParser
from markdown_it import MarkdownIt
class Body(HTMLParser):
    def __init__(self):
        super().__init__()
        self.depth=self.count=0
        self.links=Counter()
    def handle_starttag(self,tag,attrs):
        if tag=="article":
            self.depth+=1
            self.count+=1
        if tag=="a" and self.depth and "href" in dict(attrs):
            self.links[dict(attrs)["href"]]+=1
    def handle_endtag(self,tag):
        if tag=="article": self.depth-=1
def extract(page):
    p=Body()
    p.feed(page)
    p.close()
    assert p.count==1 and p.depth==0
    return p.links
md=MarkdownIt()
def render(s): return "<article>"+md.render(s)+"</article>"
mapping={"/fees/":"/en/fees/"}
src=extract(render("[料金](/fees/) [再掲](/fees/)"))
want=Counter()
for url,n in src.items(): want[mapping.get(url,url)]+=n
translated=render("[Fees](/en/fees/) [Again](/en/fees/)")
assert extract(translated)==want
built="<nav>"+md.render("[Fees](/en/fees/)")+"</nav>"+render("[Fees](/en/fees/)")
got=extract(built)
assert want-got==Counter({"/en/fees/":1})
print(dict(want-got),dict(got-want))
```

検証結果

```text
{'/en/fees/': 1} {}
```

左が不足、右が余分なリンクです。翻訳段階が通ってHTMLだけ落ちたらテンプレートや変換処理を追います。CIではbuiltに生成ファイルを読み込み、wantとgotが違えば非ゼロで終了します。本文が複数あるサイトでは専用属性で範囲を指定し、例外には対象記事、言語、URL、許容数を持たせます。

関連記事　[翻訳処理の全体像](/insights/copilot-translation-pipeline/)
