---
title: Планирование генерации изображений с помощью Cloudflare Queues и Cron. Проект на случай, если после последнего голосования больше никто не придёт
description: Если запускать только при каждом голосовании, генерация изображений не начнётся даже после наступления срока; продвинем её с помощью периодической проверки и очереди. Также протестируем дублирование при одновременном запуске.
date: "2026-12-31T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-ai-contact-chat-cover-v2.webp
tags:
  - Cloudflare Queues
  - Cron
  - Генерация изображений
processFigure:
  eyebrow: Схема системы
  title: Маршрут генерации от времени и голосования
  steps:
    - title: Голосование и наступление времени
      description: Вызывается та же функция проверки
      icon: i-lucide-inbox
    - title: Реестр генерации
      description: Уникальность по кандидату и поколению
      icon: i-lucide-settings
    - title: Потребитель Queue
      description: Если уже завершено — завершить
      icon: i-lucide-check
---

Даже если при каждом поступлении голоса проверять, прошла ли 1 неделя с момента публикации, если на 6-й день поступит последний 1 голос, после этого условие уже никто не проверит. Для обработки, условия которой меняются по истечении времени, также необходим запуск по таймеру.

Тот, кто создаёт Worker, выбирающий объект генерации по голосованию, объединяет запуск по времени и получение права на выполнение, устойчивое к повторной доставке.

Дата проверки: 2026 г., 12 мес., 21 дн.

## Когда голосование и Cron одновременно удовлетворяют условию

Установим обычное требуемое число голосов равным фиктивным 5 голосам и разрешим генерацию через 24 ч при 5 голосах или через 168 ч при 1 голосе. Если включить источник запуска в ключ задания, голосование и Cron будут запрашивать отдельные генерации.

В Python 3.13 сохраните следующий код в `example.py` и выполните `python example.py`.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE job(candidate, generation, state, PRIMARY KEY(candidate,generation))")
def schedule(age, votes):
    if not ((age >= 24 and votes >= 5) or (age >= 168 and votes >= 1)):
        return 0
    return db.execute("INSERT OR IGNORE INTO job VALUES('a',2,'ready')").rowcount
print([schedule(h,v) for h,v in [(144,1),(168,0),(168,1),(168,2)]])
def claim():
    return db.execute("""UPDATE job SET state='running'
        WHERE candidate='a' AND generation=2 AND state='ready'""").rowcount
assert [claim(),claim()] == [1,0]
print(db.execute("SELECT * FROM job").fetchall())
```

Результат выполнения

```text
[0, 0, 1, 0]
[('a', 2, 'running')]
```

Даже если продвигать только часы, при нуле действительных голосов это не сработает. 1 голос зарегистрирует 1 задание, а попытка № 2 того же поколения — 0 заданий. При переходе к промышленной эксплуатации мы подтвердили генерацию и публикацию 44 изображений, и дублирующейся генерации при этой обработке не было.

Для проверки спецификации используйте [гарантии доставки Cloudflare Queues](https://developers.cloudflare.com/queues/reference/delivery-guarantees/).

## Заполняем пробел после передачи в очередь

Остановка может произойти и между регистрацией в реестре и отправкой в очередь. Сделайте так, чтобы неотправленные строки регулярно подбирались, и передавайте в Queue кандидата и поколение. Дубли доставки поглощайте условным обновлением на принимающей стороне.

В примере при аварийном завершении в состоянии running возобновление невозможно. В промышленной эксплуатации также записывайте время начала обработки и внешний идентификатор запроса и через некоторое время запрашивайте результат у места назначения генерации. Это нужно, чтобы не отправлять повторно оплачиваемый запрос, когда изображение уже готово.

См. также [повторные попытки в Cloudflare Queues](https://developers.cloudflare.com/queues/configuration/batching-retries/).

## Создаём случай, когда Worker аварийно завершается до записи об успешной отправке

В Wrangler укажите DB как D1, binding с именем JOBS в качестве producer для Queues и зарегистрируйте consumer той же очереди. Для triggers.crons задайте, например, ["*/5 * * * *"]. Массив ниже заменяет очередь, а due — это число секунд, обозначающее 7 дней после публикации.

В разделах [Настройка Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/) и [Отправка и приём в Queues](https://developers.cloudflare.com/queues/get-started/) можно проверить спецификации используемых функций.

В пустой папке выполните по порядку `npm init -y` и `npm install --save-exact miniflare@4.20260722.0`. В Node.js 24 сохраните следующий код в `lab.mjs` и запустите локальное окружение командой `node lab.mjs`. Развёртывание в Cloudflare не требуется.

```javascript
import { Miniflare } from "miniflare";
import assert from "node:assert/strict";
const mf = new Miniflare({
  modules: true,
  script: "export default {fetch(){return new Response()}}",
  compatibilityDate: "2025-06-01",
  d1Databases: ["DB"],
});
try {
  const db = await mf.getD1Database("DB");
  const sql = (text) => db.prepare(text);
  await sql(
    "CREATE TABLE job(id TEXT,gen INTEGER,due INTEGER,state TEXT,PRIMARY KEY(id,gen))",
  ).run();
  await sql("INSERT INTO job VALUES('A',2,10,'ready')").run();
  const queue = [];
  async function scan(now, send, crash = false) {
    const { results } = await sql(
      "SELECT id,gen FROM job WHERE due<=? AND state='ready' LIMIT 20",
    )
      .bind(now)
      .all();
    for (const j of results) {
      await send(j);
      if (crash) return;
      await sql(
        "UPDATE job SET state='queued' WHERE id=? AND gen=? AND state='ready'",
      )
        .bind(j.id, j.gen)
        .run();
    }
  }
  async function claim(j) {
    const r = await sql(
      "UPDATE job SET state='running' WHERE id=? AND gen=? AND state IN ('ready','queued')",
    )
      .bind(j.id, j.gen)
      .run();
    return r.meta.changes;
  }
  const send = (j) => queue.push(j);
  await scan(9, send);
  assert.equal(queue.length, 0);
  await scan(10, send, true);
  await scan(11, send);
  const wins = await Promise.all(queue.map(claim));
  assert.equal(
    wins.reduce((a, b) => a + b),
    1,
  );
  console.log("messages", queue.length, "claims", wins.filter(Boolean).length);
} finally {
  await mf.dispose();
}
```

Результат проверки

```text
messages 2 claims 1
```

Эти 2 элемента — имитационные сообщения, помещённые в массив. С помощью `Promise.all` параллельно запустите обработку получения для 2 элементов, и условное обновление успешно выполнилось только для 1 элемента. Фактические порядок доставки в Queues и время до повторной доставки мы не измеряли. Попробуйте задать для `scan(10, send, true)` 3-й аргумент равным `false`: тогда запись об отправке останется, и при следующем проходе повторной отправки не будет.

Из обработчика scheduled вызывайте scan(Math.floor(event.scheduledTime/1000), j => env.JOBS.send(j)). В обработчике queue выполняйте claim для каждого message.body, и только обработка, изменившая 1 строку, переходит к генерации. Даже если сообщение доставлено раньше, его можно получить из ready, и последующее обновление queued его не откатит. При смене поколения отменяйте ожидающие строки старого поколения. В запрос генерации передавайте те же id и gen, а если ответ неизвестен, оставляйте его в ожидании проверки.
