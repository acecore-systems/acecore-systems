---
title: Automatiza las pruebas de renderizado de Paper y Dynmap. Cuando restauras el terreno, ¿vuelve el mapa a su estado original?
description: Compara antes y después de cambiar y retirar bloques en un mundo de prueba de Minecraft. Descubre cómo evitar que un mapa con el renderizado detenido se apruebe por error.
date: "2026-12-26T11:30:00+09:00"
author: gui
image: /images/insights/covers/minecraft-latency-investigation-cover-v1.webp
tags:
  - Minecraft
  - Paper
  - Dynmap
processFigure:
  eyebrow: Diagrama
  title: Comprobación del renderizado y la restauración
  steps:
    - title: Mundo de prueba
      description: Guardar el renderizado inicial
      icon: i-lucide-inbox
    - title: Cambiar el terreno
      description: Esperar el cambio en la tesela objetivo
      icon: i-lucide-settings
    - title: Restaurar el terreno
      description: Volver a comprobar si desaparece la diferencia
      icon: i-lucide-check
---

Si abres la imagen del mapa y, después de cambiar un bloque, sigue mostrando la imagen anterior, significa que la actualización está detenida. Si solo comparas el estado inicial con el restaurado, incluso un mapa que nunca se actualizó pasará la prueba.

Quienes quieran determinar automáticamente si un cambio de terreno en Paper se ha reflejado en Dynmap crearán una prueba capaz de distinguir una recompresión de teselas de un cambio real de renderizado.

Fecha de comprobación: 2026/12/21

## Incluir también el cambio intermedio como condición para superar la prueba

En un mundo de prueba con las mismas condiciones de renderizado, se guardan las teselas normales antes del cambio, después del cambio y tras la retirada en carpetas diferentes. El siguiente ejemplo solo pone a prueba el proceso de comparación. Utiliza pequeñas secuencias de bytes en lugar de imágenes, por lo que puede probarse sin un servidor.

Con Python 3.13, guarda el siguiente código en `example.py` y ejecuta `python example.py`.

```python
from pathlib import Path
from hashlib import sha256
from tempfile import TemporaryDirectory

def snapshot(folder):
    return {p.relative_to(folder).as_posix(): sha256(p.read_bytes()).hexdigest()
            for p in folder.rglob("*.png")}
def diff(a,b):
    return sorted(k for k in a.keys() | b.keys() if a.get(k) != b.get(k))

with TemporaryDirectory() as temp:
    root = Path(temp)
    files = [root/f"{i}.png" for i in range(3)]
    for p in files:
        p.write_bytes(b"original")
    before = snapshot(root)
    assert before
    for p in files[:2]:
        p.write_bytes(b"changed")
    middle = snapshot(root)
    for p in files[:2]:
        p.write_bytes(b"original")
    after = snapshot(root)
    assert diff(before,middle) == ["0.png","1.png"]
    assert before == after
    print(diff(before,middle), diff(before,after))
```

Resultado de la ejecución

```text
['0.png', '1.png'] []
```

Solo cambian las 2 teselas afectadas, y la diferencia tras la restauración está vacía. En pruebas aisladas reales, también comprobamos con Paper 1.21.4 y 26.2 que al cambiar 64 bloques variaban 2 teselas normales y volvían a coincidir tras la retirada. El número de teselas varía según la posición del terreno y el área de renderizado.

Para comprobar la especificación, consulta [Ejecución de tareas e hilos en Paper](https://docs.papermc.io/paper/dev/scheduler/).

## Qué hay que esperar en un mundo real

En una superficie plana de prueba, fija las coordenadas y el punto de vista y completa primero el renderizado completo. A continuación, coloca a la misma altura un bloque llamativo de 8×8 y espera a que se actualice la imagen afectada. Para no declarar estabilidad antes de que cambie el objetivo, comprueba en este orden: detección del cambio, resolución de la cola de renderizado y coincidencia en recargas consecutivas. Si se agota el tiempo, la prueba falla.

Realiza las operaciones con bloques en el hilo de ejecución adecuado del servidor y delega la comparación de imágenes a un proceso separado. Si cambia el método de compresión PNG, el archivo será distinto aunque la imagen sea la misma. Cuando aparezcan diferencias, compara también los píxeles decodificados.

Consulta también [el código fuente y la configuración de Dynmap](https://github.com/webbukkit/dynmap).

## Esperar a que, tras convertir el PNG de nuevo a píxeles, coincida 2 veces seguidas

Prepara el entorno con python -m pip install Pillow. El objetivo es una tesela con el mapa diurno y el zoom fijados en 1. Suponiendo que el número de renderizados pendientes y la tesela se pueden obtener al mismo tiempo, primero probaremos la comprobación con un PNG en memoria.

En [los comandos de operación de Dynmap](https://github.com/webbukkit/dynmap/wiki/Commands) y [la carga de imágenes con Pillow](https://pillow.readthedocs.io/en/stable/reference/Image.html) puedes comprobar las especificaciones de las funciones utilizadas.

Guarda el siguiente código como `lab.py` en una carpeta de trabajo vacía y ejecuta `python lab.py` con Python 3.13.

```python
from io import BytesIO
from PIL import Image
from hashlib import sha256
def tile(color,level):
    b=BytesIO()
    Image.new("RGB",(32,32),color).save(b,"PNG",compress_level=level)
    return b.getvalue()
def pixels(data):
    with Image.open(BytesIO(data)) as image:
        return image.size,sha256(image.convert("RGBA").tobytes()).digest()
def wait(samples,previous):
    last=None
    for n,(jobs,data) in enumerate(samples,1):
        current=pixels(data)
        if jobs or current==previous:
            last=None
            continue
        if current==last: return n,current
        last=current
    raise TimeoutError
a,b,c=tile("green",0),tile("red",6),tile("green",9)
assert a!=c and pixels(a)==pixels(c)
n,changed=wait([(0,a),(1,b),(0,b),(0,b)],pixels(a))
m,restored=wait([(0,b),(0,a),(0,c)],changed)
assert restored==pixels(a)
print(n,m,restored==pixels(a))
try: wait([(0,a)]*4,pixels(a))
except TimeoutError: print("unchanged")
else: raise AssertionError
```

Resultado de la verificación

```text
4 3 True
unchanged
```

El cambio se confirma en la comprobación número 4 y la restauración en la número 3. En un servidor real, en un mundo de prueba aislado, guardaremos el estado de los bloques en una posición visible y la tesela, y colocaremos una marca en el hilo del servidor. En un proceso separado, supervisaremos 1 vez por segundo, hasta un máximo de 60 comprobaciones, y programaremos también en caso de fallo una restauración, desde finally, al estado original del bloque. Tras la restauración, esperaremos de nuevo utilizando como referencia los píxeles del momento del cambio. Como el número de renderizados pendientes no puede conocerse solo a partir de la imagen, si no se puede obtener, lo registraremos como no verificado.

Artículo relacionado [Migración de teselas del mapa](/insights/dynmap-512-migration/)
