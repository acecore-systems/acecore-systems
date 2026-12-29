---
title: ¿Qué se compara en una sincronización diferencial de CSV? Separar la fecha y hora de obtención de los datos de negocio
description: Cómo enviar únicamente las filas nuevas y las correcciones desde un CSV actualizado a diario. Explica, con ejemplos, los cambios en la fecha y hora de obtención, las filas ausentes y la reejecución con los mismos datos.
date: "2026-12-29T11:30:00+09:00"
author: gui
image: /images/insights/covers/private-dashboard-access-and-aggregation-cover-v1.webp
tags:
  - Python
  - CSV
  - Sincronización de datos
processFigure:
  eyebrow: Diagrama de estructura
  title: Relación entre el original y el registro de envíos
  steps:
    - title: Fuente
      description: Guardar el original y la fecha y hora de obtención
      icon: i-lucide-inbox
    - title: Determinación de diferencias
      description: Comparar los campos de negocio mediante un ID fijo
      icon: i-lucide-settings
    - title: Destino de envío
      description: Actualizar el registro una vez confirmada la aplicación
      icon: i-lucide-check
---

El archivo se actualiza a diario, pero lo único que ha cambiado realmente es la fecha y hora de obtención. Si la decisión de envío se basa en el hash del original, cada mañana todas las filas aparecerán como actualizadas.

Para quienes sincronizan CSV con un sistema externo, creamos un mecanismo que permite reenviar el mismo cambio sin omitir ninguna actualización.

Fecha de revisión: 21/12/2026

## Una fila idéntica no equivale a valores idénticos

Usamos como clave de correspondencia el ID de instalación que no cambia en los datos de origen. El nombre sí se incluye en la comparación, porque puede corregirse. Excluimos el orden de las columnas de la tabla y la fecha y hora de obtención de la decisión de envío, pero los conservamos en el original para poder investigar cualquier discrepancia.

En Python 3.13, guarda el siguiente código en `example.py` y ejecuta `python example.py`.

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

Resultado de la ejecución

```text
send ['02', '03'] review ['04']
repeat []
```

01 solo ha cambiado en la hora, 02 es una corrección y 03 es un registro nuevo. 04, que ya no aparece, queda pendiente de revisión. Incluso en los días en que la obtención se detiene a mitad de una página, no es necesario eliminar el resto de las instalaciones.

Para comprobar la especificación, utilizamos [el UPSERT de SQLite](https://www.sqlite.org/lang_upsert.html).

## Cuando no llega la confirmación de recepción

Si el proceso se detiene entre el envío y la actualización del registro, la próxima vez aparecerá la misma diferencia. En el destino, registramos juntos el ID de origen y la versión del cambio, y diseñamos el sistema para que reenviar la misma versión no aumente el historial. Los días en que cambian las reglas de normalización de nombres, primero comparamos el número de registros antes de enviarlos.

En una herramienta real de recopilación también probamos cambios que excluyen las variaciones debidas únicamente a la fecha y hora de obtención o al hash del original, y que evitan escrituras simultáneas entre la ejecución bajo demanda y el procesamiento periódico. Este ejemplo verifica cómo se determinan las diferencias. La continuidad de la operación sin supervisión y el éxito de la obtención en sitios externos se miden por separado.

Consulte también [las transacciones de SQLite](https://www.sqlite.org/lang_transaction.html).

## Almacenar juntas las diferencias y los envíos pendientes

Un ejemplo en el que un único proceso de ingesta entrega los datos al sistema receptor en orden. Como los cambios que vuelven al estado original también deben quedar en el historial, resulta problemático determinar los duplicados basándose únicamente en el hash del contenido. Dividimos A→B→A en tres versiones.

En [la lectura de CSV en Python](https://docs.python.org/ja/3/library/csv.html) puede comprobar la especificación de las funciones utilizadas.

En una carpeta de trabajo vacía, guarda el siguiente código en `lab.py` y ejecuta `python lab.py` con Python 3.13.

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

Resultado de la verificación

```text
[(1, 'A'), (2, 'B'), (3, 'A')]
```

Creamos una situación en la que la comunicación se corta inmediatamente después de aceptar el registro 1. Incluso si se reenvía, el historial consta de 3 filas. Si el sistema receptor también actualiza el valor actual, sobrescribe únicamente cuando la versión recibida es mayor que la versión actual, dentro de la misma transacción en la que se añade la fila al historial. El ID de origen se lee como cadena y se conserva el 0 inicial. Solo interpretamos las filas ausentes como eliminaciones cuando podemos verificar que se ha recuperado el conjunto completo de registros.

Artículo relacionado: [Volver a importar datos públicos](/insights/public-register-snapshot-review/)
