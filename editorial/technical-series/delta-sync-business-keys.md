---
title: "CSVの差分同期で何を比較する？ 取得日時と業務データを切り分ける"
description: "毎日更新されるCSVから新規行と訂正だけを送る方法。取得日時の変更、欠落した行、同じデータの再実行を例に解説します。"
date: "{{PUBLISH_DATE}}"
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

## 行が同じことと、値が同じこと

元データ側で変わらない施設IDを照合キーにします。名前は訂正されるので比較対象です。表の列順や取得日時は送信判定から外しますが、調査のため原本には残します。

Python 3.13 での実行例です。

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

## 受領確認が返らない日

送信と台帳更新の間で停止したら、次回も同じ差分が出ます。送信先では元IDと変更の版を一緒に記録し、同じ版の再送で履歴を増やさない設計にします。名前の正規化規則を変えた日には、送信せず件数を先に比較します。

実際の収集ツールでも取得日時や原本のハッシュだけの変化を除き、随時実行と定期処理の同時書き込みを防ぐ変更を試しました。この例が検証するのは差分判定です。無人運転の継続や外部サイトからの取得成功は別に測ります。

## 参考資料

- [SQLiteのUPSERT](https://www.sqlite.org/lang_upsert.html)
- [SQLiteのトランザクション](https://www.sqlite.org/lang_transaction.html)
- [公開データの再取り込み](/insights/public-register-snapshot-review/)
