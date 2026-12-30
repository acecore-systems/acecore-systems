---
title: Si el recorrido de un bot de Discord se detiene, ¿desde qué mensaje se debe reanudar la lectura?
description: Para no perder ninguna publicación aunque el recorrido se detenga, actualizamos simultáneamente el guardado de mensajes y la posición de recuperación, y distinguimos los casos en los que se desconoce el resultado de una respuesta.
date: "2026-12-30T11:30:00+09:00"
author: gui
image: /images/insights/covers/ai-chat-markdown-link-safety-cover-v2.webp
tags:
  - Discord
  - Bot
  - SQLite
processFigure:
  eyebrow: Diagrama de estructura
  title: Gestión de la posición de recorrido y las respuestas
  steps:
    - title: Proceso de recorrido
      description: Obtener de más antiguo a más reciente
      icon: i-lucide-inbox
    - title: Bandeja de entrada y progreso
      description: Guardar en la misma transacción
      icon: i-lucide-settings
    - title: Proceso de respuesta
      description: Verificar si la entrega es incierta
      icon: i-lucide-check
---

El bot recuperó en conjunto 3 mensajes y se detuvo en el 2. Si se reanuda desde el ID del 3 último visto, ni el 2 ni el 3 se procesarán. Definamos hasta qué punto consideramos que algo está «leído».

Los desarrolladores de un bot que guarda el historial de Discord crean un proceso de recorrido que no salta ningún mensaje, incluso si durante una interrupción se acumulan varias páginas de publicaciones.

Fecha de verificación: 2026-12-21

## Antes de responder, cree un punto de reanudación

El progreso solo avanza cuando el contenido recuperado se ha guardado localmente. Las respuestas las gestiona otro proceso. Aquí limitamos el alcance a un único canal y utilizamos números secuenciales como ID de mensaje ficticios.

Con Python 3.13, guarde el siguiente código como `example.py` y ejecute `python example.py`.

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

Resultado de la ejecución

```text
resume after 1
send [(1,), (3,)]
```

Si se detiene durante el guardado del mensaje 2, se revierten tanto la inserción en la bandeja de entrada como el avance del progreso. Tras volver a leer los mensajes, si se excluye de la respuesta automática el mensaje 2, cuyo resultado de envío se desconoce, quedan el 1 y el 3. En una conversación en la que el orden es importante, también se deja en espera el 3.

Para consultar las especificaciones, utilice [los límites de solicitudes de la API de Discord](https://docs.discord.com/developers/topics/rate-limits).

## Distinga los reintentos al obtener y al enviar

En un bot en producción, las solicitudes GET para recuperar respuestas anteriores se acumularon y, debido a un 429, el recorrido se detuvo durante unos 10 minutos. Redujimos el número de consultas y cambiamos la lógica para que, en el caso de las solicitudes GET, se espere el tiempo indicado antes de reintentar. Si la respuesta se interrumpe después de enviar una respuesta, es posible que ya se haya publicado. Antes de enviar, dejamos una marca de procesamiento en curso y, al reiniciar, comprobamos esa marca junto con el historial de envíos.

Los ID reales no son secuenciales. Mantenga una posición de recuperación por canal, no salte ninguna página intermedia y conserve tal cual los ID recuperados.

Consulte también [las transacciones de SQLite](https://www.sqlite.org/lang_transaction.html).

## Retroceda desde la página más reciente hacia el pasado y confirme solo al llegar al límite anterior

Llame primero a GET /channels/{channel.id}/messages sin especificar before y, a partir de la siguiente página, especifique el ID mínimo de la página como before. En la prueba, hemos reducido 1 página a 2 mensajes. Mantenga los ID como cadenas durante la comunicación y conviértalos a enteros de Python solo al compararlos.

Con [la comunicación HTTP mediante urllib.request](https://docs.python.org/ja/3/library/urllib.request.html) puede consultar las especificaciones de las funciones utilizadas.

En una carpeta de trabajo vacía, guarde el siguiente código como `lab.py` y ejecútelo con Python 3.13 usando `python lab.py`.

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

Resultado de la verificación

```text
[25, 41, 73, 91]
```

Aunque se detenga en la página 1, la posición anterior sigue siendo 10. Si guarda primero el 91, saltará el 25 y el 41. En la práctica, limite el recorrido a uno por canal y no convierta un 429 intermedio ni un error de permisos en una lista vacía. Las respuestas se procesan en orden cronológico ascendente sobre el rango confirmado una vez que el recorrido termina correctamente. Con este método no es posible restaurar publicaciones eliminadas.

Artículo relacionado: [Evaluación de los textos de respuesta](/insights/ai-reply-capability-guardrails/)
