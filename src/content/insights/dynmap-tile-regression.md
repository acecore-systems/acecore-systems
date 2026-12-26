---
title: "PaperとDynmapの描画テストを自動化する。地形を戻したら地図も元に戻るか"
description: "Minecraftのテスト用ワールドで、ブロック変更と撤去の前後を比較。描画が止まったままの地図を誤って合格にしない方法を紹介します。"
date: "2026-12-26T11:30:00+09:00"
author: gui
image: /images/insights/covers/minecraft-latency-investigation-cover-v1.webp
tags: ["Minecraft", "Paper", "Dynmap"]
processFigure:
  eyebrow: 構成図
  title: "描画と復元の照合"
  steps:
    - title: "テストワールド"
      description: "初期描画を保存"
      icon: i-lucide-inbox
    - title: "地形に変更"
      description: "対象タイルの変化を待つ"
      icon: i-lucide-settings
    - title: "地形を復元"
      description: "差分が消えたか再照合"
      icon: i-lucide-check
---

地図の画像を開けても、ブロックを変えた後に古い絵のままなら更新は止まっています。初期状態と復元後だけを比べると、一度も更新されなかった地図まで合格になります。

Paperの地形変更がDynmapへ反映されたか自動判定したい人が、タイルの再圧縮と描画の変化を見分けるテストを作ります。

確認日　2026年12月21日

## 途中で変わったことも合格条件にする

同じ描画条件のテスト用ワールドで、変更前・変更後・撤去後の通常タイルを別のフォルダへ保存します。下は比較処理だけを試す例です。画像の代わりに小さなバイト列を使うので、サーバーがなくても試せます。

Python 3.13 で、次のコードを `example.py` に保存し、`python example.py` を実行します。

```python
from pathlib import Path
from hashlib import sha256
from tempfile import TemporaryDirectory

def snapshot(folder):
    return {p.relative_to(folder).as_posix(): sha256(p.read_bytes()).hexdigest()
            for p in folder.rglob("*.png")}
def diff(a,b):
    return sorted(k for k in a.keys() | b.keys() if a.get(k) != b.get(k))

with TemporaryDirectory() as temp:
    root = Path(temp)
    files = [root/f"{i}.png" for i in range(3)]
    for p in files:
        p.write_bytes(b"original")
    before = snapshot(root)
    assert before
    for p in files[:2]:
        p.write_bytes(b"changed")
    middle = snapshot(root)
    for p in files[:2]:
        p.write_bytes(b"original")
    after = snapshot(root)
    assert diff(before,middle) == ["0.png","1.png"]
    assert before == after
    print(diff(before,middle), diff(before,after))
```

実行結果

```text
['0.png', '1.png'] []
```

変更対象の2枚だけが変わり、復元後の差分は空です。実際の隔離試験でも、Paper 1.21.4と26.2で64ブロックを変更し、通常タイル2枚の変化と撤去後の一致を確認しました。タイルの枚数は地形の位置や描画範囲で変わります。

仕様の確認には[Paperのタスク実行とスレッド](https://docs.papermc.io/paper/dev/scheduler/)を使います。

## 実ワールドでは何を待つか

試験用の平地で座標と視点を固定し、先に全面描画を終えます。次に同じ高さへ8×8の目立つブロックを置き、対象画像の更新を待ちます。対象が変わる前に安定と判定しないよう、変更検出、描画待ちの解消、連続した再読込での一致の順に確認します。時間切れは失敗です。

ブロック操作はサーバー側の適切な実行スレッドで行い、画像比較は別プロセスへ渡します。PNGの圧縮方法が変わると同じ絵でもファイルは異なります。差が出たらデコード後の画素も比較してください。

[Dynmapのソースと構成](https://github.com/webbukkit/dynmap)も参照してください。

## PNGを画素に戻してから2回続けて一致するのを待つ

python -m pip install Pillow で準備します。対象は固定した昼マップとズームの1タイルです。描画待ち件数とタイルを同じタイミングで取得できる想定で、先にメモリ上のPNGで判定を試します。

[Dynmapの操作コマンド](https://github.com/webbukkit/dynmap/wiki/Commands)、[Pillowでの画像読み込み](https://pillow.readthedocs.io/en/stable/reference/Image.html)で、利用する機能の仕様を確認できます。

空の作業フォルダで次のコードを `lab.py` に保存し、Python 3.13 で `python lab.py` を実行します。

```python
from io import BytesIO
from PIL import Image
from hashlib import sha256
def tile(color,level):
    b=BytesIO()
    Image.new("RGB",(32,32),color).save(b,"PNG",compress_level=level)
    return b.getvalue()
def pixels(data):
    with Image.open(BytesIO(data)) as image:
        return image.size,sha256(image.convert("RGBA").tobytes()).digest()
def wait(samples,previous):
    last=None
    for n,(jobs,data) in enumerate(samples,1):
        current=pixels(data)
        if jobs or current==previous:
            last=None
            continue
        if current==last: return n,current
        last=current
    raise TimeoutError
a,b,c=tile("green",0),tile("red",6),tile("green",9)
assert a!=c and pixels(a)==pixels(c)
n,changed=wait([(0,a),(1,b),(0,b),(0,b)],pixels(a))
m,restored=wait([(0,b),(0,a),(0,c)],changed)
assert restored==pixels(a)
print(n,m,restored==pixels(a))
try: wait([(0,a)]*4,pixels(a))
except TimeoutError: print("unchanged")
else: raise AssertionError
```

検証結果

```text
4 3 True
unchanged
```

変更は4回目、復元は3回目で確定します。実サーバーでは隔離したテストワールドで、見える位置のブロック状態とタイルを保存し、サーバースレッド上で目印を置きます。別プロセスで毎秒1回、最大60回まで監視し、失敗時もfinallyから元のブロック状態に戻す処理を予約します。復元後は変更時の画素を基準にもう一度待ちます。画像だけでは描画待ち件数は分からないため、取得不能なら未確認として記録します。

関連記事　[地図タイルの移行](/insights/dynmap-512-migration/)
