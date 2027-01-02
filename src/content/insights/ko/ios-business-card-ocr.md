---
title: iPhone 명함 OCR로 대표·직통·FAX를 구분하기. Vision 인식 결과를 입력 후보로 바꾸기
description: Vision으로 읽어 들인 명함 행을 직통·대표·FAX로 분류하는 방법. 전각 숫자나 여러 제목이 있는 행을 예로 들어 수정 조건을 정합니다.
date: "2027-01-02T11:30:00+09:00"
author: gui
image: /images/insights/covers/profile-import-draft-boundaries-cover-v1.webp
tags:
  - iOS
  - Vision
  - OCR
processFigure:
  eyebrow: 구성도
  title: 명함에서 등록 후보로
  steps:
    - title: 카메라
      description: 명함 범위를 맞추기
      icon: i-lucide-inbox
    - title: Vision
      description: 인식 행과 위치 가져오기
      icon: i-lucide-settings
    - title: 등록 화면
      description: 후보와 확인 필요 항목 구분하기
      icon: i-lucide-check
---

명함을 스캔했더니 숫자는 모두 맞았는데 FAX 번호가 전화 항목에 들어갔습니다. 문자를 읽는 처리와 어떤 입력 항목에 대응할지를 결정하는 처리를 분리하면 같은 사진을 다시 찍지 않고도 후자를 개선할 수 있습니다.

명함 가져오기 화면을 만드는 사람은 Vision으로 따로 인식된 라벨과 번호를 좌표로 연결합니다.

확인일 2026년 12월 21일

## 먼저 가상의 인식 행만으로 분류를 시험해 봅니다

가로로 쓰였고 라벨과 번호가 같은 행에 있는 명함을 가정합니다. 전각 숫자를 정렬하고 라벨과 번호가 각각 하나씩 있는 행만 채택합니다. 다음에 나오는 번호는 예시용입니다.

Python 3.13에서 다음 코드를 `example.py`에 저장하고 `python example.py`를 실행합니다.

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

실행 결과

```text
{'代表': ['00-0000-0001'], '直通': ['00-0000-0002'], 'FAX': ['00-0000-0003']}
review ['TEL / FAX 00-0000-0004']
```

대표·직통·FAX는 각각 별도의 후보가 되며 겸용인 행만 확인 대기 상태입니다. 같은 라벨이 여러 개일 때도 배열을 유지하고 마지막 값으로만 덮어쓰지 않습니다. 이 정규식은 하이픈이 있는 예시에만 한정됩니다.

사양 확인에는 [Apple Vision의 이미지 내 문자 인식](https://developer.apple.com/documentation/vision/recognizing-text-in-images)을 사용합니다.

## Vision 결과를 어떻게 전달할까요

아래는 방향을 보정한 CGImage에서 인식 행을 읽는 예시입니다. 인식은 화면 그리기를 방해하지 않는 위치에서 실행합니다. 2단 구성에서는 문자열로만 저장하지 말고 각 행의 boundingBox를 보존해 같은 단·같은 열의 후보를 우선합니다.

개발 단계에서는 직책이 포함된 이름, 여러 개의 번호, 촬영 취소를 점검하고 사내 배포용 빌드를 배포했습니다. 여기에서의 실행 결과는 문자열 분류뿐입니다. 실제 종이 문서에서는 기울기나 조명을 바꾸어 번호 자체의 정확성과 배치 위치의 정확성을 따로 집계합니다.

아래는 통합용 발췌입니다. 위의 실행 결과에는 포함되지 않습니다.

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

[Apple의 VNRecognizeTextRequest](https://developer.apple.com/documentation/vision/vnrecognizetextrequest)도 참조해 주세요.

## FAX 바로 아래에 직통 번호가 있을 때 가까움을 어떻게 측정할까요

VNDocumentCameraViewController의 완료 콜백에서 scan.imageOfPage(at:)를 꺼내 회전을 보정한 뒤 앞의 lines로 전달합니다. 각 직사각형의 minX, midY, height를 보존합니다. 아래는 왼쪽에 라벨, 오른쪽에 번호가 있는 한 열짜리 명함입니다.

[VisionKit 문서 스캔](https://developer.apple.com/documentation/visionkit/vndocumentcameraviewcontroller)으로 사용할 기능의 사양을 확인할 수 있습니다.

빈 작업 폴더에서 다음 코드를 `lab.py`에 저장하고 Python 3.13로 `python lab.py`를 실행합니다.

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

검증 결과

```text
[('0001', 'FAX'), ('0002', '直通'), ('0003', '確認')]
```

높이의 0.55배는 시험용 허용 폭입니다. 3번째는 두 행 모두에 닿으므로 자동 입력을 보류합니다. 여러 열에서는 먼저 열별 범위로 후보를 제한하고 같은 라벨에 여러 번호가 남으면 함께 확인 절차로 넘깁니다. 종이 문서를 겹쳐 표시할 때는 좌하단을 원점으로 하는 직사각형을 상단으로부터의 거리 1−maxY로 변환하고 이미지의 여백을 더합니다.

관련 기사 [등록 전 초안 확인](/insights/profile-import-draft-boundaries/)
