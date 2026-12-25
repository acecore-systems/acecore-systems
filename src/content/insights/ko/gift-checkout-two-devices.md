---
title: 주소를 모르는 상대에게 선물할 수 있는 EC 만들기. 받는 사람의 입력을 주문자의 화면에 반영하는 방법
description: 받는 사람이 다른 기기에서 주소를 입력하면, 선물을 주는 사람에게는 배송비를 포함한 금액만 반환하는 설계. 오래된 탭이나 주소 재전송 시의 동작을 검증합니다.
date: "2026-12-25T11:30:00+09:00"
author: gui
image: /images/insights/covers/cloudflare-payment-event-boundaries-cover-v1.webp
tags:
  - EC
  - Web API
  - JavaScript
processFigure:
  eyebrow: 구성도
  title: 두 사람의 화면과 주문 상태
  steps:
    - title: 받는 사람의 화면
      description: 배송처 확정
      icon: i-lucide-inbox
    - title: 주문 서비스
      description: 배송비와 주문 버전 업데이트
      icon: i-lucide-settings
    - title: 선물을 주는 사람의 화면
      description: 결제 금액만 다시 가져오기
      icon: i-lucide-check
---

선물을 주는 사람이 장바구니를 열어둔 상태에서 받는 사람이 다른 스마트폰으로 주소를 입력합니다. 결제 버튼을 언제 활성화할 것인가. 오래된 배송비로 결제되지 않도록 하려면 화면을 최신 상태로 유지하는 처리와 결제 직전 버전 확인이 모두 필요합니다.

기프트 주문을 구현하는 사람이 받는 사람의 업데이트 이후에 오래된 배송비로 결제를 허용하지 않는 API를 만듭니다.

확인일 2026년12월21일

## 하나의 주문에서 두 개의 응답 만들기

아래 함수는 본인 확인과 주문에 대한 액세스 판정이 끝난 서버 내부에서 사용하는 예시입니다. 선물을 주는 사람에게는 허용된 항목만 반환합니다. 브라우저로 주소를 보낸 뒤 CSS로 숨기는 방식에서는 통신 내용에 주소가 남아 있습니다.

Node.js 24에서의 실행 예시입니다. 다음 코드를 `example.mjs`에 저장하고 `node example.mjs`를 실행합니다.

```javascript
import assert from "node:assert/strict";
const order = { rev: 1, price: 3000, shipping: null, address: null };
const notices = new Set();
function sender() {
  const { rev, price, shipping } = order;
  return { rev, total: shipping === null ? null : price + shipping };
}
function receive(address) {
  if (order.address !== null) return;
  Object.assign(order, { address, shipping: 600, rev: order.rev + 1 });
  notices.add("gift-42:ready");
}
const old = sender();
receive("架空の配送先");
receive("別の入力");
const latest = sender();
assert.equal(old.total, null);
assert.notEqual(old.rev, order.rev);
assert.deepEqual(latest, { rev: 2, total: 3600 });
assert.equal(notices.size, 1);
console.log(JSON.stringify(latest), notices.size);
```

실행 결과

```text
{"rev":2,"total":3600} 1
```

입력을 2회 수행해도 알림 후보는 1건입니다. 선물을 주는 사람에게 반환되는 것은 버전과 합계뿐입니다. 기존 기프트 기능에서도 모의 주문을 사용해 등록 후 이메일 1통과 별도 탭에서의 배송비·합계 표시를 확인했습니다.

사양 확인에는 [MDN의 페이지 가시성 API](https://developer.mozilla.org/ja/docs/Web/API/Page_Visibility_API)를 사용합니다.

## 돌아온 탭에서 다시 가져오기

브라우저의 visibilitychange로 표시 상태가 되었을 때 다시 가져오면, 메일을 보고 돌아온 사용자에게도 업데이트가 전달됩니다. 그대로 열어두고 사용하는 사람을 위해 수동 새로고침도 유지합니다. 응답이 역순으로 반환되는 경우, 현재보다 오래된 버전은 렌더링하지 않습니다.

결제 시에는 서버에서 버전과 금액을 재계산하고, 일치하지 않으면 재확인을 요청합니다. 위 예시의 메모리상 Set은 프로세스 간에 공유되지 않습니다. 운영 환경에서는 주문 ID와 알림 유형에 고유 제약 조건을 부여하고, 주소의 최초 확정과 알림 예약을 동일한 트랜잭션으로 저장합니다.

아래는 연동용 발췌본입니다. 위 실행 결과에는 포함되지 않습니다.

```javascript
// ブラウザ側。render は画面表示用の関数
let shown = 0;
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState !== "visible") return;
  const res = await fetch("/api/gift/current", { cache: "no-store" });
  if (!res.ok) return;
  const view = await res.json();
  if (view.rev > shown) {
    shown = view.rev;
    render(view);
  }
});
```

[MDN의 fetch](https://developer.mozilla.org/ja/docs/Web/API/Window/fetch)도 참조해 주세요.

## 화면이 오래된 상태인 채로 구매 버튼이 눌렸을 때

주문자의 인증과 대상 주문에 대한 액세스 확인을 마친 서버에서 실행합니다. 주소는 별도의 보관처에 두고, 여기에 전달하는 것은 요금 구분과 버전뿐입니다. 예시에서는 상품 가격을 1000엔으로 고정합니다.

[Fetch에서의 응답 확인](https://developer.mozilla.org/ja/docs/Web/API/Fetch_API/Using_Fetch)으로, 사용하는 기능의 사양을 확인할 수 있습니다.

빈 작업 폴더에서 다음 코드를 `lab.py`에 저장하고, Python 3.13로 `python lab.py`를 실행합니다.

```python
import sqlite3
db=sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE orders(id INT PRIMARY KEY,rev INT,zone TEXT,state TEXT);
CREATE TABLE outbox(id INT,kind TEXT,amount INT,PRIMARY KEY(id,kind));
INSERT INTO orders VALUES(1,1,'near','open');
""")
def checkout(order,rev,amount):
    db.execute("BEGIN IMMEDIATE")
    with db:
        row=db.execute("SELECT rev,zone FROM orders WHERE id=? AND state='open'",(order,)).fetchone()
        if not row: return 409
        price=1000+{"near":300,"far":800}[row[1]]
        if (rev,amount)!=(row[0],price): return 409
        db.execute("UPDATE orders SET state='pending' WHERE id=?",(order,))
        db.execute("INSERT INTO outbox VALUES(?,'pay',?)",(order,price))
        return 202
with db:
    db.execute("UPDATE orders SET zone='far',rev=rev+1 WHERE id=1 AND state='open'")
codes=[checkout(1,*p) for p in [(1,1300),(2,1300),(2,1800),(2,1800)]]
assert codes==[409,409,202,409]
print(codes,db.execute("SELECT * FROM outbox").fetchall())
```

검증 결과

```text
[409, 409, 202, 409] [(1, 'pay', 1800)]
```

409를 받은 화면은 주문을 다시 가져와 차액을 표시하고, 구매자에게 확인을 요청합니다. 202는 결제 요청 저장까지입니다. 별도 처리에서 주문 ID와 결제 시도 번호를 키로 결제처에 요청하고, 결과 확인 후 확정합니다. 보류 중인 주소 변경을 허용하면 금액이 다시 어긋나므로, 받는 측에서도 open을 업데이트 조건에 포함시킵니다.

관련 글: [Workers에서 결제·환불 Webhook 안전하게 처리하기: 상태 대조와 관리](/insights/cloudflare-payment-event-boundaries/)
