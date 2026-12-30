---
title: Discord Bot의 순회가 멈추면 어느 메시지부터 다시 읽을까요?
description: 순회 중에 중단되어도 게시물을 놓치지 않도록 메시지 저장과 가져오기 위치를 동시에 업데이트하고, 답장 결과를 알 수 없는 경우를 분리합니다.
date: "2026-12-30T11:30:00+09:00"
author: gui
image: /images/insights/covers/ai-chat-markdown-link-safety-cover-v2.webp
tags:
  - Discord
  - Bot
  - SQLite
processFigure:
  eyebrow: 구성도
  title: 순회 위치와 답장 관리
  steps:
    - title: 순회 처리
      description: 오래된 순서대로 가져오기
      icon: i-lucide-inbox
    - title: 수신함과 진행 상황
      description: 같은 트랜잭션으로 저장
      icon: i-lucide-settings
    - title: 답장 처리
      description: 전달을 알 수 없으면 대조하기
      icon: i-lucide-check
---

Bot가 3건의 게시물을 한 번에 가져오다가 2번째에서 멈췄습니다. 마지막으로 본 3번째 ID부터 다시 시작하면 2번째도 3번째도 처리되지 않습니다. 어디까지를 읽음으로 할지 정해 봅시다.

Discord 기록을 저장하는 Bot 개발자가 중단 중 여러 페이지의 게시물이 늘어나도 중간을 건너뛰지 않는 순회 처리를 만듭니다.

확인일　2026년 12월 21일

## 답장하기 전에 재개 지점 만들기

가져온 내용을 로컬에 저장할 수 있을 때만 진행 상황을 전진시킵니다. 답장은 별도의 처리가 맡습니다. 여기서는 채널을 하나로 한정하고, 연속 번호를 가상의 메시지 ID로 합니다.

Python 3.13로 다음 코드를 `example.py`에 저장하고 `python example.py`를 실행합니다.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE inbox(id INTEGER PRIMARY KEY, body TEXT, state TEXT);
CREATE TABLE cursor(last INTEGER);
INSERT INTO cursor VALUES(0);
""")
def poll(fail):
    last, = db.execute("SELECT last FROM cursor").fetchone()
    for i in range(last+1, 4):
        with db:
            db.execute("INSERT INTO inbox VALUES(?,?,'new')",(i,str(i)))
            if i == fail:
                raise InterruptedError
            db.execute("UPDATE cursor SET last=?", (i,))
try:
    poll(2)
except InterruptedError:
    print("resume after", db.execute("SELECT last FROM cursor").fetchone()[0])
poll(None)
db.execute("UPDATE inbox SET state='unknown' WHERE id=2")
poll(None)
queued = db.execute("SELECT id FROM inbox WHERE state='new' ORDER BY id").fetchall()
assert queued == [(1,), (3,)]
print("send", queued)
```

실행 결과

```text
resume after 1
send [(1,), (3,)]
```

2번째를 저장하는 중에 중단되면 수신함에 삽입한 내용도 진행 상황도 취소됩니다. 다시 읽은 후 전송 결과를 알 수 없는 2번째를 자동 답장에서 제외하면 남는 것은 1과 3입니다. 순서가 중요한 대화라면 3도 보류합니다.

사양 확인에는 [Discord API 요청 제한](https://docs.discord.com/developers/topics/rate-limits)을 사용합니다.

## 가져오기와 전송에서 재시도 방식 바꾸기

운영 중인 Bot에서는 답장을 거슬러 올라가는 GET이 겹쳐 429로 순회가 약 10분 동안 멈췄습니다. 조회 횟수를 줄이고, GET에서는 지정된 시간을 기다린 후 재시도하도록 변경했습니다. 답장 전송 후 응답이 끊긴 경우에는 이미 게시되었을 가능성이 있습니다. 전송 전에 처리 중 표시를 남기고, 재시작 시에는 그 표시와 전송 이력을 대조합니다.

실제 ID는 연속 번호가 아닙니다. 채널별로 가져오기 위치를 유지하고 중간 페이지를 건너뛰지 말고 가져온 ID를 그대로 저장하세요.

[SQLite 트랜잭션](https://www.sqlite.org/lang_transaction.html)도 참조하세요.

## 최신 페이지에서 과거로 돌아가 이전 경계에 도달한 뒤 확정하기

GET /channels/{channel.id}/messages를 처음에는 before 없이 호출하고, 다음부터는 페이지 내 최소 ID를 before로 지정합니다. 테스트에서는 1페이지를 2건으로 줄이고 있습니다. ID는 통신 시에는 문자열로 유지하고, 비교할 때만 Python 정수로 변환합니다.

[urllib.request를 이용한 HTTP 통신](https://docs.python.org/ja/3/library/urllib.request.html)으로 사용하는 기능의 사양을 확인할 수 있습니다.

빈 작업 폴더에서 다음 코드를 `lab.py`에 저장하고 Python 3.13으로 `python lab.py`를 실행합니다.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE inbox(ch TEXT,id TEXT,PRIMARY KEY(ch,id));
CREATE TABLE cursor(ch TEXT PRIMARY KEY,last TEXT);
INSERT INTO cursor VALUES('a','10');
""")
def page(before):
    return [str(n) for n in (91,73,41,25,10,2) if before is None or n<before][:2]
def poll(ch,fail=False):
    last = int(db.execute("SELECT last FROM cursor WHERE ch=?",(ch,)).fetchone()[0])
    before = None
    high = last
    while ids := page(before):
        low = min(map(int,ids))
        if before is not None and low >= before: raise ValueError("cursor")
        high = max(high,*map(int,ids))
        with db:
            db.executemany("INSERT OR IGNORE INTO inbox VALUES(?,?)",
                           [(ch,i) for i in ids if int(i)>last])
        if fail: return
        if low <= last: break
        before = low
    with db:
        db.execute("UPDATE cursor SET last=? WHERE ch=?",(str(high),ch))
poll("a",True)
assert db.execute("SELECT last FROM cursor").fetchone()[0]=="10"
poll("a")
ids = sorted(int(i) for i, in db.execute("SELECT id FROM inbox"))
assert ids == [25,41,73,91]
print(ids)
```

검증 결과

```text
[25, 41, 73, 91]
```

1페이지에서 중단되어도 이전 위치는 10입니다. 91을 먼저 저장해 버리면 25와 41을 건너뜁니다. 실제로는 채널마다 순회를 하나로 제한하고, 중간에 발생한 429나 권한 오류를 빈 배열로 변환하지 마세요. 답장은 순회 성공 후 확정된 범위를 오래된 순서대로 처리합니다. 삭제된 게시물을 이 방법으로 복원할 수는 없습니다.

관련 기사　[답장 문장 판단](/insights/ai-reply-capability-guardrails/)
