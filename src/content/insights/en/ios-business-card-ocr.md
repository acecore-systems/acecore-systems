---
title: Separating main, direct, and fax numbers with iPhone business card OCR. Turning Vision recognition results into input candidates.
description: How to classify lines from a business card read with Vision into direct, main, and fax numbers. Using lines with full-width digits and multiple labels as examples, this defines when manual correction is needed.
date: "2027-01-02T11:30:00+09:00"
author: gui
image: /images/insights/covers/profile-import-draft-boundaries-cover-v1.webp
tags:
  - iOS
  - Vision
  - OCR
processFigure:
  eyebrow: Overview diagram
  title: From business card to registration candidates
  steps:
    - title: Camera
      description: Align the business card area
      icon: i-lucide-inbox
    - title: Vision
      description: Get recognized lines and positions
      icon: i-lucide-settings
    - title: Registration screen
      description: Separate candidates from items requiring review
      icon: i-lucide-check
---

When I scanned a business card, all the digits were correct, but the fax number ended up in the phone field. If you separate the process that reads the characters from the process that decides which input field each one belongs to, you can improve the latter without retaking the same photo.

The person building the business card capture screen links labels and numbers recognized separately by Vision using their coordinates.

Last reviewed: 2026-12-21

## First, try classification with fictional recognized lines only

Assume a horizontally oriented business card where the label and number are on the same line. Normalize full-width digits, and only use lines with one label and one number. The following numbers are illustrative examples.

With Python 3.13, save the following code to `example.py` and run `python example.py`.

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

Run result

```text
{'代表': ['00-0000-0001'], '直通': ['00-0000-0002'], 'FAX': ['00-0000-0003']}
review ['TEL / FAX 00-0000-0004']
```

Main, direct, and fax numbers become separate candidates, and only shared lines are flagged for confirmation. When the same label appears multiple times, the array is preserved and not overwritten with only the last value. This regular expression is limited to hyphenated examples.

For the specification, see [Text recognition in images with Apple Vision](https://developer.apple.com/documentation/vision/recognizing-text-in-images).

## How to pass Vision results

Below is an example of reading recognized lines from a CGImage with its orientation corrected. Run recognition in a place that does not block screen drawing. In a 2-column layout, do not keep only the strings; keep each line's boundingBox and prioritize candidates in the same column block and column.

During development, we reviewed cases such as names with job titles, multiple numbers, and cancelled captures, and distributed an internal build. The run result here covers only string classification. On paper cards, vary the tilt and lighting, and count separately whether the number itself is correct and whether it was assigned to the right field.

The following is an excerpt for integration. It is not included in the run result above.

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

See also [Apple's VNRecognizeTextRequest](https://developer.apple.com/documentation/vision/vnrecognizetextrequest).

## How to measure closeness when a direct number is right below the fax number

In VNDocumentCameraViewController's completion callback, retrieve scan.imageOfPage(at:), correct the rotation, and pass the result to the lines from the previous example. Keep each rectangle's minX, midY, and height. Below is a single-column business card with labels on the left and numbers on the right.

You can check the specification for the features used in [Document scanning with VisionKit](https://developer.apple.com/documentation/visionkit/vndocumentcameraviewcontroller).

In an empty working folder, save the following code to `lab.py` and run `python lab.py` with Python 3.13.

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

Verification result

```text
[('0001', 'FAX'), ('0002', '直通'), ('0003', '確認')]
```

0.55 times the height is the tolerance used for the test. Candidate number 3 reaches both lines, so automatic entry is deferred. For multiple columns, first limit candidates by column range, and if multiple numbers remain for the same label, send them together for confirmation. When overlaying paper cards for display, convert rectangles with a bottom-left origin to a distance from the top edge, 1−maxY, and add the image margin.

Related article [Draft review before registration](/insights/profile-import-draft-boundaries/)
