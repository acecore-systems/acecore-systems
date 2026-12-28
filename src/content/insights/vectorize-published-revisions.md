---
title: "Vectorizeの検索に古い記事を出さない。D1の公開版と照合する方法"
description: "Vectorizeの候補をD1の公開台帳に照合して、取り下げた記事や改訂前の抜粋を除く方法を、小さなデータで試します。"
date: "2026-12-28T11:30:00+09:00"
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

Vectorizeで記事検索を作る人が、検索順位を保ちながら非公開記事と旧版を取り除く処理を実装します。

確認日　2026年12月21日

## 件数が一致しても古いIDを拾う例

記事IDと版番号を組にします。索引は候補のIDを返すだけにし、表示する文字列は照合後に公開用の台帳から取得します。次の例ではどちらも3件ですが、実際に表示できるのは1件です。

Python 3.13 で、次のコードを `example.py` に保存し、`python example.py` を実行します。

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

仕様の確認には[Vectorizeのメタデータ絞り込み](https://developers.cloudflare.com/vectorize/reference/metadata-filtering/)を使います。

## 候補の照合と索引全件の照合を分ける

全件の検査では、公開用D1の883件と専用の索引IDを突き合わせ、旧版2件を検索結果から除外しました。上の集合差を使えるのは全IDがそろうときです。類似検索の上位数件だけを見て残りが未登録だとは判断できません。

本番では候補をまとめて問い合わせ、元の順位に並べ直します。メタデータによる事前絞り込みは無駄な取得を減らしますが、非公開化の直後も考えるなら配信側の公開判定が必要です。照合できないときは古い本文を返さず、検索を一時停止します。

[D1のクエリとバッチ実行](https://developers.cloudflare.com/d1/worker-api/d1-database/)も参照してください。

## 検索結果を一度のSQLで公開データに引き直す

索引のIDを記事と版の組み合わせに固定します。Workerで const { matches } = await env.INDEX.query(embedding, { topK: 8 }) として得た配列を渡す想定です。埋め込みは登録時と同じモデルを使います。以下ではその応答だけを固定し、公開専用の表をローカルD1に用意します。

[Vectorizeの初期設定](https://developers.cloudflare.com/vectorize/get-started/intro/)、[D1のプレースホルダー](https://developers.cloudflare.com/d1/worker-api/prepared-statements/)で、利用する機能の仕様を確認できます。

空のフォルダで `npm init -y`、`npm install --save-exact miniflare@4.20260722.0` を順に実行します。Node.js 24 で次のコードを `lab.mjs` に保存し、`node lab.mjs` でローカル環境を起動します。Cloudflareへのデプロイは不要です。

```javascript
import { Miniflare } from "miniflare";
import assert from "node:assert/strict";
const mf = new Miniflare({
  modules: true,
  script: "export default {fetch(){return new Response()}}",
  compatibilityDate: "2025-06-01",
  d1Databases: ["DB"],
});
try {
  const db = await mf.getD1Database("DB");
  const sql = (text) => db.prepare(text);
  await sql(
    "CREATE TABLE live(doc TEXT PRIMARY KEY, vector_id TEXT UNIQUE, title TEXT)",
  ).run();
  await sql("INSERT INTO live VALUES('a','a:2','A'),('b','b:1','B')").run();
  async function hydrate(matches) {
    const ids = [...new Set(matches.map((m) => m.id))];
    if (!ids.length) return [];
    const marks = ids.map(() => "?").join(",");
    const { results } = await sql(
      "SELECT vector_id,title FROM live WHERE vector_id IN (" + marks + ")",
    )
      .bind(...ids)
      .all();
    const lookup = new Map(results.map((r) => [r.vector_id, r.title]));
    return ids.filter((id) => lookup.has(id)).map((id) => lookup.get(id));
  }
  const hits = ["c:1", "b:1", "a:1", "b:1", "a:2"].map((id) => ({ id }));
  assert.deepEqual(await hydrate(hits), ["B", "A"]);
  await sql("DELETE FROM live WHERE doc='b'").run();
  assert.deepEqual(await hydrate([]), []);
  console.log(await hydrate(hits));
} finally {
  await mf.dispose();
}
```

検証結果

```text
[ 'A' ]
```

Bが消え、Aだけが残ります。IN句の戻り順は信用せず、候補の並びから結果を組み立てます。公開表を先に差し替え、新版の索引登録が済むまでは検索漏れを許す設計です。公開取り消し時は検索キャッシュも破棄します。会員限定なら公開表と分け、閲覧権限をSQLの条件に加えてください。

関連記事　[Vectorize検索の導入](/insights/cloudflare-vectorize-implementation-guide/)
