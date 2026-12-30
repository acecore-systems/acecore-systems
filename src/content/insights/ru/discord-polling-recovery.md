---
title: Если Discord-бот остановил опрос, с какого сообщения читать заново?
description: Чтобы не терять сообщения при остановке во время опроса, одновременно обновляйте сохранение сообщений и позицию получения, а также отдельно обрабатывайте случаи, когда результат отправки ответа неизвестен.
date: "2026-12-30T11:30:00+09:00"
author: gui
image: /images/insights/covers/ai-chat-markdown-link-safety-cover-v2.webp
tags:
  - Discord
  - Bot
  - SQLite
processFigure:
  eyebrow: Схема
  title: Управление позицией опроса и ответами
  steps:
    - title: Циклический опрос
      description: Получение в порядке от старых к новым
      icon: i-lucide-inbox
    - title: Входящие сообщения и прогресс
      description: Сохранение в одной транзакции
      icon: i-lucide-settings
    - title: Обработка ответов
      description: Сверка при неизвестном результате доставки
      icon: i-lucide-check
---

Бот пакетно получил 3 сообщения и остановился на сообщении 2. Если возобновить работу с идентификатора последнего просмотренного сообщения 3, то ни сообщение 2, ни сообщение 3 не будут обработаны. Решите, до какого места сообщения считать «прочитанными».

Разработчик бота, который сохраняет историю Discord, создаёт опрос, не пропускающий сообщения даже в том случае, если во время простоя добавилось несколько страниц.

Дата проверки: 2026-12-21

## Сначала создайте точку, с которой можно возобновить работу, и только потом отвечайте

Прогресс продвигается только до той точки, где полученные данные удалось сохранить локально. Отправкой ответов занимается отдельный процесс. Здесь мы ограничимся одним каналом, а в качестве фиктивных идентификаторов сообщений будем использовать последовательные номера.

В Python 3.13 сохраните следующий код в `example.py` и выполните `python example.py`.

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

Результат выполнения

```text
resume after 1
send [(1,), (3,)]
```

Если выполнение остановится во время сохранения сообщения 2, вставка во входящие и продвижение прогресса будут отменены. После повторного чтения, если исключить из автоматических ответов сообщение 2 с неизвестным результатом отправки, останутся 1 и 3. Для переписки, в которой важен порядок, отложите также сообщение 3.

Для проверки спецификации используйте [Ограничения запросов Discord API](https://docs.discord.com/developers/topics/rate-limits).

## Разная логика повторных попыток для получения и отправки

В работающем боте GET-запросы, которые возвращались назад по страницам ответов, накладывались друг на друга, и из-за 429 опрос останавливался примерно на 10 минут. Мы уменьшили количество обращений и изменили логику так, чтобы при выполнении GET повторная попытка делалась после ожидания указанного времени. Если после отправки ответа соединение обрывается, ответ уже может быть опубликован. Перед отправкой оставляйте отметку о выполнении обработки, а при перезапуске сверяйте эту отметку с историей отправок.

Реальные идентификаторы не являются последовательными номерами. Для каждого канала храните отдельную позицию получения, не пропускайте промежуточные страницы и сохраняйте полученные идентификаторы в исходном виде.

Также см. [Транзакции SQLite](https://www.sqlite.org/lang_transaction.html).

## Идите от самой свежей страницы назад и фиксируйте результат только после достижения предыдущей границы

Сначала вызывайте GET /channels/{channel.id}/messages без параметра before, а начиная со следующего запроса передавайте в before минимальный идентификатор из предыдущей страницы. В тесте мы уменьшили 1 страницу до 2 сообщений. Идентификаторы при передаче храните как строки, а преобразуйте их в целые числа Python только при сравнении.

Спецификацию используемой функциональности можно проверить в разделе [HTTP-запросы через urllib.request](https://docs.python.org/ja/3/library/urllib.request.html).

В пустой рабочей папке сохраните следующий код в `lab.py` и выполните `python lab.py` в Python 3.13.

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

Результат проверки

```text
[25, 41, 73, 91]
```

Даже если выполнение остановится на странице 1, предыдущая позиция останется 10. Если сначала сохранить сообщение 91, сообщения 25 и 41 будут пропущены. На практике ограничьте опрос одним процессом для каждого канала и не превращайте промежуточные ответы 429 и ошибки доступа в пустой массив. Ответы обрабатывайте только после успешного завершения опроса и в пределах подтверждённого диапазона — в порядке от старых к новым. Этим способом нельзя восстановить уже удалённые сообщения.

Связанная статья: [Проверка текста ответа](/insights/ai-reply-capability-guardrails/)
