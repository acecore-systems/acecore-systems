---
title: "予約の空き枠を計算する。スタッフの予定とメニュー別の同時受付上限を両立する方法"
description: "スタッフの空きと同時受付上限を両立する予約判定。終了と開始が重なる境界や部分重複を、時刻順の集計で確かめます。"
date: "{{PUBLISH_DATE}}"
author: gui
image: /images/insights/covers/private-dashboard-access-and-aggregation-cover-v1.webp
tags: ["予約システム", "アルゴリズム", "Python"]
processFigure:
  eyebrow: 構成図
  title: "予約可能な区間の判定"
  steps:
    - title: "希望枠"
      description: "開始・終了と担当者"
      icon: i-lucide-inbox
    - title: "既存予約"
      description: "同じ担当者と重なるか"
      icon: i-lucide-settings
    - title: "メニューの定員"
      description: "時間帯ごとの最大数を確認"
      icon: i-lucide-check
---

10時から11時の間に30分の予約が2件あります。片方が10時半に終わり、もう片方が10時半に始まるなら、同時に使う設備は一つです。重なる予約の総件数で判定すると、空いている枠まで閉じてしまいます。

## 終了時刻は次の人が使える境界とする

同じメニューの予約を午前10時からの経過分で表します。希望枠と重なる部分だけに切り詰め、開始で1を足し、終了で1を引きます。同じ時刻なら終了を先に扱います。

Python 3.13 での実行例です。

```python
def available(start, end, staff, cap, bookings):
    if end <= start or cap < 1:
        return False
    changes = []
    for left, right, who in bookings:
        a, b = max(left, start), min(right, end)
        if a >= b:
            continue
        if who == staff:
            return False
        changes.extend([(a, 1), (b, -1)])
    used = 1  # 今回の希望枠
    for _, delta in sorted(changes):
        used += delta
        if used > cap:
            return False
    return True

booked = [(0,30,"A"), (30,60,"B")]
cases = [(0,60,"C",2), (0,60,"C",1), (25,40,"A",2), (30,60,"A",2)]
result = [available(*c, booked) for c in cases]
assert result == [True,False,False,True]
print(result)
```

実行結果

```text
[True, False, False, True]
```

上限2ならCは1時間担当でき、上限1では担当できません。Aの10時25分開始は既存予約と重なり、10時30分なら引き継げます。予約をn件とすると、時刻の並べ替えにかかる計算量は O(n log n) です。

## 最後の1枠を同時に申し込まれたら

空き枠表示だけでは、二人が同じ残り枠を見て申し込めます。保存時には同じ設備群を使う書き込みを直列化し、最新の予約を読み直してから追加します。別々の接続から同時に申し込み、一方だけが成功するか試してください。

この例が検証したのは時間の計算です。実際の店舗では別メニューを担当中のスタッフもいるため、全メニューの担当者制約を先に判定し、設備の上限は共有する設備ごとに集計します。休憩や片付けの時間も占有区間に含めます。

## 参考資料

- [PostgreSQLの範囲型と重複判定](https://www.postgresql.org/docs/current/rangetypes.html)
- [SQLiteのトランザクション](https://www.sqlite.org/lang_transaction.html)
- [確定後の状態確認](/insights/commerce-state-readback/)
