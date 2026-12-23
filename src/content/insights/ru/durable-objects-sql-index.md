---
title: "Когда SQL в Durable Objects читает слишком много: поиск последней истории по товару с помощью индекса"
description: Мы сравниваем план поиска SQLite до и после добавления индекса. В статье объясняется, почему на синтетических данных для 477 товаров уменьшилось чтение и какие места нужно измерять в Durable Objects.
date: "2026-12-23T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-performance-tuning-cover-v2.webp
tags:
  - Cloudflare
  - SQLite
  - Durable Objects
processFigure:
  eyebrow: Структурная схема
  title: Проверка синхронизации по товарам
  steps:
    - title: Обработка синхронизации
      description: Передать один ID товара
      icon: i-lucide-inbox
    - title: Таблица истории
      description: Поиск по ID товара и порядковому номеру
      icon: i-lucide-settings
    - title: Решение об отправке
      description: Сравнить последнюю подтверждённую версию
      icon: i-lucide-check
---

Когда мы воспроизвели синхронизацию товаров, запускаемую каждую минуту, на синтетических данных для 477 товаров, число строк, прочитанных при поиске по истории, превысило десять миллионов. Это произошло потому, что каждый раз, когда мы проверяли для каждого товара, какая версия была отправлена последней, приходилось перечитывать постоянно растущую историю подтверждённых версий.

Этот материал предназначен для разработчиков, которые реализуют синхронизацию по товарам с помощью Durable Objects на бэкенде SQLite. Мы выполняем один и тот же поиск 2 раза на локальном объекте и проверяем, можно ли сократить число прочитанных строк, не меняя возвращаемое значение.

Дата проверки: 2026-12-21

## Даже с LIMIT 1 число проверяемых строк не уменьшается

Рассмотрим журнал учёта, в котором для каждого товара порядковый номер увеличивается. Нам нужно значение, связанное с максимальным порядковым номером для конкретного товара. В начале условий поиска поместим ID товара, а сразу следом — ключ сортировки. Сначала проверим локально возвращаемое значение и план поиска по отдельности.

В Python 3.13 сохраните следующий код в `example.py` и выполните `python example.py`.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE log(item INTEGER, rev INTEGER, value TEXT)")
db.executemany("INSERT INTO log VALUES(?,?,?)",
               [(i, n, f"{i}-{n}") for n in range(40) for i in range(477)])
q = "SELECT value FROM log WHERE item=? ORDER BY rev DESC LIMIT 1"
def read():
    plan = db.execute("EXPLAIN QUERY PLAN " + q, (42,))
    print([row[3] for row in plan])
    return db.execute(q, (42,)).fetchone()
before = read()
db.execute("CREATE UNIQUE INDEX latest ON log(item, rev DESC)")
assert read() == before == ("42-39",)
assert db.execute(q, (999,)).fetchone() is None
print(before[0])
```

Результат выполнения

```text
['SCAN log', 'USE TEMP B-TREE FOR ORDER BY']
['SEARCH log USING INDEX latest (item=?)']
42-39
```

В первоначальном плане отображаются SCAN, а после создания индекса — SEARCH и название индекса. В обоих случаях ответ равен 42-39. Поскольку отображаемое название плана зависит от версии SQLite, здесь автоматически проверяется только значение.

Для проверки спецификации используйте [план поиска SQLite](https://www.sqlite.org/eqp.html).

## Прежде чем переносить в Durable Objects

В объекте с бэкендом SQLite передайте тот же SELECT в ctx.storage.sql.exec и запишите значение rowsRead курсора. Измеряйте отдельно создание индекса при первом запуске и обычное чтение в штатном режиме. Если обработка повторяется для каждого товара, просуммируйте значения за 1 проход.

Ниже приведён фрагмент для встраивания. Он не включён в результат выполнения выше.

```javascript
// SQLite バックエンドの Durable Object 内で、上と同じ表を使う例
const cursor = ctx.storage.sql.exec(
  "SELECT value FROM log WHERE item=? ORDER BY rev DESC LIMIT 1",
  itemId,
);
const row = cursor.toArray()[0];
console.log({ rowsRead: cursor.rowsRead, found: Boolean(row) });
```

В отдельном тесте, в ходе которого в Workerd воспроизводилась синхронизация 477 товаров, число строк в поиске по истории сократилось с 10,011,276 до 43,880. Значение около 99.56% относится именно к этому поиску. Небольшой журнал выше служит лишь учебным примером для наблюдения за планом поиска и не показывает ни сумму к оплате, ни общий процент сокращения для рабочей среды.

Если в существующем журнале один и тот же порядковый номер встречается повторно, создание уникального индекса завершится ошибкой. Если в журнале есть только временные метки, сначала выберите ID, определяющий порядок для совпадающих моментов времени.

См. также [API хранения SQLite в Durable Objects](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/).

## Измерение числа строк на реальном Durable Object

Далее создадим один объект и на том же экземпляре измерим показатели до и после создания индекса. Для локальной проверки каждый раз начнём с пустой области. Поскольку пара «ID товара + порядковый номер» должна быть уникальной, перед миграцией проверьте отсутствие дубликатов с помощью GROUP BY item, rev HAVING COUNT(*) > 1.

Спецификацию используемой функции можно проверить в разделе [Создание Durable Objects](https://developers.cloudflare.com/durable-objects/get-started/).

В пустой папке последовательно выполните `npm init -y` и `npm install --save-exact miniflare@4.20260722.0`. В Node.js 24 сохраните следующий код в `lab.mjs` и запустите локальную среду с помощью `node lab.mjs`. Развёртывание в Cloudflare не требуется.

```javascript
import { Miniflare } from "miniflare";
import assert from "node:assert/strict";
const mf = new Miniflare({
  modules: true,
  compatibilityDate: "2025-06-01",
  durableObjects: { LOG: { className: "Log", useSQLite: true } },
  script: `
    export class Log {
      constructor(ctx) { this.sql = ctx.storage.sql; }
      async fetch() {
        const sql = this.sql;
        sql.exec("CREATE TABLE IF NOT EXISTS log(item INTEGER,rev INTEGER)");
        if (!sql.exec("SELECT 1 FROM log LIMIT 1").toArray().length) {
          for (let i=0;i<1000;i++)
            sql.exec("INSERT INTO log VALUES (?,?)",i%50,Math.floor(i/50));
        }
        function measure() {
          const c = sql.exec("SELECT rev FROM log WHERE item=? ORDER BY rev DESC LIMIT 1", 7);
          const rev = c.toArray()[0].rev;
          return {rev,read:c.rowsRead};
        }
        const before = measure();
        sql.exec("CREATE UNIQUE INDEX IF NOT EXISTS latest ON log(item,rev DESC)");
        return Response.json([before,measure()]);
      }
    }
    export default {fetch(req,env) {
      return env.LOG.get(env.LOG.idFromName("trial")).fetch(req);
    }}`,
});
try {
  const [a, b] = await (await mf.dispatchFetch("https://local.test/")).json();
  assert.equal(a.rev, 19);
  assert.equal(b.rev, a.rev);
  assert.ok(b.read < a.read);
  console.log(a.rev, a.read, b.read);
} finally {
  await mf.dispose();
}
```

Результат проверки

```text
19 1020 1
```

Вывод содержит последний порядковый номер, число строк без индекса и число строк с индексом. При повторном использовании того же объекта индекс уже существует, поэтому сравнить масштаб улучшения не удастся. Завершите измерительный процесс и пересоздайте объект. В рабочей среде вынесите создание таблицы и загрузку начальных данных из обработки запросов и сначала сравните на одном объекте и время записи, и чтение.

Связанная статья: [Синхронизация поисковых данных](/insights/cloudflare-vectorize-safe-implementation/)
