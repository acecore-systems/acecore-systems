---
title: Создание интернет-магазина подарков для человека с неизвестным адресом. Как отразить введённые получателем данные на экране покупателя
description: Если получатель вводит адрес на другом устройстве, дарителю возвращается только сумма с учётом стоимости доставки. Мы проверяем поведение при устаревшей вкладке и при повторной отправке адреса.
date: "2026-12-25T11:30:00+09:00"
author: gui
image: /images/insights/covers/cloudflare-payment-event-boundaries-cover-v1.webp
tags:
  - EC
  - Web API
  - JavaScript
processFigure:
  eyebrow: Схема
  title: Экраны обоих участников и состояние заказа
  steps:
    - title: Экран получателя
      description: Подтверждение адреса доставки
      icon: i-lucide-inbox
    - title: Сервис заказов
      description: Обновление стоимости доставки и версии заказа
      icon: i-lucide-settings
    - title: Экран дарителя
      description: Повторное получение только суммы платежа
      icon: i-lucide-check
---

Даритель оставляет корзину открытой, а получатель вводит адрес с другого смартфона. Когда следует активировать кнопку оплаты? Чтобы не допустить оплаты по устаревшему тарифу доставки, необходимо и обновлять экран, и проверять версию непосредственно перед оплатой.

Специалист, реализующий подарочные заказы, создаёт API, который не принимает оплату по устаревшему тарифу доставки после обновления данных получателем.

Дата проверки: 2026-12-21

## Создание двух ответов на основе одного заказа

Функция ниже предназначена для использования на сервере после завершения проверки личности и проверки доступа к заказу. Дарителю возвращаются только разрешённые поля. Если отправить адрес в браузер и затем скрыть его с помощью CSS, адрес останется в передаваемых данных.

Пример выполнения в Node.js 24. Сохраните следующий код в `example.mjs` и выполните `node example.mjs`.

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

Результат выполнения

```text
{"rev":2,"total":3600} 1
```

Даже после 2 выполнений ввода количество кандидатов на уведомление остаётся равным 1. Дарителю возвращаются только версия заказа и итоговая сумма. В существующей функции подарков мы также проверили на тестовом заказе 1 письмо после регистрации и отображение стоимости доставки и итоговой суммы на другой вкладке.

Для проверки спецификации используйте [API видимости страницы на MDN](https://developer.mozilla.org/ja/docs/Web/API/Page_Visibility_API).

## Повторное получение данных при возврате на вкладку

Если повторно получать данные при переходе браузера в видимое состояние по событию visibilitychange, обновление получат и те, кто вернулся после просмотра письма. Для тех, кто продолжает пользоваться открытой вкладкой, мы также оставим ручное обновление. Если ответы приходят в обратном порядке, мы не отрисовываем версию старше текущей.

При оплате сервер повторно рассчитывает версию и сумму и при несовпадении запрашивает повторное подтверждение. Set в памяти из примера выше не является общим для разных процессов. В рабочей среде добавьте уникальное ограничение для ID заказа и типа уведомления и сохраняйте первое подтверждение адреса и бронирование уведомления в одной транзакции.

Ниже приведён фрагмент для встраивания. Он не включён в результат выполнения выше.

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

См. также [fetch на MDN](https://developer.mozilla.org/ja/docs/Web/API/Window/fetch).

## Если кнопка покупки нажата на устаревшем экране

Выполняйте этот код на сервере после аутентификации покупателя и проверки его доступа к этому заказу. Адрес хранится в другом хранилище; сюда передаются только тарифная категория и версия. В примере стоимость товара зафиксирована на уровне 1000 иен.

В разделе [Проверка ответа с помощью Fetch](https://developer.mozilla.org/ja/docs/Web/API/Fetch_API/Using_Fetch) можно ознакомиться со спецификацией используемой функции.

В пустой рабочей папке сохраните следующий код в `lab.py` и выполните `python lab.py` с помощью Python 3.13.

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

Результат проверки

```text
[409, 409, 202, 409] [(1, 'pay', 1800)]
```

Экран, получивший ответ 409, повторно запрашивает заказ, показывает разницу и просит покупателя подтвердить её. 202 означает только сохранение запроса на оплату. Отдельный обработчик затем запрашивает платёжную службу с ключами ID заказа и номера попытки оплаты и завершает операцию после подтверждения результата. Если разрешить изменение адреса в ожидающем состоянии, сумма снова может разойтись, поэтому на принимающей стороне статус open также включается в условие обновления.

Статья по теме: [Безопасная обработка Webhook платежей и возвратов: сверка состояния в Workers](/insights/cloudflare-payment-event-boundaries/)
