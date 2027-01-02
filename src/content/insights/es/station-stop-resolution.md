---
title: «La estación de Funabashi» mezcla paradas de autobús lejanas. Hasta dónde normalizar los nombres de estaciones en la búsqueda de rutas
description: A partir de un caso en el que paradas de autobús con el mismo nombre que estaciones se mezclan en una búsqueda de rutas, se presenta JavaScript que filtra los candidatos teniendo en cuenta el ancho de los caracteres, los nombres de las líneas y el tipo de transporte.
date: "2027-01-01T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-seo-and-structured-data-cover-v2.webp
tags:
  - Búsqueda de rutas
  - Unicode
  - JavaScript
processFigure:
  eyebrow: Esquema del proceso
  title: Flujo de selección de una estación a partir del término de búsqueda
  steps:
    - title: Campo de búsqueda
      description: Normalizar los espacios y el ancho de los caracteres
      icon: i-lucide-inbox
    - title: Filtrado de candidatos
      description: Contrastar el tipo de transporte y el nombre
      icon: i-lucide-settings
    - title: Grupo de estaciones
      description: Si es único, seleccionarlo; si hay varios, mostrarlos
      icon: i-lucide-check
---

Al buscar «la estación JR de Funabashi», incluso una parada de autobús llamada «Funabashi» situada en otra región aparece entre los candidatos. Si se elimina «estación» antes de buscar, también se pierde la pista de que el usuario especificó el ferrocarril.

La persona que implemente la selección de candidatos por nombre de estación creará una lógica que conserve las estaciones con el mismo nombre y las ordene por proximidad a la ubicación actual.

Fecha de comprobación: 21 de 12 de 2026

## Decidir qué información conservar antes de la normalización

La tabla siguiente es un índice ficticio. Los registros por línea de una misma estación se agrupan mediante un ID de grupo. En cambio, las estaciones con el mismo nombre situadas en regiones distintas conservan ID diferentes. Es un ejemplo simplificado que solo trata el prefijo JR.

Este es un ejemplo de ejecución con Node.js 24. Guarde el siguiente código como `example.mjs` y ejecute `node example.mjs`.

```javascript
import assert from "node:assert/strict";
const rows = [
  ["船橋", "rail", "R1", "JR"],
  ["船橋", "rail", "R1", "私鉄"],
  ["船橋", "bus", "B1", "市内"],
  ["船橋", "bus", "B2", "郊外"],
  ["中央", "rail", "R2", "JR"],
  ["中央", "rail", "R3", "JR"],
];
function search(raw) {
  let q = raw.normalize("NFKC").replace(/\s+/gu, "");
  const jr = q.startsWith("JR");
  const rail = jr || q.endsWith("駅");
  q = q.replace(/^JR/u, "").replace(/駅$/u, "");
  const hits = rows.filter(
    ([name, kind, id, op]) =>
      name === q && (!rail || kind === "rail") && (!jr || op === "JR"),
  );
  return [...new Set(hits.map((r) => r[2]))];
}
assert.deepEqual(search("ＪＲ　船橋駅"), ["R1"]);
for (const q of ["船橋", "船橋駅", "中央駅"])
  console.log(q, search(q).join(","));
```

Resultado de la ejecución

```text
船橋 R1,B1,B2
船橋駅 R1
中央駅 R2,R3
```

«Funabashi» tiene 3 candidatos, «la estación de Funabashi» tiene 1 candidato y «la estación central» tiene 2 candidatos incluso limitándose al ferrocarril. Cuando no es posible reducirlo a uno solo, se indican la región y la línea. El término de búsqueda original también se conserva, en un diseño que no obliga a volver a escribirlo al realizar una nueva selección.

Para comprobar la especificación se utiliza [la normalización de cadenas en JavaScript](https://developer.mozilla.org/ja/docs/Web/JavaScript/Reference/Global_Objects/String/normalize).

## Ejemplos que se pasan fácilmente por alto con datos reales

En un ejemplo operativo, 2 paradas de autobús lejanas con el mismo nombre impedían identificar la estación. Como en los datos reales también existen paradas cuyo nombre termina en «estación», primero se busca una coincidencia exacta con el nombre oficial y se permite especificar el tipo en pantalla.

NFKC convierte más que el ancho de los caracteres. Sin sobrescribir el original, se separan las columnas de búsqueda y se aplican las mismas reglas a la entrada y al índice. También es importante no decidir la creación de grupos de estaciones únicamente por la coincidencia de nombres.

Consulte también [la normalización Unicode en Python](https://docs.python.org/ja/3/library/unicodedata.html).

## Usar la ubicación actual solo para ordenar los candidatos

Se utilizan los candidatos una vez filtrados por nombre y tipo de transporte. El ID de grupo se obtiene de una tabla de correspondencias de estaciones en las que es posible el transbordo. Las coordenadas son valores ficticios con fines explicativos, y la latitud y la longitud se pasan en grados.

Con [la eliminación de duplicados con Set](https://developer.mozilla.org/ja/docs/Web/JavaScript/Reference/Global_Objects/Set) puede comprobar la especificación de la función que se va a utilizar.

Con Node.js 24 guarde el siguiente código como `lab.mjs` y ejecútelo con `node lab.mjs`.

```javascript
import assert from "node:assert/strict";
const rows = [
  { group: "R2", stop: "a", lat: 35.01, lon: 140 },
  { group: "R2", stop: "b", lat: 35.02, lon: 140 },
  { group: "R3", stop: "c", lat: 35.3, lon: 140 },
];
function rank(hits, origin) {
  const groups = new Map();
  for (const h of hits) {
    const k = Math.PI / 180;
    const d = origin
      ? 6371000 *
        k *
        Math.hypot(
          h.lat - origin.lat,
          (h.lon - origin.lon) * Math.cos(origin.lat * k),
        )
      : null;
    const old = groups.get(h.group);
    if (!old || d < old.d) groups.set(h.group, { ...h, d });
  }
  return [...groups.values()].sort(
    (a, b) => a.d - b.d || a.group.localeCompare(b.group),
  );
}
const near = rank(rows, { lat: 35.29, lon: 140 });
assert.deepEqual(
  near.map((x) => x.group),
  ["R3", "R2"],
);
assert.equal(rank(rows, null).length, 2);
console.log(near.map((x) => [x.stop, Math.round(x.d)]));
```

Resultado de la verificación

```text
[ [ 'c', 1112 ], [ 'b', 30023 ] ]
```

Aunque R3 —el más cercano— se coloque primero, R2 sigue presente. Para la distancia mostrada de R2 se utiliza el andén b más cercano. Es una distancia aproximada en línea recta para distancias cortas y no permite conocer el tiempo a pie. Si no hay información de ubicación, no se muestra la distancia y se pide elegir al usuario añadiendo el nombre de la línea y el municipio. Lo que se pasa tras la selección no es la cadena mostrada, sino el ID de la tabla de correspondencias.
