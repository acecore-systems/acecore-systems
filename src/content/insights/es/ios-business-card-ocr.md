---
title: Separar número principal, directo y fax con OCR de tarjetas en iPhone. Convertir los resultados de reconocimiento de Vision en candidatos de entrada
description: Método para clasificar las líneas de tarjetas de presentación leídas con Vision en números directos, principales y de fax. Se definen las condiciones de corrección manual a partir de ejemplos con dígitos de ancho completo y líneas con varios encabezados.
date: "2027-01-02T11:30:00+09:00"
author: gui
image: /images/insights/covers/profile-import-draft-boundaries-cover-v1.webp
tags:
  - iOS
  - Vision
  - OCR
processFigure:
  eyebrow: Diagrama del proceso
  title: De la tarjeta de presentación a los candidatos de registro
  steps:
    - title: Cámara
      description: Alinear el área de la tarjeta de presentación
      icon: i-lucide-inbox
    - title: Vision
      description: Obtener las líneas reconocidas y su posición
      icon: i-lucide-settings
    - title: Pantalla de registro
      description: Separar candidatos y elementos que requieren revisión
      icon: i-lucide-check
---

Al leer una tarjeta de presentación, todos los números coincidían, pero el número de fax acabó en el campo de teléfono. Si se separa el proceso que lee los caracteres del proceso que decide a qué campo de entrada corresponde cada uno, se puede mejorar este último sin tener que volver a tomar la misma foto.

La persona que crea la pantalla de captura de tarjetas vincula mediante coordenadas las etiquetas y los números reconocidos por separado por Vision.

Fecha de verificación: 2026/12/21

## Primero, probar la clasificación solo con líneas de reconocimiento ficticias

Suponemos una tarjeta de presentación horizontal en la que la etiqueta y el número están en la misma línea. Normalizamos los dígitos de ancho completo y conservamos solo las líneas que contienen una etiqueta y un número. Los números siguientes son solo ilustrativos.

Con Python 3.13, guarde el siguiente código en `example.py` y ejecute `python example.py`.

```python
import re, unicodedata
rows = ["代表 ００-００００-０００１","直通 00-0000-0002",
        "FAX 00-0000-0003","TEL / FAX 00-0000-0004"]
by_label, review = {}, []
for raw in rows:
    line = unicodedata.normalize("NFKC", raw).upper()
    labels = re.findall("直通|代表|FAX|TEL", line)
    numbers = re.findall(r"(?<!\d)0\d{1,3}-\d{1,4}-\d{4}(?!\d)", line)
    if len(labels) == len(numbers) == 1:
        by_label.setdefault(labels[0], []).append(numbers[0])
    else:
        review.append(line)
assert len(review) == 1 and by_label["直通"] == ["00-0000-0002"]
print(by_label)
print("review", review)
```

Resultado de la ejecución

```text
{'代表': ['00-0000-0001'], '直通': ['00-0000-0002'], 'FAX': ['00-0000-0003']}
review ['TEL / FAX 00-0000-0004']
```

El número principal, el directo y el fax se convierten en candidatos separados, y solo las líneas compartidas quedan pendientes de confirmación. Incluso cuando hay varias filas con la misma etiqueta, se mantiene el array y no se sobrescribe con solo el último valor. Esta expresión regular se limita a los ejemplos con guiones.

Para consultar las especificaciones, se utiliza [el reconocimiento de texto en imágenes de Apple Vision](https://developer.apple.com/documentation/vision/recognizing-text-in-images).

## Cómo pasar el resultado de Vision

A continuación se muestra un ejemplo de lectura de líneas reconocidas desde un CGImage con la orientación corregida. El reconocimiento se ejecuta en un lugar que no bloquee el dibujo de la pantalla. En un diseño de 2 columnas, no nos quedamos solo con las cadenas de texto: conservamos el boundingBox de cada línea y damos prioridad a los candidatos de la misma columna y la misma sección.

Durante el desarrollo, revisamos nombres con cargos, varios números y cancelaciones de captura, y distribuimos una compilación interna. Aquí, el resultado de la ejecución es solo la clasificación de las cadenas. En papel, variamos la inclinación y la iluminación, y contamos por separado la precisión del propio número y la precisión de su ubicación asignada.

Lo siguiente es un extracto para integración. No está incluido en el resultado de ejecución anterior.

```swift
import Vision
import CoreGraphics

func lines(_ image: CGImage) throws -> [(String, CGRect)] {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["ja-JP", "en-US"]
    try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
    return (request.results ?? []).compactMap { row in
        guard let best = row.topCandidates(1).first else { return nil }
        return (best.string, row.boundingBox)
    }
}
```

Consulte también [VNRecognizeTextRequest de Apple](https://developer.apple.com/documentation/vision/vnrecognizetextrequest).

## Cuando un número directo está justo debajo del fax, cómo medir la proximidad

En el callback de finalización de VNDocumentCameraViewController, se obtiene scan.imageOfPage(at:), se corrige la rotación y se pasa a las lines anteriores. Se conservan minX, midY y height de cada rectángulo. A continuación se muestra una tarjeta de una sola columna con la etiqueta a la izquierda y el número a la derecha.

En [Escaneo de documentos con VisionKit](https://developer.apple.com/documentation/visionkit/vndocumentcameraviewcontroller) puede comprobar las especificaciones de las funciones utilizadas.

En una carpeta de trabajo vacía, guarde el siguiente código en `lab.py` y ejecútelo con Python 3.13 mediante `python lab.py`.

```python
labels=[("FAX",.1,.81,.04),("直通",.1,.75,.04)]
numbers=[("0001",.3,.80,.04),("0002",.3,.75,.04),("0003",.3,.78,.08)]
def match(number):
    digits,x,y,h=number
    hits=[name for name,lx,ly,lh in labels
          if 0<x-lx<.45 and abs(y-ly)<=max(h,lh)*.55]
    return hits[0] if len(hits)==1 else "確認"
result=[(n[0],match(n)) for n in numbers]
assert [v for _,v in result]==["FAX","直通","確認"]
print(result)
```

Resultado de la verificación

```text
[('0001', 'FAX'), ('0002', '直通'), ('0003', '確認')]
```

El 0.55 de la altura es la tolerancia de prueba. El elemento 3 está al alcance de ambas filas, por lo que se detiene la entrada automática. En diseños de varias columnas, primero se restringen los candidatos por el rango de cada columna y, si quedan varios números para la misma etiqueta, se envían conjuntamente para su confirmación. Al mostrar la página superpuesta, se convierte el rectángulo con origen en la esquina inferior izquierda en la distancia desde el borde superior 1−maxY y se añade el margen de la imagen.

Artículo relacionado: [Confirmación del borrador antes del registro](/insights/profile-import-draft-boundaries/)
