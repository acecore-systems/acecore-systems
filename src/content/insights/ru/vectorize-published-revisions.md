---
title: Не позволяйте поиску Vectorize возвращать устаревшие статьи. Как сверять с опубликованной версией в D1
description: На небольшом наборе данных тестируется метод сверки кандидатов Vectorize с публичным реестром в D1 для исключения отозванных статей и фрагментов до пересмотра.
date: "2026-12-28T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-cloudflare-site-architecture-cover-v2.webp
tags:
  - Vectorize
  - Cloudflare D1
  - Поиск по сайту
processFigure:
  eyebrow: Схема архитектуры
  title: От кандидатов поиска к публичному результату
  steps:
    - title: Индекс
      description: Возвращает ID с версией
      icon: i-lucide-inbox
    - title: Публичный реестр
      description: Сверка по ID документа и версии
      icon: i-lucide-settings
    - title: Экран поиска
      description: Отображается только опубликованный текст
      icon: i-lucide-check
---

Сразу после снятия статьи с публикации в результатах поиска может остаться прежний фрагмент. Если поисковый индекс и настройки публикации обновляются отдельно, поиск продолжает выполняться и в период ожидания обновления индекса.

Разработчики, создающие поиск по статьям на Vectorize, реализуют обработку, которая убирает снятые с публикации статьи и устаревшие версии, сохраняя порядок в результатах поиска.

Дата проверки: 2026-12-21

## Пример: количество совпадает, но возвращается устаревший ID

Пары «ID статьи + номер версии» используются как ключи. Индекс возвращает только ID кандидатов, а отображаемый текст после сверки получают из публичного реестра. В следующем примере в обоих случаях по 3, но фактически отобразить можно только 1.

В Python 3.13 сохраните следующий код в `example.py` и выполните `python example.py`.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE live(doc TEXT PRIMARY KEY,rev INT,title TEXT)")
db.executemany("INSERT INTO live VALUES(?,?,?)",
               [("a",2,"改訂後"),("b",1,"手順"),("d",1,"新着")])
hits = [("a",1), ("c",1), ("b",1)]
expected = set(db.execute("SELECT doc,rev FROM live"))
print("missing", sorted(expected-set(hits)))
print("stale", sorted(set(hits)-expected))
def show():
    return [title for key in hits for title, in db.execute(
        "SELECT title FROM live WHERE doc=? AND rev=?", key)]
assert show() == ["手順"]
db.execute("DELETE FROM live WHERE doc='b'")
assert show() == []
print("after removal", show())
```

Результат выполнения

```text
missing [('a', 2), ('d', 1)]
stale [('a', 1), ('c', 1)]
after removal []
```

Старая версия a и снятая с публикации c исключаются, а после отзыва b результат становится пустым. Если скрыть старый заголовок, но продолжать возвращать фрагмент из индекса как есть, это не имеет смысла. Ту же сверку применяйте к выделению результатов и подсказкам.

Для проверки спецификации используйте [Фильтрация по метаданным в Vectorize](https://developers.cloudflare.com/vectorize/reference/metadata-filtering/).

## Разделяйте сверку кандидатов и сверку всего индекса

При полной проверке мы сопоставили 883 записей в публичном D1 со специальными ID индекса и исключили 2 устаревшие версии из результатов поиска. Разность множеств из приведённого выше примера можно использовать только тогда, когда доступны все ID. Нельзя судить о том, что остальные записи не зарегистрированы, посмотрев лишь первые несколько результатов схожего поиска.

В продакшене кандидаты запрашиваются пакетно и перестраиваются в исходном порядке. Предварительная фильтрация по метаданным сокращает лишние выборки, но если учитывать момент сразу после снятия публикации, также необходима проверка статуса публикации на стороне доставки. Если сверку выполнить нельзя, поиск приостанавливается, а не возвращает устаревший текст.

См. также [Запросы и пакетное выполнение в D1](https://developers.cloudflare.com/d1/worker-api/d1-database/).

## Одним SQL-запросом возвращаем результаты поиска к публичным данным

ID индекса фиксируются как комбинация статьи и версии. Предполагается, что в Worker массив получен вызовом const { matches } = await env.INDEX.query(embedding, { topK: 8 }). Для эмбеддинга используется та же модель, что и при регистрации. Ниже мы фиксируем только этот ответ и подготавливаем специальную публичную таблицу в локальном D1.

Спецификации используемых функций можно проверить в разделах [Начальная настройка Vectorize](https://developers.cloudflare.com/vectorize/get-started/intro/) и [Заполнители в D1](https://developers.cloudflare.com/d1/worker-api/prepared-statements/).

В пустой папке последовательно выполните `npm init -y` и `npm install --save-exact miniflare@4.20260722.0`. В Node.js 24 сохраните следующий код в `lab.mjs` и запустите локальное окружение командой `node lab.mjs`. Развёртывание в Cloudflare не требуется.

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
    "CREATE TABLE live(doc TEXT PRIMARY KEY, vector_id TEXT UNIQUE, title TEXT)",
  ).run();
  await sql("INSERT INTO live VALUES('a','a:2','A'),('b','b:1','B')").run();
  async function hydrate(matches) {
    const ids = [...new Set(matches.map((m) => m.id))];
    if (!ids.length) return [];
    const marks = ids.map(() => "?").join(",");
    const { results } = await sql(
      "SELECT vector_id,title FROM live WHERE vector_id IN (" + marks + ")",
    )
      .bind(...ids)
      .all();
    const lookup = new Map(results.map((r) => [r.vector_id, r.title]));
    return ids.filter((id) => lookup.has(id)).map((id) => lookup.get(id));
  }
  const hits = ["c:1", "b:1", "a:1", "b:1", "a:2"].map((id) => ({ id }));
  assert.deepEqual(await hydrate(hits), ["B", "A"]);
  await sql("DELETE FROM live WHERE doc='b'").run();
  assert.deepEqual(await hydrate([]), []);
  console.log(await hydrate(hits));
} finally {
  await mf.dispose();
}
```

Результат проверки

```text
[ 'A' ]
```

B исчезает, остаётся только A. Не доверяйте порядку возврата из IN, а собирайте результат из исходного порядка кандидатов. Сначала заменяется публичная таблица, а до завершения регистрации новой версии в индекс допускается пропуск в поиске. При отзыве публикации также сбрасывается поисковый кэш. Для контента только для участников отделите его от публичной таблицы и добавьте условие прав доступа в SQL.

Связанная статья: [Внедрение поиска на Vectorize](/insights/cloudflare-vectorize-implementation-guide/)
