---
title: "APIが36件目で429を返したら？ 途中から再開できるバッチの作り方"
description: "47地域の送料照会が36件目で止まる例を使い、入力条件が同じときだけ続きから再開する方法と、呼び出し回数の差を確認します。"
date: "2026-12-22T11:30:00+09:00"
author: gui
image: /images/insights/covers/public-image-cache-and-api-rate-limits-cover-v1.webp
tags: ["HTTP", "バッチ処理", "Python"]
processFigure:
  eyebrow: 構成図
  title: "再開可能な送料照会"
  steps:
    - title: "照会リスト"
      description: "入力条件に版を付ける"
      icon: i-lucide-inbox
    - title: "保存先"
      description: "成功分と次の位置を記録"
      icon: i-lucide-settings
    - title: "再開処理"
      description: "条件が同じなら続きへ"
      icon: i-lucide-check
---

47都道府県の送料を順に調べていて、36件目でリクエスト制限にかかりました。先頭からやり直すと、いちばん利用枠が厳しいときに35件の成功分をもう一度問い合わせることになります。

読み取りAPIを順に呼ぶバッチの担当者が、429の後に別プロセスでも続きから再開できる処理を作ります。

確認日　2026年12月21日

## 失敗した行を飛ばさない

次に試す番号を保存します。取得を始めた時点で番号を進めると、失敗した36件目が抜けます。ここでは実際のAPIを呼ばず、一度だけ429を返す関数を使います。

Python 3.13 で、次のコードを `example.py` に保存し、`python example.py` を実行します。

```python
def audit(resume, changed=False):
    saved = {}
    calls = 0
    failed = False
    version = "A"
    while len(saved) < 47:
        region = len(saved) + 1
        calls += 1
        status = 429 if region == 36 and not failed else 200
        if status == 429:
            failed = True
            current = "B" if changed else "A"
            if not resume or current != version:
                saved.clear()
            version = current
            continue
        saved[region] = (version, region * 10)
    assert set(saved) == set(range(1, 48))
    assert all(v == version for v, _ in saved.values())
    return calls

print(audit(False), audit(True), audit(True, changed=True))
assert audit(True) == 48
```

実行結果

```text
83 48 83
```

先頭からなら36＋47＝83回、続きからなら36＋12＝48回。条件を変えると83回に戻ります。送料照会の合成試験でも83回と48回でした。36件目を含むので残りは12件です。

仕様の確認には[MDNの429応答の解説](https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Status/429)を使います。

## 実際のAPIではすぐに再送しない

このループは回数を比べる実験です。実装ではサーバーが指定する待機時間を確認し、再開可能時刻を保存して処理を終えます。待機時間がないときの上限と再試行回数も決めておきます。

今回の監査では同一監査内の5分以内に1回だけ再開し、商品、原稿、製造条件、在庫を再確認しました。実行をまたぐ場合は成功結果と進捗を同じトランザクションで保存します。並列処理なら連番の代わりに成功した地域IDの集合を持ちます。注文確定など副作用のある操作は、この照会用の方法だけでは二重実行を防げません。

[HTTPの再試行とメソッドの意味](https://www.rfc-editor.org/rfc/rfc9110.html)も参照してください。

## 待機期限を保存して接続を閉じる

定期起動されるジョブを想定し、時刻はUTCの秒で渡します。ここで扱うRetry-Afterは秒数形式だけです。HTTP日時の場合は日付に変換して差を取り、解釈不能なら自動再試行を止めます。

[Retry-Afterの指定形式](https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Headers/Retry-After)、[urllib.requestでのHTTP通信](https://docs.python.org/ja/3/library/urllib.request.html)で、利用する機能の仕様を確認できます。

空の作業フォルダで次のコードを `lab.py` に保存し、Python 3.13 で `python lab.py` を実行します。

```python
import sqlite3
from contextlib import closing
from urllib.error import HTTPError

calls = []
def get(i):
    calls.append(i)
    if calls == [1,2]:
        raise HTTPError("https://example.org",429,"busy",{"Retry-After":"7"},None)
    return i*10

def tick(now, version):
    with closing(sqlite3.connect("job.db")) as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS done(v TEXT,id INT,val INT,PRIMARY KEY(v,id));
        CREATE TABLE IF NOT EXISTS gate(k TEXT PRIMARY KEY, until_s INT);
        """)
        if db.execute("SELECT 1 FROM gate WHERE k='api' AND until_s>?",(now,)).fetchone():
            return "wait"
        for i in range(1,4):
            if db.execute("SELECT 1 FROM done WHERE v=? AND id=?",(version,i)).fetchone():
                continue
            try:
                value = get(i)
            except HTTPError as e:
                if e.code != 429: raise
                with db:
                    db.execute("REPLACE INTO gate VALUES('api',?)",(now+int(e.headers["Retry-After"]),))
                return "pause"
            with db:
                db.execute("INSERT INTO done VALUES(?,?,?)",(version,i,value))
        return "done"
print([tick(t,"v1") for t in (100,106,107)])
assert calls == [1,2,2,3]
print(calls)
```

検証結果

```text
['pause', 'wait', 'done']
[1, 2, 2, 3]
```

106秒ではAPIを呼ばず、107秒で2番をやり直します。

## プロセスを終了してから再開できるか

新しい空のフォルダに `lab.py` をコピーし、末尾の `print([tick` から始まる3行を次の2行に置き換えます。

```python
import sys
print(tick(int(sys.argv[1]), "v1"), calls)
```

同じフォルダで `python lab.py 100`、`python lab.py 106`、`python lab.py 107` を順に実行します。各回でPythonは終了し、次のプロセスに残るのは `job.db` だけです。

```text
pause [1, 2]
wait []
done [2, 3]
```

空のリストは待機中に照会しなかったことを示します。最後の行に1があれば、成功した結果を読み戻せていません。実行場所と入力条件の版を確認してください。

実接続ではgetをタイムアウト付きのurllib.request.urlopenに置き換え、成功応答を検査してから保存します。期限は実際に429を受けた時刻から計算します。入力条件の版を変えても同じAPIの待機期限は共有します。複数の実行元がある場合は起動を直列化してください。

関連記事　[画像配信とAPI制限](/insights/public-image-cache-and-api-rate-limits/)
