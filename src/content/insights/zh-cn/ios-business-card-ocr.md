---
title: 用 iPhone 的名片 OCR 区分总机、直拨与 FAX。将 Vision 识别结果转化为输入候选。
description: 将 Vision 读取到的名片行分类为直拨号码、总机号码和 FAX 的方法。以全角数字和包含多个标题的行为例，说明如何决定人工修正的条件。
date: "2027-01-02T11:30:00+09:00"
author: gui
image: /images/insights/covers/profile-import-draft-boundaries-cover-v1.webp
tags:
  - iOS
  - Vision
  - OCR
processFigure:
  eyebrow: 结构图
  title: 从名片到录入候选
  steps:
    - title: 相机
      description: 对齐名片范围
      icon: i-lucide-inbox
    - title: Vision
      description: 获取识别行和位置
      icon: i-lucide-settings
    - title: 录入界面
      description: 分开候选与待确认项
      icon: i-lucide-check
---

读取名片后数字全部正确，但 FAX 号码却被填入了电话字段。将文字识别与决定对应哪个输入字段的处理分开，便可不重拍同一张照片而改进后者。

构建名片导入界面的人员，需要根据坐标将 Vision 分别识别出的标签与号码关联起来。

确认日期　2026年12月21日

## 首先仅用虚构的识别行尝试分类

假定名片为横向排版，标签与号码位于同一行。统一全角数字，并只采用标签与号码各一行的文本行。以下号码仅作为示例。

在 Python 3.13 中，将下列代码保存至 `example.py`，然后运行 `python example.py`。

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

执行结果

```text
{'代表': ['00-0000-0001'], '直通': ['00-0000-0002'], 'FAX': ['00-0000-0003']}
review ['TEL / FAX 00-0000-0004']
```

总机、直拨与 FAX 会分别成为候选，只有兼用行才处于待确认状态。即使同一标签有多个值，也保持数组形式，不会用最后一个值覆盖。此正则表达式仅限带连字符的示例。

如需确认规格，请使用 [Apple Vision 在图像中进行文字识别](https://developer.apple.com/documentation/vision/recognizing-text-in-images)。

## 如何传递 Vision 的结果

以下示例从已校正方向的 CGImage 中读取识别行。识别在不妨碍界面绘制的位置执行。在2栏布局中，不只保留字符串，还保留每行的 boundingBox，并优先考虑同一栏、同一列的候选。

开发时，我们复核了带职务的姓名、多个号码及取消拍摄，并分发了内部版本。此处的执行结果仅涉及字符串分类。在实际纸面名片上改变倾斜度和照明条件，分别统计号码本身是否正确、以及分配到目标字段是否正确。

以下是供集成使用的摘录内容，上述执行结果中不包含这一部分。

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

也请参阅 [Apple 的 VNRecognizeTextRequest](https://developer.apple.com/documentation/vision/vnrecognizetextrequest)。

## 直拨号码在 FAX 正下方时，如何衡量距离

在 VNDocumentCameraViewController 的完成回调中，取得 scan.imageOfPage(at:)，校正旋转方向后，传入前述 lines。保留每个矩形的 minX、midY 和 height。以下为左侧是标签、右侧是号码的单列名片。

可通过 [VisionKit 文档扫描](https://developer.apple.com/documentation/visionkit/vndocumentcameraviewcontroller) 确认所用功能的规格。

在空的工作文件夹中，将下列代码保存至 `lab.py`，然后在 Python 3.13 中运行 `python lab.py`。

```python
labels=[("FAX",.1,.81,.04),("直通",.1,.75,.04)]
numbers=[("0001",.3,.80,.04),("0002",.3,.75,.04),("0003",.3,.78,.08)]
def match(number):
    digits,x,y,h=number
    hits=[name for name,lx,ly,lh in labels
          if 0<x-lx<.45 and abs(y-ly)<=max(h,lh)*.55]
    return hits[0] if len(hits)==1 else "確認"
result=[(n[0],match(n)) for n in numbers]
assert [v for _,v in result]==["FAX","直通","確認"]
print(result)
```

验证结果

```text
[('0001', 'FAX'), ('0002', '直通'), ('0003', '確認')]
```

高度的0.55倍是测试用的容差范围。第3个号码同时与两行接近，因此不自动填入。在多列名片中，先按各列范围缩小候选范围；如果同一标签仍有多个号码留存，就将其一并送去确认。显示叠加纸面时，将以左下角为原点的矩形转换为距上边缘的距离1−maxY，并加上图像边距。

关联文章　[注册前的草稿确认](/insights/profile-import-draft-boundaries/)
