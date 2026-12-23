---
title: ¿Qué ocurre si la API, en el elemento 36, devuelve un 429? Cómo crear un lote que se puede reanudar desde donde quedó
description: Utilizando un ejemplo en el que una consulta de tarifas de envío de 47 regiones se detiene en el elemento 36, comprobamos cómo reanudar desde el punto de interrupción solo cuando las condiciones de entrada no cambian y cuál es la diferencia en el número de llamadas.
date: "2026-12-22T11:30:00+09:00"
author: gui
image: /images/insights/covers/public-image-cache-and-api-rate-limits-cover-v1.webp
tags:
  - HTTP
  - Procesamiento por lotes
  - Python
processFigure:
  eyebrow: Diagrama de estructura
  title: Consulta de tarifas de envío reanudable
  steps:
    - title: Lista de consultas
      description: Asignar una versión a las condiciones de entrada
      icon: i-lucide-inbox
    - title: Lugar de almacenamiento
      description: Registrar los elementos correctos y la siguiente posición
      icon: i-lucide-settings
    - title: Procesamiento de reanudación
      description: Continuar si las condiciones no cambian
      icon: i-lucide-check
---

Al consultar en orden las tarifas de envío de las 47 prefecturas, se alcanzó el límite de solicitudes en la consulta número 36. Si se reinicia desde el principio, cuando la cuota de uso sea más restrictiva, se volverán a consultar los 35 casos ya procesados con éxito.

La persona encargada de un lote que invoca secuencialmente una API de lectura crea un procesamiento capaz de reanudarse desde el punto de interrupción tras un 429, incluso en un proceso diferente.

Fecha de verificación: 2026-12-21

## No omitir ninguna fila fallida

Guardamos el número que se intentará a continuación. Si avanzamos el número al iniciar la recuperación, se omitirá el elemento 36 que falló. Aquí no llamamos a la API real; utilizamos una función que devuelve un 429 una sola vez.

Con Python 3.13, guarde el siguiente código en `example.py` y ejecute `python example.py`.

```python
def audit(resume, changed=False):
    saved = {}
    calls = 0
    failed = False
    version = "A"
    while len(saved) < 47:
        region = len(saved) + 1
        calls += 1
        status = 429 if region == 36 and not failed else 200
        if status == 429:
            failed = True
            current = "B" if changed else "A"
            if not resume or current != version:
                saved.clear()
            version = current
            continue
        saved[region] = (version, region * 10)
    assert set(saved) == set(range(1, 48))
    assert all(v == version for v, _ in saved.values())
    return calls

print(audit(False), audit(True), audit(True, changed=True))
assert audit(True) == 48
```

Resultado de la ejecución

```text
83 48 83
```

Desde el inicio: 36 + 47 = 83 llamadas; desde el punto de reanudación: 36 + 12 = 48 llamadas. Si cambian las condiciones, se vuelve a 83 llamadas. En la prueba sintética de consulta de tarifas de envío también fueron 83 y 48 llamadas. Como se incluye el elemento 36, quedan 12 elementos.

Para confirmar la especificación, usamos [la explicación de MDN sobre la respuesta 429](https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Status/429).

## En una API real, no reenviar de inmediato

Este bucle es un experimento para comparar el número de llamadas. En una implementación real, se comprueba el tiempo de espera indicado por el servidor, se guarda la hora en que se puede reanudar y se finaliza el procesamiento. También se definen el límite y el número de reintentos cuando no hay tiempo de espera especificado.

En esta auditoría, dentro de los 5 minutos de la misma auditoría, reanudamos solo 1 vez y verificamos de nuevo el producto, el manuscrito, las condiciones de fabricación y el inventario. Si la ejecución abarca varias corridas, guardamos los resultados correctos y el progreso en la misma transacción. En procesamiento paralelo, en lugar de una secuencia numérica, se mantiene un conjunto de identificadores de región ya procesados con éxito. Las operaciones con efectos secundarios, como la confirmación de pedidos, no pueden protegerse contra la ejecución duplicada únicamente con este método de consulta.

Consulte también [el reintento HTTP y el significado de los métodos](https://www.rfc-editor.org/rfc/rfc9110.html).

## Guardar la fecha límite de espera y cerrar la conexión

Suponiendo una tarea que se ejecuta periódicamente, la hora se pasa en segundos UTC. Aquí, Retry-After se trata solo en el formato de segundos. Si es una fecha HTTP, se convierte a fecha, se calcula la diferencia y, si no puede interpretarse, se detiene el reintento automático.

Puede confirmar las especificaciones de las funciones utilizadas en [el formato especificado para Retry-After](https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Headers/Retry-After) y en [la comunicación HTTP con urllib.request](https://docs.python.org/ja/3/library/urllib.request.html).

En una carpeta de trabajo vacía, guarde el siguiente código en `lab.py` y, con Python 3.13, ejecute `python lab.py`.

```python
import sqlite3
from contextlib import closing
from urllib.error import HTTPError

calls = []
def get(i):
    calls.append(i)
    if calls == [1,2]:
        raise HTTPError("https://example.org",429,"busy",{"Retry-After":"7"},None)
    return i*10

def tick(now, version):
    with closing(sqlite3.connect("job.db")) as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS done(v TEXT,id INT,val INT,PRIMARY KEY(v,id));
        CREATE TABLE IF NOT EXISTS gate(k TEXT PRIMARY KEY, until_s INT);
        """)
        if db.execute("SELECT 1 FROM gate WHERE k='api' AND until_s>?",(now,)).fetchone():
            return "wait"
        for i in range(1,4):
            if db.execute("SELECT 1 FROM done WHERE v=? AND id=?",(version,i)).fetchone():
                continue
            try:
                value = get(i)
            except HTTPError as e:
                if e.code != 429: raise
                with db:
                    db.execute("REPLACE INTO gate VALUES('api',?)",(now+int(e.headers["Retry-After"]),))
                return "pause"
            with db:
                db.execute("INSERT INTO done VALUES(?,?,?)",(version,i,value))
        return "done"
print([tick(t,"v1") for t in (100,106,107)])
assert calls == [1,2,2,3]
print(calls)
```

Resultado de la verificación

```text
['pause', 'wait', 'done']
[1, 2, 2, 3]
```

A los 106 segundos no se llama a la API y a los 107 segundos se vuelve a intentar el número 2.

## ¿Se puede reanudar después de terminar el proceso?

Copie `lab.py` en una carpeta vacía nueva y reemplace, a partir de `print([tick` al final, las 3 líneas por las siguientes 2 líneas.

```python
import sys
print(tick(int(sys.argv[1]), "v1"), calls)
```

En la misma carpeta, ejecute en orden `python lab.py 100`, `python lab.py 106` y `python lab.py 107`. En cada ejecución, Python termina y lo único que permanece para el siguiente proceso es `job.db`.

```text
pause [1, 2]
wait []
done [2, 3]
```

Una lista vacía indica que no se realizó ninguna consulta durante la espera. Si la última línea contiene 1, no se han podido recuperar los resultados guardados. Compruebe la ubicación de ejecución y la versión de las condiciones de entrada.

En una conexión real, sustituya get por urllib.request.urlopen con tiempo de espera, compruebe la respuesta correcta y guárdela. La fecha límite se calcula desde la hora en que se recibió realmente el 429. Aunque cambie la versión de las condiciones de entrada, se comparte la fecha límite de espera de la misma API. Si hay varios orígenes de ejecución, serialice la puesta en marcha.

Artículo relacionado: [Distribución de imágenes y límites de la API](/insights/public-image-cache-and-api-rate-limits/)
