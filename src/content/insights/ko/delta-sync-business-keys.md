---
title: CSV 차이 동기화에서 무엇을 비교할까요? 수집 일시와 업무 데이터를 구분하기
description: 매일 업데이트되는 CSV에서 신규 행과 수정 사항만 보내는 방법. 수집 일시가 변경된 경우, 누락된 행, 동일한 데이터의 재실행을 예로 들어 설명합니다.
date: "2026-12-29T11:30:00+09:00"
author: gui
image: /images/insights/covers/private-dashboard-access-and-aggregation-cover-v1.webp
tags:
  - Python
  - CSV
  - 데이터 동기화
processFigure:
  eyebrow: 구성도
  title: 원본과 전송 대장의 관계
  steps:
    - title: 수집 출처
      description: 원본과 수집 일시 보관
      icon: i-lucide-inbox
    - title: 차이 판정
      description: 고정 ID로 업무 항목 비교
      icon: i-lucide-settings
    - title: 전송 대상
      description: 반영 확인 후 대장 갱신
      icon: i-lucide-check
---

파일은 매일 업데이트되지만 실제로 변경된 것은 수집 일시뿐입니다. 원본 해시로 전송 여부를 결정하면 매일 아침 모든 행이 업데이트 대상이 됩니다.

CSV를 외부 시스템과 동기화하는 사람이 업데이트를 누락하지 않고 같은 변경을 재전송할 수 있는 구조를 만듭니다.

확인일　2026년 12월 21일

## 행이 동일하다는 것과 값이 동일하다는 것

원본 데이터 측에서 변하지 않는 시설 ID를 매칭 키로 사용합니다. 이름은 수정되므로 비교 대상입니다. 표의 열 순서나 수집 일시는 전송 판정에서 제외하지만, 조사할 수 있도록 원본에는 남겨 둡니다.

Python 3.13로 다음 코드를 `example.py`에 저장하고, `python example.py`를 실행합니다.

```python
import csv, io
def parse(text):
    rows = {}
    for r in csv.DictReader(io.StringIO(text)):
        key = r["id"].strip()
        if not key or key in rows:
            raise ValueError("missing or repeated id")
        rows[key] = (r["name"].strip(), r["area"].strip())
    return rows
old = parse("id,name,area,at\n01,A,東,月\n02,B,西,月\n04,D,北,月")
new = parse("id,name,area,at\n01,A,東,火\n02,B,南,火\n03,C,西,火")
def diff():
    return [k for k in new if old.get(k) != new[k]]
print("send", diff(), "review", sorted(old.keys()-new.keys()))
assert diff() == ["02","03"]
for k in diff():  # 模擬の受領確認
    old[k] = new[k]
assert diff() == []
print("repeat", diff())
```

실행 결과

```text
send ['02', '03'] review ['04']
repeat []
```

01은 시간만 바뀌었고, 02는 수정 사항이며, 03은 신규입니다. 더 이상 찾을 수 없게 된 04은 확인 대기 상태로 남겨 둡니다. 페이지 중간에서 수집이 중단된 날에도 나머지 시설을 삭제하지 않고 넘어갈 수 있습니다.

사양 확인에는 [SQLite의 UPSERT](https://www.sqlite.org/lang_upsert.html)를 사용합니다.

## 수신 확인이 돌아오지 않는 날

전송과 대장 업데이트 사이에 중단되면 다음 번에도 같은 차이가 나타납니다. 전송 대상에서는 원본 ID와 변경 버전을 함께 기록하고, 같은 버전을 재전송해도 이력이 늘어나지 않도록 설계합니다. 이름 정규화 규칙을 변경한 날에는 전송하지 않고 건수부터 먼저 비교합니다.

실제 수집 도구에서도 수집 일시나 원본 해시만 바뀐 변경은 제외하고, 수시 실행과 정기 처리의 동시 쓰기를 방지하는 변경을 시도했습니다. 이 예가 검증하는 것은 차이 판정입니다. 무인 실행이 계속 이어지는지, 외부 사이트에서 수집을 성공하는지는 별도로 측정합니다.

[SQLite의 트랜잭션](https://www.sqlite.org/lang_transaction.html)도 참조해 주세요.

## 차이와 전송 대기 함께 저장하기

단일 수집 처리에서 수신 측에 순서대로 전달하는 예입니다. 원래 상태로 되돌리는 변경도 이력에 남기기 때문에, 내용 해시만으로 중복을 판단하면 문제가 생깁니다. A→B→A를 세 개의 버전으로 나눕니다.

[Python의 CSV 읽기](https://docs.python.org/ja/3/library/csv.html)로 사용하는 기능의 사양을 확인할 수 있습니다.

빈 작업 폴더에서 다음 코드를 `lab.py`에 저장하고, Python 3.13로 `python lab.py`를 실행합니다.

```python
import csv, sqlite3, io
db = sqlite3.connect(":memory:")
remote = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE current(id TEXT PRIMARY KEY,name TEXT,rev INT);
CREATE TABLE pending(id TEXT,rev INT,name TEXT,PRIMARY KEY(id,rev));
""")
remote.execute("CREATE TABLE history(id TEXT,rev INT,name TEXT,PRIMARY KEY(id,rev))")
def ingest(source):
    with db:
        for row in csv.DictReader(io.StringIO(source)):
            key,name = row["id"],row["name"].strip()
            old = db.execute("SELECT name,rev FROM current WHERE id=?",(key,)).fetchone()
            if old and old[0] == name: continue
            rev = old[1]+1 if old else 1
            db.execute("REPLACE INTO current VALUES(?,?,?)",(key,name,rev))
            db.execute("INSERT INTO pending VALUES(?,?,?)",(key,rev,name))
def send(drop_ack):
    for record in db.execute("SELECT * FROM pending ORDER BY id,rev").fetchall():
        with remote:
            remote.execute("INSERT INTO history VALUES(?,?,?) ON CONFLICT(id,rev) DO NOTHING",record)
        if drop_ack: return
        with db:
            db.execute("DELETE FROM pending WHERE id=? AND rev=?",record[:2])
ingest("id,name,time\n01,A,1\n01,A,2\n01,B,3\n01,A,4")
send(True)
send(False)
rows = remote.execute("SELECT rev,name FROM history ORDER BY rev").fetchall()
assert rows == [(1,"A"),(2,"B"),(3,"A")]
print(rows)
```

검증 결과

```text
[(1, 'A'), (2, 'B'), (3, 'A')]
```

1번째 건이 접수된 직후 통신이 끊긴 상태를 만들었습니다. 재전송해도 이력은 3행입니다. 수신 측에서 현재 값도 함께 업데이트한다면, 이력 추가와 같은 트랜잭션 내에서 수신 버전이 현재 버전보다 클 때만 덮어씁니다. 원본 ID는 문자열로 읽어 맨 앞의 0을 유지합니다. 누락된 행을 삭제된 것으로 해석하는 경우는 전체 건 수집이 검증될 때로 한정합니다.

관련 기사　[공개 데이터 재수집](/insights/public-register-snapshot-review/)
