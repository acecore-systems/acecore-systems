---
title: Impida que la búsqueda de Vectorize muestre artículos antiguos. Cómo contrastarlos con la versión pública de D1
description: Probamos, con un conjunto de datos reducido, cómo excluir los artículos retirados y los extractos anteriores a una revisión contrastando los candidatos de Vectorize con el registro público de D1.
date: "2026-12-28T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-cloudflare-site-architecture-cover-v2.webp
tags:
  - Vectorize
  - Cloudflare D1
  - Búsqueda en el sitio
processFigure:
  eyebrow: Diagrama de arquitectura
  title: De los candidatos de búsqueda a los resultados públicos
  steps:
    - title: Índice
      description: Devuelve ID con versión
      icon: i-lucide-inbox
    - title: Registro público
      description: Contrasta por ID de documento y versión
      icon: i-lucide-settings
    - title: Pantalla de búsqueda
      description: Muestra solo el contenido público
      icon: i-lucide-check
---

Justo después de marcar un artículo como privado, pueden quedar extractos anteriores en los resultados de búsqueda. En una configuración en la que el índice de búsqueda y los ajustes de publicación se actualizan por separado, la búsqueda sigue ejecutándose mientras se espera a que se actualice el índice.

Quienes crean la búsqueda de artículos con Vectorize implementan un proceso para eliminar los artículos privados y las versiones antiguas conservando el orden de los resultados de búsqueda.

Fecha de revisión: 21 de 12 de 2026

## Ejemplo en el que se recuperan ID antiguos aunque coincida el recuento

Combinamos el ID del artículo y el número de versión. El índice solo devuelve los ID candidatos, y el texto que se muestra se obtiene del registro público tras la comprobación. En el siguiente ejemplo, ambas partes tienen 3 elementos, pero en realidad solo se puede mostrar 1.

Con Python 3.13, guarde el siguiente código en `example.py` y ejecute `python example.py`.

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

Resultado de la ejecución

```text
missing [('a', 2), ('d', 1)]
stale [('a', 1), ('c', 1)]
after removal []
```

Se excluyen la versión antigua de a y el artículo no publicado c, y después de retirar b el resultado queda vacío. Ocultar un título antiguo no sirve de nada si se devuelve tal cual el extracto del índice. Aplique la misma comprobación también a los resaltados y las sugerencias.

Para consultar las especificaciones, utilice [Filtrado por metadatos de Vectorize](https://developers.cloudflare.com/vectorize/reference/metadata-filtering/).

## Separar la comprobación de candidatos de la comprobación de todo el índice

En la comprobación completa, contrastamos D1 público, con 883 elementos, frente a los ID de índice dedicados, y excluimos 2 versiones antiguas de los resultados de búsqueda. La diferencia de conjuntos anterior solo se puede usar cuando se conocen todos los ID. No se puede juzgar que el resto no está registrado mirando solo los primeros elementos de una búsqueda por similitud.

En producción, consulte los candidatos en conjunto y vuelva a ordenarlos según su relevancia original. El filtrado previo por metadatos reduce las recuperaciones innecesarias, pero, si también hay que tener en cuenta el momento inmediatamente posterior a retirar un artículo de la publicación, hace falta una verificación de publicación en el lado de distribución. Si la comprobación no es posible, no devuelva el texto antiguo y suspenda temporalmente la búsqueda.

Consulte también [Consultas y ejecución por lotes en D1](https://developers.cloudflare.com/d1/worker-api/d1-database/).

## Volver a vincular los resultados de búsqueda con los datos públicos mediante una sola consulta SQL

Fijamos el ID del índice como combinación del artículo y la versión. Se presupone que se pasa el arreglo obtenido en Worker con const { matches } = await env.INDEX.query(embedding, { topK: 8 }). Utilice el mismo modelo de embeddings que en el registro. A continuación, fijamos solo esa respuesta y preparamos una tabla exclusiva para publicación en D1 local.

Puede consultar las especificaciones de las funciones que va a usar en [Configuración inicial de Vectorize](https://developers.cloudflare.com/vectorize/get-started/intro/) y en [Marcadores de posición de D1](https://developers.cloudflare.com/d1/worker-api/prepared-statements/).

En una carpeta vacía, ejecute en orden `npm init -y` y `npm install --save-exact miniflare@4.20260722.0`. Con Node.js 24, guarde el siguiente código en `lab.mjs` y ejecute `node lab.mjs` para iniciar el entorno local. No es necesario desplegar en Cloudflare.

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

Resultado de la verificación

```text
[ 'A' ]
```

B desaparece y solo queda A. No confíe en el orden devuelto por la cláusula IN; construya el resultado a partir del orden de los candidatos. La tabla pública se sustituye primero, y el diseño asume que puede haber omisiones en la búsqueda hasta completar el registro de la nueva versión en el índice. Al retirar un artículo de la publicación, descarte también la caché de búsqueda. Si es solo para miembros, sepárelo de la tabla pública y añada el permiso de visualización como condición en la SQL.

Artículo relacionado [Introducción a la búsqueda con Vectorize](/insights/cloudflare-vectorize-implementation-guide/)
