---
title: "Vectorizeの検索に古い記事を出さない。D1の公開版と照合する方法"
description: "Vectorizeの候補をD1の公開台帳に照合して、取り下げた記事や改訂前の抜粋を除く方法を、小さなデータで試します。"
date: "{{PUBLISH_DATE}}"
author: gui
image: /images/insights/covers/astro-cloudflare-site-architecture-cover-v2.webp
tags: ["Vectorize", "Cloudflare D1", "サイト内検索"]
processFigure:
  eyebrow: 構成図
  title: "検索候補から公開結果へ"
  steps:
    - title: "索引"
      description: "版付きIDを返す"
      icon: i-lucide-inbox
    - title: "公開台帳"
      description: "文書IDと版で照合"
      icon: i-lucide-settings
    - title: "検索画面"
      description: "公開中の本文だけ表示"
      icon: i-lucide-check
---

記事を非公開にした直後、検索結果に以前の抜粋が残ることがあります。検索用の索引と公開設定が別々に更新される構成では、索引の更新を待つ間にも検索が走るからです。

## 件数が一致しても古いIDを拾う例

記事IDと版番号を組にします。索引は候補のIDを返すだけにし、表示する文字列は照合後に公開用の台帳から取得します。次の例ではどちらも3件ですが、実際に表示できるのは1件です。

Python 3.13 での実行例です。

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE live(doc TEXT PRIMARY KEY,rev INT,title TEXT)")
db.executemany("INSERT INTO live VALUES(?,?,?)",
               [("a",2,"改訂後"),("b",1,"手順"),("d",1,"新着")])
hits = [("a",1), ("c",1), ("b",1)]
expected = set(db.execute("SELECT doc,rev FROM live"))
print("missing", sorted(expected-set(hits)))
print("stale", sorted(set(hits)-expected))
def show():
    return [title for key in hits for title, in db.execute(
        "SELECT title FROM live WHERE doc=? AND rev=?", key)]
assert show() == ["手順"]
db.execute("DELETE FROM live WHERE doc='b'")
assert show() == []
print("after removal", show())
```

実行結果

```text
missing [('a', 2), ('d', 1)]
stale [('a', 1), ('c', 1)]
after removal []
```

aの旧版と非公開のcは除外され、bを取り下げた後は空になります。古いタイトルを隠しても索引の抜粋をそのまま返すと意味がありません。ハイライトやサジェストにも同じ照合を適用します。

## 候補の照合と索引全件の照合を分ける

全件の検査では、公開用D1の883件と専用の索引IDを突き合わせ、旧版2件を検索結果から除外しました。上の集合差を使えるのは全IDがそろうときです。類似検索の上位数件だけを見て残りが未登録だとは判断できません。

本番では候補をまとめて問い合わせ、元の順位に並べ直します。メタデータによる事前絞り込みは無駄な取得を減らしますが、非公開化の直後も考えるなら配信側の公開判定が必要です。照合できないときは古い本文を返さず、検索を一時停止します。

## 参考資料

- [Vectorizeのメタデータ絞り込み](https://developers.cloudflare.com/vectorize/reference/metadata-filtering/)
- [D1のクエリとバッチ実行](https://developers.cloudflare.com/d1/worker-api/d1-database/)
- [Vectorize検索の導入](/insights/cloudflare-vectorize-implementation-guide/)
