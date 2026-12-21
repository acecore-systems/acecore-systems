---
title: "Migrar Dynmap a teselas de 512px: verificación pública y limpieza de R2"
description: "Cómo comprobar área de renderizado, imágenes normales y de zoom, y almacenamiento R2. Un ejemplo de ocho servidores y 89 mapas explica controles antes del borrado y condiciones para comparar costes."
date: "2026-09-27T22:40:00+09:00"
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
image: /images/insights/dynmap-512-migration.webp
tags: ["Tecnología", "Cloudflare"]
callout:
  type: note
  title: "Alcance de la verificación"
  text: "Una auditoría de producción del 11 de septiembre de 2026 confirmó la migración y la eliminación de imágenes antiguas. No hemos verificado la factura ni una tasa de ahorro en operación normal."
processFigure:
  title: "Mapas"
  steps:
    - title: "Entrada"
      description: "511 / 512 / 513 / 1024 px"
      icon: i-lucide-inbox
    - title: "Comprobación"
      description: "Mapas"
      icon: i-lucide-settings
    - title: "Resultado"
      description: "511 1"
      icon: i-lucide-check
articleKind: implementation
---

Cambiamos el formato de las imágenes de un Dynmap que distribuye mapas desde Cloudflare R2 y limpiamos los datos antiguos. El alcance fue de ocho servidores y 89 mapas. El orden era esencial: comprobar las imágenes nuevas en público antes de borrar las antiguas.

## Qué comparar antes de migrar las teselas de Dynmap

Compare imágenes normales y de zoom sobre la misma área antes de elegir teselas de 512px. Registre por separado las solicitudes de lectura y las escrituras de renderizado. Enumere los prefijos antiguos y decida si borrarlos tras comprobar las imágenes públicas y su regeneración desde el mundo.

[R2：Medir almacenamiento y operaciones](https://developers.cloudflare.com/r2/platform/metrics-analytics/)

## Migración gradual con un área de renderizado limitada

Unificamos los mapas de producción en imágenes de 512px. Para los 21 mapas que necesitaban renderizado adicional, limitamos el área a un radio de 2.000 bloques alrededor del centro público. No esperamos a renderizar el mundo entero; las actualizaciones normales continuaron durante la transición.

También mejoramos los reintentos tras fallos de comunicación con R2, la conservación de actualizaciones pendientes tras errores de escritura y la distinción entre una imagen de zoom ausente y un error de lectura. El [PR #9 del fork de Dynmap](https://github.com/acecore-systems/dynmap/pull/9) documenta la recuperación de las actualizaciones de zoom tras reiniciar. Estas mejoras no eliminan los posibles fallos internos de Cloudflare.

<figure class="article-diagram" data-layout="flow" data-tone="green" data-count="3" aria-labelledby="diagram-dynmap-512-migration">
  <figcaption>
    <strong id="diagram-dynmap-512-migration">Retirar los datos antiguos solo tras verificar las imágenes nuevas</strong>
    <span>Audita la salida pública y el almacenamiento antes de limpiar. Las imágenes antiguas no tienen copia y el ahorro en operación normal no está verificado.</span>
  </figcaption>
  <ol class="article-diagram__nodes">
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">1</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M3 5l9-3 9 3v14l-9 3-9-3z M12 2v20 M3 5l9 3 9-3 M3 12l9 3 9-3"/>
        </svg>
      </span>
      <strong>Limitar el área y generar imágenes nuevas</strong>
      <span>Define el alcance de 512px y el área de renderizado; genera imágenes nuevas mientras continúan las actualizaciones habituales.</span>
    </li>
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">2</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15z M16 16l5 5"/>
        </svg>
      </span>
      <strong>Auditar imágenes públicas y almacenamiento</strong>
      <span>Comprueba por separado imágenes normales y de zoom, recursos web, JSON en vivo y prefijos de almacenamiento previstos.</span>
    </li>
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">3</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M4 7h16 M9 7V4h6v3 M7 7l1 14h8l1-14"/>
        </svg>
      </span>
      <strong>Limpiar los datos antiguos tras la auditoría</strong>
      <span>Elimina imágenes y hashes antiguos tras la auditoría. No tienen copia; si se necesitan, hay que volver a renderizarlos desde el mundo.</span>
    </li>
  </ol>
</figure>

## Verificar por separado el mapa público y el almacenamiento

Tras el cambio, comprobamos una imagen normal y otra de zoom para cada uno de los 89 mapas publicados: 178 imágenes en total. Confirmamos que tenían 512px y revisamos los recursos web y la actualización del JSON en vivo. En R2 auditamos que las rutas coincidieran con los 89 prefijos de mapas de producción y que 192 prefijos antiguos de imágenes normales y diurnas estuvieran vacíos.

Solo entonces eliminamos 11.707.356 objetos de imágenes y archivos hash antiguos, unos 51,71 GB. No existe copia del contenido de esas imágenes; si hicieran falta, habría que renderizarlas de nuevo a partir de los mundos. Conservamos las imágenes actuales, los mundos y las copias de configuración y JAR. Una auditoría final confirmó que no quedaban imágenes antiguas, datos de transición ni hashes antiguos, más allá de la salida correcta del proceso de borrado.

## El cambio de capacidad no equivale a un cambio en la factura

En dos periodos consecutivos de 24 horas que incluían trabajos de migración, los PutObject correctos bajaron de 240.835 a 90.423. Como ambos periodos incluían la migración, no representan una tasa de reducción durante el uso normal ni una estimación del coste mensual. La factura sigue sin verificarse.

En migraciones similares, consulte por separado las [métricas de operaciones y almacenamiento de R2](https://developers.cloudflare.com/r2/platform/metrics-analytics/) y verifique el mapa público, las imágenes actuales y los datos antiguos en ese orden. Defina el alcance del borrado y cómo recuperar los datos antes de eliminarlos.

## Mapas — Prueba local

Guarda el código como `check.mjs` en una carpeta vacía y ejecuta `node check.mjs`. Basta con Node.js 24.24.0.

```js
for (const width of [511, 512, 513, 1024]) {
  console.log(width, Math.ceil(width / 512));
}
```

**Salida comprobada (2026-12-21)**

```text
511 1
512 1
513 2
1024 2
```

A 513px incluye la última columna parcial. Suma el desplazamiento izquierdo antes de redondear hacia arriba. Calcula almacenamiento y zoom aparte.
