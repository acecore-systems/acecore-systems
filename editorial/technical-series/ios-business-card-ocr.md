---
title: "iPhoneの名刺OCRで代表・直通・FAXを分ける。Visionの認識結果を入力候補に変える"
description: "Visionで読み取った名刺の行を、直通・代表・FAXに分類する方法。全角の数字や複数の見出しがある行を例に手直しの条件を決めます。"
date: "{{PUBLISH_DATE}}"
author: gui
image: /images/insights/covers/profile-import-draft-boundaries-cover-v1.webp
tags: ["iOS", "Vision", "OCR"]
processFigure:
  eyebrow: 構成図
  title: "名刺から登録候補へ"
  steps:
    - title: "カメラ"
      description: "名刺の範囲をそろえる"
      icon: i-lucide-inbox
    - title: "Vision"
      description: "認識行と位置を取得"
      icon: i-lucide-settings
    - title: "登録画面"
      description: "候補と要確認を分ける"
      icon: i-lucide-check
---

名刺を読み取ったら数字はすべて合っているのに、FAX番号が電話欄に入った。文字を読む処理と、どの入力欄に対応するかを決める処理を分けると、同じ写真を撮り直さずに後者を改善できます。

## まず架空の認識行だけで分類を試す

横書きでラベルと番号が同じ行にある名刺を想定します。全角数字をそろえ、ラベルと番号が一つずつの行だけを採用します。次の番号は例示用です。

Python 3.13 での実行例です。

```python
import re, unicodedata
rows = ["代表 ００-００００-０００１","直通 00-0000-0002",
        "FAX 00-0000-0003","TEL / FAX 00-0000-0004"]
by_label, review = {}, []
for raw in rows:
    line = unicodedata.normalize("NFKC", raw).upper()
    labels = re.findall("直通|代表|FAX|TEL", line)
    numbers = re.findall(r"(?<!\d)0\d{1,3}-\d{1,4}-\d{4}(?!\d)", line)
    if len(labels) == len(numbers) == 1:
        by_label.setdefault(labels[0], []).append(numbers[0])
    else:
        review.append(line)
assert len(review) == 1 and by_label["直通"] == ["00-0000-0002"]
print(by_label)
print("review", review)
```

実行結果

```text
{'代表': ['00-0000-0001'], '直通': ['00-0000-0002'], 'FAX': ['00-0000-0003']}
review ['TEL / FAX 00-0000-0004']
```

代表・直通・FAXは別々の候補になり、兼用の行だけが確認待ちです。同じラベルが複数あるときも配列を保ち、最後の値だけで上書きしません。この正規表現はハイフン付きの例に限っています。

## Visionの結果をどう渡すか

下は向きを補正したCGImageから認識行を読む例です。認識は画面描画を妨げない場所で実行します。2段組では文字列だけにせず、各行の boundingBox を残して同じ段・同じ列の候補を優先します。

開発時には役職付き氏名、複数の番号、撮影キャンセルを見直し、社内向けビルドを配布しました。ここでの実行結果は文字列の分類だけです。紙面では傾きや照明を変え、番号自体の正しさと、配置先の正しさを別に数えます。

以下は組み込み用の抜粋です。上の実行結果には含みません。

```swift
import Vision
import CoreGraphics

func lines(_ image: CGImage) throws -> [(String, CGRect)] {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["ja-JP", "en-US"]
    try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
    return (request.results ?? []).compactMap { row in
        guard let best = row.topCandidates(1).first else { return nil }
        return (best.string, row.boundingBox)
    }
}
```

## 参考資料

- [Apple Visionによる画像内の文字認識](https://developer.apple.com/documentation/vision/recognizing-text-in-images)
- [AppleのVNRecognizeTextRequest](https://developer.apple.com/documentation/vision/vnrecognizetextrequest)
- [登録前の下書き確認](/insights/profile-import-draft-boundaries/)
