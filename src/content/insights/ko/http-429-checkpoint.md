---
title: API가 36번째 항목에서 429를 반환하면? 중간부터 재개할 수 있는 배치 만들기
description: 47개 지역 배송비 조회가 36번째 항목에서 멈추는 사례를 사용해, 입력 조건이 동일할 때만 이어서 재개하는 방법과 호출 횟수의 차이를 확인합니다.
date: "2026-12-22T11:30:00+09:00"
author: gui
image: /images/insights/covers/public-image-cache-and-api-rate-limits-cover-v1.webp
tags:
  - HTTP
  - 배치 처리
  - Python
processFigure:
  eyebrow: 구성도
  title: 재개 가능한 배송비 조회
  steps:
    - title: 조회 목록
      description: 입력 조건에 버전 부여하기
      icon: i-lucide-inbox
    - title: 저장 위치
      description: 성공한 항목과 다음 위치 기록
      icon: i-lucide-settings
    - title: 재개 처리
      description: 조건이 같으면 이어서 진행
      icon: i-lucide-check
---

47개 도도부현의 배송비를 순서대로 조회하던 중 36번째 항목에서 요청 제한에 걸렸습니다. 처음부터 다시 시작하면 이용 한도가 가장 엄격한 시점에 35건의 성공 항목을 다시 조회하게 됩니다.

읽기 API를 순서대로 호출하는 배치 담당자는 429 이후에도 별도 프로세스에서 이어서 재개할 수 있는 처리를 만듭니다.

확인일　2026년12월21일

## 실패한 행을 건너뛰지 않기

다음에 시도할 번호를 저장합니다. 가져오기를 시작한 시점에 번호를 진행하면 실패한 36번째 항목이 누락됩니다. 여기서는 실제 API를 호출하지 않고 한 번만 429를 반환하는 함수를 사용합니다.

Python 3.13 로 다음 코드를 `example.py` 에 저장하고 `python example.py` 를 실행합니다.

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

실행 결과

```text
83 48 83
```

처음부터라면 36＋47＝83회, 이어서라면 36＋12＝48회입니다. 조건을 변경하면 83회로 돌아갑니다. 배송비 조회 합성 테스트에서도 83회와 48회였습니다. 36번째 항목을 포함하므로 나머지는 12건입니다.

사양 확인에는 [MDN의 429 응답 설명](https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Status/429)을 사용합니다.

## 실제 API에서는 즉시 재전송하지 않기

이 루프는 횟수를 비교하는 실험입니다. 구현에서는 서버가 지정하는 대기 시간을 확인하고 재개 가능 시각을 저장한 뒤 처리를 종료합니다. 대기 시간이 없을 때의 상한과 재시도 횟수도 미리 정해 둡니다.

이번 감사에서는 동일 감사 내 5분 이내에 1회만 재개하고 상품, 원문, 제조 조건, 재고를 다시 확인했습니다. 실행을 넘나드는 경우에는 성공 결과와 진행 상황을 동일한 트랜잭션으로 저장합니다. 병렬 처리라면 일련번호 대신 성공한 지역 ID의 집합을 유지합니다. 주문 확정 등 부작용이 있는 작업은 이 조회용 방법만으로는 이중 실행을 방지할 수 없습니다.

[HTTP 재시도와 메서드의 의미](https://www.rfc-editor.org/rfc/rfc9110.html)도 참조하세요.

## 대기 기한을 저장하고 연결을 닫기

정기적으로 실행되는 작업을 전제로, 시각은 UTC의 초 단위로 전달합니다. 여기서 다루는 Retry-After는 초 형식뿐입니다. HTTP 날짜 형식인 경우에는 날짜로 변환하여 차이를 구하고, 해석할 수 없으면 자동 재시도를 중단합니다.

[Retry-After 지정 형식](https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Headers/Retry-After), [urllib.request에서의 HTTP 통신](https://docs.python.org/ja/3/library/urllib.request.html)으로 사용하는 기능의 사양을 확인할 수 있습니다.

빈 작업 폴더에서 다음 코드를 `lab.py` 에 저장하고 Python 3.13 으로 `python lab.py` 를 실행합니다.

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

검증 결과

```text
['pause', 'wait', 'done']
[1, 2, 2, 3]
```

106초에는 API를 호출하지 않고 107초에 2번을 다시 시도합니다.

## 프로세스를 종료한 뒤에도 재개할 수 있는가

새 빈 폴더에 `lab.py` 를 복사하고, 말미의 `print([tick` 로 시작하는 3행을 다음 2행으로 교체합니다.

```python
import sys
print(tick(int(sys.argv[1]), "v1"), calls)
```

같은 폴더에서 `python lab.py 100`, `python lab.py 106`, `python lab.py 107` 를 순서대로 실행합니다. 각 회차에서 Python은 종료되며 다음 프로세스에 남는 것은 `job.db` 뿐입니다.

```text
pause [1, 2]
wait []
done [2, 3]
```

빈 목록은 대기 중에 조회하지 않았음을 나타냅니다. 마지막 행에 1이 있으면 성공한 결과를 다시 읽어 들이지 못한 것입니다. 실행 위치와 입력 조건의 버전을 확인하세요.

실제 연결에서는 get을 타임아웃이 설정된 urllib.request.urlopen으로 교체하고, 성공 응답을 확인한 뒤 저장합니다. 기한은 실제로 429를 받은 시각부터 계산합니다. 입력 조건의 버전을 변경해도 동일한 API의 대기 기한은 공유합니다. 실행 주체가 여러 개인 경우에는 시작을 직렬화하세요.

관련 기사 [이미지 배포와 API 제한](/insights/public-image-cache-and-api-rate-limits/)
