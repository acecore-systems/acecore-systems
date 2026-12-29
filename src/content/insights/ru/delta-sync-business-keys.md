---
title: Что сравнивать при дельта-синхронизации CSV? Как отделить время получения от бизнес-данных
description: Как отправлять только новые строки и исправления из CSV, обновляемого ежедневно. Рассматриваются изменения времени получения, отсутствующие строки и повторный запуск с теми же данными.
date: "2026-12-29T11:30:00+09:00"
author: gui
image: /images/insights/covers/private-dashboard-access-and-aggregation-cover-v1.webp
tags:
  - Python
  - CSV
  - Синхронизация данных
processFigure:
  eyebrow: Схема
  title: Связь исходного файла и журнала отправок
  steps:
    - title: Источник
      description: Хранение исходного файла и времени получения
      icon: i-lucide-inbox
    - title: Определение различий
      description: Сравнение бизнес-полей по неизменному ID
      icon: i-lucide-settings
    - title: Получатель
      description: Обновление реестра после подтверждения применения
      icon: i-lucide-check
---

Файл обновляется каждый день, но на самом деле меняется только время получения. Если определять необходимость отправки по хэшу исходного файла, каждое утро все строки будут попадать в обновление.

Мы создаём механизм для тех, кто синхронизирует CSV с внешними системами, — он не пропускает обновления и позволяет повторно отправлять одни и те же изменения.

Дата проверки: 2026-12-21

## Одна и та же строка и одинаковые значения

В качестве ключа сопоставления используем неизменяемый ID объекта из исходных данных. Название может быть исправлено, поэтому оно входит в число сравниваемых полей. Порядок столбцов в таблице и время получения исключаем из условий отправки, но сохраняем в исходном файле для дальнейшего расследования.

В Python 3.13 сохраните приведённый ниже код в `example.py` и выполните `python example.py`.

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

Результат выполнения

```text
send ['02', '03'] review ['04']
repeat []
```

У 01 изменилось только время, 02 — исправление, а 03 — новая запись. Запись 04, которая больше не обнаруживается, оставляем в ожидании проверки. Даже если получение данных прервётся на середине страницы, остальные объекты удалять не потребуется.

Для проверки спецификации используем [UPSERT в SQLite](https://www.sqlite.org/lang_upsert.html).

## Когда подтверждение получения не возвращается

Если работа остановится между отправкой и обновлением реестра, при следующем запуске будет сформирован тот же набор различий. На стороне назначения исходный ID и версию изменения записываем вместе и проектируем так, чтобы повторная отправка той же версии не создавала новую запись в истории. В день изменения правил нормализации названий сначала сравниваем количество записей и ничего не отправляем.

В реальном инструменте сбора данных мы также опробовали изменения, при которых игнорируются случаи, когда меняются только время получения и хэш исходного файла, и предотвращается одновременная запись при выполнении вручную и по расписанию. В этом примере проверяется именно определение различий. Непрерывность автономной работы и успешность получения данных с внешних сайтов измеряются отдельно.

См. также [Транзакции SQLite](https://www.sqlite.org/lang_transaction.html).

## Совместное хранение различий и данных, ожидающих отправки

Это пример, в котором данные из единого процесса загрузки по порядку передаются на принимающую сторону. Поскольку даже изменение, возвращающее данные в исходное состояние, сохраняется в истории, дубликаты нельзя надёжно определять только по хэшу содержимого. Разделим A→B→A на три версии.

В разделе [Чтение CSV в Python](https://docs.python.org/ja/3/library/csv.html) можно проверить спецификацию используемых функций.

В пустой рабочей папке сохраните следующий код в `lab.py` и выполните `python lab.py` в Python 3.13.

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

Результат проверки

```text
[(1, 'A'), (2, 'B'), (3, 'A')]
```

Мы смоделировали ситуацию, когда связь оборвалась сразу после принятия записи 1. Даже после повторной отправки в истории останется 3 строки. Если на принимающей стороне также обновляется текущее значение, перезапись выполняется в той же транзакции, что и добавление в историю, и только когда полученная версия больше текущей. Исходный ID считываем как строку и сохраняем ведущий 0. Отсутствующую строку интерпретируем как удалённую только тогда, когда можно проверить, что были получены все записи.

Связанная статья: [Повторное получение открытых данных](/insights/public-register-snapshot-review/)
