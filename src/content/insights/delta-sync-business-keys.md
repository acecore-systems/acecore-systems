---
title: "CSVの差分同期で何を比較する？ 取得日時と業務データを切り分ける"
description: "毎日更新されるCSVから新規行と訂正だけを送る方法。取得日時の変更、欠落した行、同じデータの再実行を例に解説します。"
date: "2026-12-29T11:30:00+09:00"
author: gui
image: /images/insights/covers/private-dashboard-access-and-aggregation-cover-v1.webp
tags: ["Python", "CSV", "データ同期"]
processFigure:
  eyebrow: 構成図
  title: "原本と送信台帳の関係"
  steps:
    - title: "取得元"
      description: "原本と取得日時を保管"
      icon: i-lucide-inbox
    - title: "差分判定"
      description: "固定IDで業務項目を比較"
      icon: i-lucide-settings
    - title: "送信先"
      description: "反映確認後に台帳を更新"
      icon: i-lucide-check
---

ファイルは毎日更新されるのに、実際に変わったのは取得日時だけ。原本のハッシュで送信を決めると、毎朝すべての行が更新対象になります。

CSVを外部システムへ同期する人が、更新を取りこぼさずに同じ変更を再送できる仕組みを作ります。

確認日　2026年12月21日

## 行が同じことと、値が同じこと

元データ側で変わらない施設IDを照合キーにします。名前は訂正されるので比較対象です。表の列順や取得日時は送信判定から外しますが、調査のため原本には残します。

Python 3.13 で、次のコードを `example.py` に保存し、`python example.py` を実行します。

```python
import csv, io
def parse(text):
    rows = {}
    for r in csv.DictReader(io.StringIO(text)):
        key = r["id"].strip()
        if not key or key in rows:
            raise ValueError("missing or repeated id")
        rows[key] = (r["name"].strip(), r["area"].strip())
    return rows
old = parse("id,name,area,at\n01,A,東,月\n02,B,西,月\n04,D,北,月")
new = parse("id,name,area,at\n01,A,東,火\n02,B,南,火\n03,C,西,火")
def diff():
    return [k for k in new if old.get(k) != new[k]]
print("send", diff(), "review", sorted(old.keys()-new.keys()))
assert diff() == ["02","03"]
for k in diff():  # 模擬の受領確認
    old[k] = new[k]
assert diff() == []
print("repeat", diff())
```

実行結果

```text
send ['02', '03'] review ['04']
repeat []
```

01は時刻だけ変わり、02は訂正、03は新規です。見つからなくなった04は確認待ちに残します。ページの途中で取得が止まった日にも、残りの施設を削除せずに済みます。

仕様の確認には[SQLiteのUPSERT](https://www.sqlite.org/lang_upsert.html)を使います。

## 受領確認が返らない日

送信と台帳更新の間で停止したら、次回も同じ差分が出ます。送信先では元IDと変更の版を一緒に記録し、同じ版の再送で履歴を増やさない設計にします。名前の正規化規則を変えた日には、送信せず件数を先に比較します。

実際の収集ツールでも取得日時や原本のハッシュだけの変化を除き、随時実行と定期処理の同時書き込みを防ぐ変更を試しました。この例が検証するのは差分判定です。無人運転の継続や外部サイトからの取得成功は別に測ります。

[SQLiteのトランザクション](https://www.sqlite.org/lang_transaction.html)も参照してください。

## 差分と送信待ちを一緒に保存する

単一の取込処理から、受信側に順番に届ける例です。元の状態に戻す変更も履歴に残すため、内容のハッシュだけで重複を判断すると困ります。A→B→Aを三つの版に分けます。

[PythonのCSV読み込み](https://docs.python.org/ja/3/library/csv.html)で、利用する機能の仕様を確認できます。

空の作業フォルダで次のコードを `lab.py` に保存し、Python 3.13 で `python lab.py` を実行します。

```python
import csv, sqlite3, io
db = sqlite3.connect(":memory:")
remote = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE current(id TEXT PRIMARY KEY,name TEXT,rev INT);
CREATE TABLE pending(id TEXT,rev INT,name TEXT,PRIMARY KEY(id,rev));
""")
remote.execute("CREATE TABLE history(id TEXT,rev INT,name TEXT,PRIMARY KEY(id,rev))")
def ingest(source):
    with db:
        for row in csv.DictReader(io.StringIO(source)):
            key,name = row["id"],row["name"].strip()
            old = db.execute("SELECT name,rev FROM current WHERE id=?",(key,)).fetchone()
            if old and old[0] == name: continue
            rev = old[1]+1 if old else 1
            db.execute("REPLACE INTO current VALUES(?,?,?)",(key,name,rev))
            db.execute("INSERT INTO pending VALUES(?,?,?)",(key,rev,name))
def send(drop_ack):
    for record in db.execute("SELECT * FROM pending ORDER BY id,rev").fetchall():
        with remote:
            remote.execute("INSERT INTO history VALUES(?,?,?) ON CONFLICT(id,rev) DO NOTHING",record)
        if drop_ack: return
        with db:
            db.execute("DELETE FROM pending WHERE id=? AND rev=?",record[:2])
ingest("id,name,time\n01,A,1\n01,A,2\n01,B,3\n01,A,4")
send(True)
send(False)
rows = remote.execute("SELECT rev,name FROM history ORDER BY rev").fetchall()
assert rows == [(1,"A"),(2,"B"),(3,"A")]
print(rows)
```

検証結果

```text
[(1, 'A'), (2, 'B'), (3, 'A')]
```

1件目の受理直後に通信が切れた状態を作りました。再送しても履歴は3行です。受信側で現在値も更新するなら、履歴追加と同じ取引内で受信版が現在版より大きいときだけ上書きします。元IDは文字列で読み、先頭の0を保ちます。欠落行を削除と解釈するのは全件取得を検証できる場合に限ります。

関連記事　[公開データの再取り込み](/insights/public-register-snapshot-review/)
