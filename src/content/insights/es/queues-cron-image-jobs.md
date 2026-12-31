---
title: Programar la generación de imágenes con Cloudflare Queues y Cron. Diseño para cuando nadie vuelva tras el último voto
description: Con evaluación periódica y una cola, hacemos avanzar la generación de imágenes que no se activa aunque venza el plazo si solo depende de cada voto. También probamos la duplicación derivada de activaciones simultáneas.
date: "2026-12-31T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-ai-contact-chat-cover-v2.webp
tags:
  - Cloudflare Queues
  - Cron
  - Generación de imágenes
processFigure:
  eyebrow: Diagrama de arquitectura
  title: Ruta de generación desde la hora y la votación
  steps:
    - title: Votación y llegada de la hora
      description: Llama a la misma función de evaluación
      icon: i-lucide-inbox
    - title: Libro de registro de generación
      description: Garantiza la unicidad por candidato y generación
      icon: i-lucide-settings
    - title: Consumidor de Queue
      description: Si ya está completado, termina
      icon: i-lucide-check
---

Aunque compruebes cada vez que se recibe un voto si ha transcurrido 1 semana desde la publicación, si el último 1 voto llega el día 6, después nadie volverá a evaluarlo. Los procesos cuya condición cambia con el transcurso del tiempo también deben activarse desde el reloj.

La persona que crea un Worker que selecciona el objetivo de generación mediante la votación combina la activación por horario con la adquisición del derecho de ejecución tolerante a entregas duplicadas.

Fecha de verificación: 21 de 12 de 2026

## Cuando la votación y Cron cumplen la condición al mismo tiempo

Fijamos en un valor ficticio de 5 votos el número habitual de votos necesarios, y permitimos la generación con 5 votos al cabo de 24 horas, o con 1 voto al cabo de 168 horas. Si se incluye el origen de la activación en la clave del trabajo, la votación y Cron solicitarán generaciones separadas.

Con Python 3.13, guarda el siguiente código en `example.py` y ejecuta `python example.py`.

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

Resultado de la ejecución

```text
[0, 0, 1, 0]
[('a', 2, 'running')]
```

Avanzar solo el reloj no sirve: con cero votos válidos no se pone en marcha. Con 1 voto se registra 1 elemento, y en el intento 2 de la misma generación el resultado es 0 elementos. Al pasar a producción, comprobamos la generación y publicación de 44 imágenes, y este proceso no produjo ninguna generación duplicada.

Para comprobar la especificación, utilizamos [las garantías de entrega de Cloudflare Queues](https://developers.cloudflare.com/queues/reference/delivery-guarantees/).

## Rellenar el hueco posterior al envío a la cola

También puede producirse una detención entre registrar en el libro de registro y enviar a la cola. Diseña el procedimiento para recoger periódicamente las filas sin enviar y pasar a Queue el candidato y la generación. La duplicación en la entrega se absorbe mediante una actualización condicional en el receptor.

En el ejemplo, si falla en estado running no se puede reanudar. En producción, registra también la hora de inicio del procesamiento y el ID de solicitud externo, y, pasado un tiempo, consulta al destino de generación. Esto evita emitir una nueva solicitud con coste cuando la imagen ya está terminada.

Consulta también [los reintentos de Cloudflare Queues](https://developers.cloudflare.com/queues/configuration/batching-retries/).

## Reproducir la caída del Worker antes de registrar el envío correcto

En Wrangler, asigna D1 a la base de datos, un binding llamado JOBS al producer de Queues y registra un consumer para la misma cola. En triggers.crons, configura por ejemplo ["*/5 * * * *"]. El array siguiente hace las veces de cola, y due indica los segundos correspondientes a 7 días después de la publicación.

En [la configuración de Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/) y [el lado emisor y receptor de Queues](https://developers.cloudflare.com/queues/get-started/) puedes comprobar la especificación de las funciones utilizadas.

En una carpeta vacía, ejecuta en orden `npm init -y` y `npm install --save-exact miniflare@4.20260722.0`. Con Node.js 24, guarda el siguiente código en `lab.mjs` e inicia el entorno local con `node lab.mjs`. No hace falta desplegar en Cloudflare.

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

Resultado de la verificación

```text
messages 2 claims 1
```

Estos 2 elementos son mensajes simulados colocados en un array. Con `Promise.all` iniciamos en paralelo 2 procesos de consumo, y solo 1 tuvo éxito en la actualización condicional. No hemos medido el orden real de entrega de Queues ni el tiempo hasta la reentrega. Si pruebas a cambiar el argumento número 3 de `scan(10, send, true)` por `false`, quedará el registro del envío, por lo que en la siguiente pasada no se reenviará.

Desde scheduled se llama a scan(Math.floor(event.scheduledTime/1000), j => env.JOBS.send(j)). En queue se ejecuta claim para cada message.body, y solo el procesamiento que cambia 1 fila avanza a la generación. Aunque se entregue antes, puede obtenerse desde ready, y una actualización posterior a queued no lo revertirá. Al cambiar de generación, se cancelan las filas en espera de la generación anterior. Pasa el mismo id y gen a la solicitud de generación y, si la respuesta es desconocida, déjala en espera de consulta.
