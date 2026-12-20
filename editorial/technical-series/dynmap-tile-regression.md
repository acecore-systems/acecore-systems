---
title: "PaperとDynmapの描画テストを自動化する。地形を戻したら地図も元に戻るか"
description: "Minecraftのテスト用ワールドで、ブロック変更と撤去の前後を比較。描画が止まったままの地図を誤って合格にしない方法を紹介します。"
date: "{{PUBLISH_DATE}}"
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

## 途中で変わったことも合格条件にする

同じ描画条件のテスト用ワールドで、変更前・変更後・撤去後の通常タイルを別のフォルダへ保存します。下は比較処理だけを試す例です。画像の代わりに小さなバイト列を使うので、サーバーがなくても試せます。

Python 3.13 での実行例です。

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

## 実ワールドでは何を待つか

試験用の平地で座標と視点を固定し、先に全面描画を終えます。次に同じ高さへ8×8の目立つブロックを置き、対象画像の更新を待ちます。対象が変わる前に安定と判定しないよう、変更検出、描画待ちの解消、連続した再読込での一致の順に確認します。時間切れは失敗です。

ブロック操作はサーバー側の適切な実行スレッドで行い、画像比較は別プロセスへ渡します。PNGの圧縮方法が変わると同じ絵でもファイルは異なります。差が出たらデコード後の画素も比較してください。

## 参考資料

- [Paperのタスク実行とスレッド](https://docs.papermc.io/paper/dev/scheduler/)
- [Dynmapのソースと構成](https://github.com/webbukkit/dynmap)
- [地図タイルの移行](/insights/dynmap-512-migration/)
