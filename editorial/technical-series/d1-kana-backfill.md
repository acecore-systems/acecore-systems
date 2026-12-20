---
title: "ふりがな検索を後付けする。Cloudflare D1で手入力を残す分割更新"
description: "読み仮名を検索用に追加するときの分割更新を1,001件で検証。辞書による補完と担当者が直した読みを両立させる方法を紹介します。"
date: "{{PUBLISH_DATE}}"
author: gui
image: /images/insights/covers/profile-import-draft-boundaries-cover-v1.webp
tags: ["Cloudflare D1", "日本語検索", "データ移行"]
processFigure:
  eyebrow: 構成図
  title: "手入力を守る補完処理"
  steps:
    - title: "登録・改名"
      description: "名前の変更を検知"
      icon: i-lucide-inbox
    - title: "辞書と補完ジョブ"
      description: "未処理の名前だけ読む"
      icon: i-lucide-settings
    - title: "検索用の読み"
      description: "手入力を優先する"
      icon: i-lucide-check
---

取引先の「東」を「あずま」と訂正した翌朝、自動補完で「ひがし」に戻ったら困ります。既存の名簿に読みを追加するときは、読みを誰が決めたかも保存しておきます。

既存の顧客検索にふりがなを追加する人向けです。移行ジョブと編集画面が同時に同じ行を触っても、人が直した読みを優先できるようにします。

確認日　2026年12月21日

## 辞書を引く前後に名前が変わる

自動で補った時点の名前を based_on に保存します。自動処理の途中で担当者が修正する場合に備え、書き込み時にも手動フラグと元の名前を確認します。

Python 3.13 で、次のコードを `example.py` に保存し、`python example.py` を実行します。

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE person(id INTEGER PRIMARY KEY,name,kana,based_on,manual)")
db.executemany("INSERT INTO person VALUES(?,?,NULL,NULL,0)",
               [(n, "東") for n in range(1001)])
def fill():
    rows = db.execute("""SELECT id,name FROM person WHERE manual=0
        AND based_on IS NOT name ORDER BY id LIMIT 1000""").fetchall()
    for key, name in rows:
        kana = {"東":"ひがし", "西":"にし"}.get(name)
        db.execute("""UPDATE person SET kana=?,based_on=?
            WHERE id=? AND name=? AND manual=0""", (kana,name,key,name))
    return len(rows)
print(fill(), fill(), fill())
db.execute("UPDATE person SET manual=1,kana='あずま' WHERE id=0")
db.execute("UPDATE person SET name='西' WHERE id=1")
assert fill() == 1
print(db.execute("SELECT kana FROM person ORDER BY id LIMIT 2").fetchall())
```

実行結果

```text
1000 1 0
[('あずま',), ('にし',)]
```

最初の3回は1,000件、1件、0件。改名後は1件だけ再処理し、手修正は「あずま」のままです。辞書にない名前も処理済みにするため、未登録の読みは別の一覧で確認します。辞書を更新したら辞書の版も条件に加えます。

仕様の確認には[D1のクエリとバッチ実行](https://developers.cloudflare.com/d1/worker-api/d1-database/)を使います。

## 本番で一度に何件処理するか

検証用D1では顧客と会社を各1,001件用意し、Cronの2回で補完できました。例の1,000件は境界を試す値です。実装では行ごとに通信せず、書き込みを小分けにまとめて実行時間を測ります。最後に検索欄で手入力と自動入力の両方を引き、未処理件数も確認します。

[D1の索引設計](https://developers.cloudflare.com/d1/best-practices/use-indexes/)も参照してください。

## 辞書を引いた直後に担当者が編集する試験

次のローカルD1では、読み取りと書き込みの間に手修正を差し込みます。ジョブは名前だけでなく更新番号も覚えておき、どちらかが変わったら書き込みを見送ります。

[Cron Triggersの設定](https://developers.cloudflare.com/workers/configuration/cron-triggers/)、[D1のプレースホルダー](https://developers.cloudflare.com/d1/worker-api/prepared-statements/)で、利用する機能の仕様を確認できます。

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
    "CREATE TABLE person(id INTEGER PRIMARY KEY,name TEXT,kana TEXT,manual INT,version INT)",
  ).run();
  await sql(
    "INSERT INTO person VALUES(1,'東',NULL,0,1),(2,'西',NULL,0,1)",
  ).run();
  const snapshot = await sql(
    "SELECT id,name,version FROM person WHERE manual=0 ORDER BY id",
  ).all();
  await sql(
    "UPDATE person SET manual=1,kana='あずま',version=version+1 WHERE id=1",
  ).run();
  const dict = new Map([
    ["東", "ひがし"],
    ["西", "にし"],
  ]);
  const updates = snapshot.results.map((r) =>
    sql(
      "UPDATE person SET kana=?,version=version+1 WHERE id=? AND manual=0 AND name=? AND version=?",
    ).bind(dict.get(r.name), r.id, r.name, r.version),
  );
  const changes = (await db.batch(updates)).map((x) => x.meta.changes);
  assert.deepEqual(changes, [0, 1]);
  await sql("CREATE INDEX kana_lookup ON person(kana)").run();
  assert.equal(
    await sql("SELECT id FROM person WHERE kana=?").bind("あずま").first("id"),
    1,
  );
  console.log("updated", changes.join(","));
} finally {
  await mf.dispose();
}
```

検証結果

```text
updated 0,1
```

最初の0は正常です。競合した行は再取得し、手動に切り替わった行は対象から外します。サンプルは辞書にある名前だけを扱います。未知語は bind に undefined を渡さず、確認待ちとして記録します。検索はひらがなの完全一致から始め、濁点やカタカナを統一するときは検索語と保存列を一緒に変えます。

関連記事　[手入力を残すデータ取り込み](/insights/profile-import-draft-boundaries/)
