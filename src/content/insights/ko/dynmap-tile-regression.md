---
title: Paper와 Dynmap 렌더링 테스트 자동화. 지형을 되돌리면 지도도 원래대로 돌아올까
description: Minecraft 테스트용 월드에서 블록 변경 및 제거 전후를 비교합니다. 렌더링이 멈춘 채인 지도를 잘못 통과시키지 않는 방법을 소개합니다.
date: "2026-12-26T11:30:00+09:00"
author: gui
image: /images/insights/covers/minecraft-latency-investigation-cover-v1.webp
tags:
  - Minecraft
  - Paper
  - Dynmap
processFigure:
  eyebrow: 구성도
  title: 렌더링과 복원 대조
  steps:
    - title: 테스트 월드
      description: 초기 렌더링 저장
      icon: i-lucide-inbox
    - title: 지형 변경
      description: 대상 타일 변경 대기
      icon: i-lucide-settings
    - title: 지형 복원
      description: 차분이 사라졌는지 재대조
      icon: i-lucide-check
---

지도 이미지를 열어도 블록을 변경한 뒤에도 오래된 그림 그대로라면 업데이트가 멈춘 것입니다. 초기 상태와 복원 후만 비교하면 한 번도 업데이트되지 않은 지도까지 통과하게 됩니다.

Paper의 지형 변경이 Dynmap에 반영되었는지 자동 판정하고 싶은 사람을 위해, 타일의 재압축과 렌더링 변화를 구분하는 테스트를 만듭니다.

확인일 2026년 12월 21일

## 중간에 변경된 것도 합격 조건으로 삼기

동일한 렌더링 조건의 테스트용 월드에서 변경 전·변경 후·제거 후의 일반 타일을 별도 폴더에 저장합니다. 아래는 비교 처리만 시험해 보는 예시입니다. 이미지 대신 작은 바이트 열을 사용하므로 서버가 없어도 시험해 볼 수 있습니다.

Python 3.13으로 다음 코드를 `example.py`에 저장하고 `python example.py`를 실행합니다.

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

실행 결과

```text
['0.png', '1.png'] []
```

변경 대상인 2장의 타일만 변경되고 복원 후 차분은 비어 있습니다. 실제 격리 시험에서도 Paper 1.21.4와 26.2에서 64개의 블록을 변경하고 일반 타일 2장의 변화와 제거 후 일치를 확인했습니다. 타일 수는 지형의 위치나 렌더링 범위에 따라 달라집니다.

사양 확인에는 [Paper의 작업 실행과 스레드](https://docs.papermc.io/paper/dev/scheduler/)를 사용합니다.

## 실제 월드에서는 무엇을 기다리는가

시험용 평지에서 좌표와 시점을 고정하고 먼저 전체 렌더링을 완료합니다. 다음으로 같은 높이에 8×8 크기의 눈에 띄는 블록을 배치하고 대상 이미지의 업데이트를 기다립니다. 대상이 변경되기 전에 안정되었다고 판정하지 않도록 변경 감지, 렌더링 대기 해소, 연속 재로드 시 일치 여부 순으로 확인합니다. 시간 초과는 실패로 처리합니다.

블록 조작은 서버 측의 적절한 실행 스레드에서 수행하고 이미지 비교는 별도 프로세스로 넘깁니다. PNG 압축 방식이 달라지면 같은 그림이라도 파일은 달라집니다. 차이가 나타나면 디코딩 후 픽셀도 비교해 주세요.

[Dynmap의 소스와 구성](https://github.com/webbukkit/dynmap)도 참조해 주세요.

## PNG를 픽셀로 되돌린 뒤 2회 연속 일치할 때까지 대기하기

python -m pip install Pillow를 이용해 준비합니다. 대상은 고정된 낮 지도와 줌의 1 타일입니다. 렌더링 대기 개수와 타일을 동일한 시점에 가져올 수 있다고 가정하고 먼저 메모리상의 PNG로 판정을 시험합니다.

[Dynmap의 조작 명령](https://github.com/webbukkit/dynmap/wiki/Commands), [Pillow에서의 이미지 로드](https://pillow.readthedocs.io/en/stable/reference/Image.html)를 통해 사용하는 기능의 사양을 확인할 수 있습니다.

빈 작업 폴더에서 다음 코드를 `lab.py`에 저장하고 Python 3.13으로 `python lab.py`를 실행합니다.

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

검증 결과

```text
4 3 True
unchanged
```

변경은 4번째, 복원은 3번째에 확정됩니다. 실제 서버에서는 격리한 테스트 월드에서 보이는 위치의 블록 상태와 타일을 저장하고 서버 스레드에서 표식을 설치합니다. 별도 프로세스에서 초당 1회, 최대 60회까지 모니터링하고 실패 시에도 finally에서 원래 블록 상태로 복원하는 처리를 예약합니다. 복원 후에는 변경 시점의 픽셀을 기준으로 한 번 더 대기합니다. 이미지만으로는 렌더링 대기 개수를 알 수 없으므로 가져올 수 없으면 미확인으로 기록합니다.

관련 기사 [지도 타일 마이그레이션](/insights/dynmap-512-migration/)
