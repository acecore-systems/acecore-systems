---
title: Cuando el SQL de Durable Objects lee demasiado, recupera el historial más reciente de cada producto con un índice
description: Comparamos el plan de búsqueda de SQLite antes y después de añadir un índice. Explicamos por qué disminuyeron las lecturas con datos sintéticos de 477 productos y qué debe medir en Durable Objects.
date: "2026-12-23T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-performance-tuning-cover-v2.webp
tags:
  - Cloudflare
  - SQLite
  - Durable Objects
processFigure:
  eyebrow: Esquema del proceso
  title: Decisión de sincronización por producto
  steps:
    - title: Procesamiento de sincronización
      description: Pasar un ID de producto
      icon: i-lucide-inbox
    - title: Tabla de historial
      description: Buscar por ID de producto y número de secuencia
      icon: i-lucide-settings
    - title: Decisión de envío
      description: Comparar la versión confirmada más reciente
      icon: i-lucide-check
---

Al reproducir la sincronización de productos que se ejecuta cada minuto con datos sintéticos de 477 productos, la lectura de la búsqueda de historial superó los diez millones de filas. Esto se debe a que, cada vez que se comprueba por producto «qué versión fue la última enviada», se volvía a leer el historial confirmado, que no deja de crecer.

Este artículo está dirigido a desarrolladores que ejecutan la sincronización por producto en Durable Objects con backend de SQLite. Ejecutaremos la misma búsqueda 2 veces en un objeto local y determinaremos si es posible reducir el número de filas leídas sin cambiar el valor devuelto.

Fecha de verificación: 2026-12-21

## LIMIT 1 tampoco reduce las filas recorridas en la búsqueda

Imaginemos un registro donde los números de secuencia aumentan por producto. Lo que buscamos es el valor asociado al número de secuencia máximo de un producto. Colocamos el ID de producto al principio de la condición de búsqueda y, a continuación, la clave de ordenación. Primero, comprobemos localmente por separado el valor devuelto y el plan de búsqueda.

Con Python 3.13, guarde el siguiente código en `example.py` y ejecute `python example.py`.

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

Resultado de la ejecución

```text
['SCAN log', 'USE TEMP B-TREE FOR ORDER BY']
['SEARCH log USING INDEX latest (item=?)']
42-39
```

El plan inicial muestra SCAN y, tras crear el índice, SEARCH junto con el nombre del índice. En ambos casos, la respuesta es 42-39. Dado que el nombre que se muestra para el plan varía según la versión de SQLite, aquí solo se verifica automáticamente el valor.

Para confirmar las especificaciones, utilice [los planes de búsqueda de SQLite](https://www.sqlite.org/eqp.html).

## Antes de llevarlo a Durable Objects

En un objeto con backend de SQLite, pase el mismo SELECT a ctx.storage.sql.exec y registre rowsRead del cursor. Mida por separado la creación del índice al iniciar por primera vez y las lecturas en funcionamiento normal. Si repite el procesamiento por producto, sume el total correspondiente a 1 ciclo completo.

Lo siguiente es un extracto para su integración. No está incluido en el resultado de la ejecución anterior.

```javascript
// SQLite バックエンドの Durable Object 内で、上と同じ表を使う例
const cursor = ctx.storage.sql.exec(
  "SELECT value FROM log WHERE item=? ORDER BY rev DESC LIMIT 1",
  itemId,
);
const row = cursor.toArray()[0];
console.log({ rowsRead: cursor.rowsRead, found: Boolean(row) });
```

En una prueba independiente realizada con Workerd reproduciendo la sincronización de 477 productos, la búsqueda en el historial se redujo de 10,011,276 filas a 43,880 filas. La cifra de aproximadamente el 99.56% corresponde a esta búsqueda. El pequeño registro anterior es un material didáctico para observar el plan de búsqueda y no indica el importe facturado ni la tasa de reducción en todo el entorno de producción.

Si el registro existente contiene números de secuencia duplicados, la creación de un índice único fallará. Si el registro solo contiene una marca de tiempo, elija primero un ID que determine el orden entre las marcas de tiempo iguales.

Consulte también [la API de almacenamiento SQLite de Durable Objects](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/).

## Medir el número de filas en un Durable Object real

A continuación, cree un objeto y mida el antes y el después de crear el índice en la misma instancia. Para uso exclusivamente local, comience siempre con un área vacía. Como queremos que el par formado por el ID de producto y el número de secuencia sea único, compruebe antes de la migración si hay duplicados con GROUP BY item, rev HAVING COUNT(*) > 1.

En [Creación de Durable Objects](https://developers.cloudflare.com/durable-objects/get-started/) puede consultar las especificaciones de las funciones utilizadas.

En una carpeta vacía, ejecute `npm init -y` y `npm install --save-exact miniflare@4.20260722.0` en ese orden. Con Node.js 24, guarde el siguiente código en `lab.mjs` e inicie el entorno local con `node lab.mjs`. No es necesario desplegar en Cloudflare.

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

Resultados de la verificación

```text
19 1020 1
```

La salida muestra el número de secuencia más reciente, el número de filas sin índice y el número de filas con índice. Si utiliza el mismo objeto por segunda vez, el índice ya existirá y no podrá comparar la magnitud de la mejora. Finalice el proceso de medición y vuelva a crearlo. En producción, excluya la creación de la tabla y la inserción de los datos iniciales del procesamiento de solicitudes y compare primero, en un solo objeto, tanto el tiempo de escritura como las lecturas.

Artículo relacionado: [Sincronización de datos de búsqueda](/insights/cloudflare-vectorize-safe-implementation/)
