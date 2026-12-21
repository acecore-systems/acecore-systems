---
title: "Separar de forma segura la automatización de las pantallas de autenticación: evitar entradas simultáneas en un escritorio compartido"
description: "Cómo diseñar el alcance de la exclusión mutua, la detención ante conflictos y la comprobación final antes del envío cuando varias automatizaciones utilizan la misma pantalla."
date: "2026-11-17T12:00:00+09:00"
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
image: /images/insights/covers/multi-service-session-lifecycle-cover-v1.webp
tags: ["Autenticación", "Automatización", "Operaciones"]
processFigure:
  title: "Bloqueos"
  steps:
    - title: "Entrada"
      description: "owner"
      icon: i-lucide-inbox
    - title: "Comprobación"
      description: "Bloqueos"
      icon: i-lucide-settings
    - title: "Resultado"
      description: "1 enter"
      icon: i-lucide-check
articleKind: implementation
---

Cuando varias automatizaciones utilizan el mismo escritorio al mismo tiempo, una puede introducir datos en una pantalla abierta por otra. Al trabajar con pantallas de autenticación, es importante limitar las operaciones de pantalla a una a la vez y comprobar el destino justo antes del envío. Lo explicamos con un ejemplo de pruebas sintéticas que no utilizan información secreta ni destinos de conexión reales.

<figure class="article-diagram" data-layout="flow" data-tone="blue" data-count="3" aria-labelledby="diagram-desktop-lock">
  <figcaption><strong id="diagram-desktop-lock">Evitar conflictos en las operaciones de pantalla</strong><span>Limite el uso de la pantalla compartida a una operación a la vez.</span></figcaption>
  <ol class="article-diagram__nodes">
    <li><strong>Obtener el control</strong><span>Si otro proceso está utilizando la pantalla, no acceder a ella.</span></li>
    <li><strong>Volver a comprobar el destino</strong><span>Verificar la pantalla y el destino de conexión antes del envío.</span></li>
    <li><strong>Liberar y comprobar el resultado</strong><span>Tras operar la pantalla, comprobar el resultado por separado.</span></li>
  </ol>
</figure>

## Tratar el mismo escritorio como un recurso compartido

Aunque cada automatización tenga su propio bloqueo, no se pueden evitar los conflictos si todas introducen datos en la misma pantalla. Los procesos que utilizan el mismo escritorio deben participar en un mecanismo común de exclusión mutua, y los que no puedan adquirirlo deben detenerse antes de hacer clic o introducir datos. Como ejemplo de un mecanismo para controlar el acceso simultáneo a recursos compartidos, también puede consultar la [explicación de los mutex de Windows](https://learn.microsoft.com/en-us/windows/win32/sync/using-mutex-objects).

La exclusión mutua se mantiene durante la entrada de datos y las transiciones de pantalla, y antes del envío se vuelven a comprobar la pantalla actual y el destino de conexión. Para decidir si es necesario seguir ocupando la pantalla durante procesos externos con tiempos de espera prolongados, hay que determinar en qué parte del proceso se utiliza realmente la pantalla. El diseño también debe contemplar cómo liberar el bloqueo ante excepciones, el estado de la pantalla tras una interrupción y el tratamiento de los envíos cuyo resultado se desconoce.

## Qué comprobamos en pantallas sintéticas

En una ruta de autenticación interna registrada, incluimos las transiciones de pantalla y las comprobaciones y operaciones previas al envío dentro del ámbito de la exclusión mutua compartida. Con pantallas sintéticas fijas, verificamos el envío correcto, la detención por conflicto, la transición a la autenticación multifactor y las excepciones al hacer clic. Esto no demuestra que se hayan realizado pruebas con credenciales reales ni que funcione en todos los sitios.

Si no se sabe con certeza si ya se realizó un envío, compruebe el estado en el destino en lugar de repetirlo. El bloqueo reduce el riesgo de introducir datos por error, pero no sustituye la verificación de identidad, la autorización ni la comprobación de los datos introducidos o del resultado del envío.

## Qué probar primero

Prepare un formulario ficticio e inicie dos procesos al mismo tiempo. Compruebe que solo uno opere la pantalla, que el otro se detenga antes de introducir datos y que el siguiente proceso pueda reanudarse incluso si se produce una excepción durante la operación. Añada también un caso en el que la pantalla cambie durante el proceso y asegúrese de que no se envíen datos si falla la nueva comprobación. Fecha de comprobación: 2026-11-17.

## Bloqueos — Prueba local

Guarda el código como `check.mjs` en una carpeta vacía y ejecuta `node check.mjs`. Basta con Node.js 24.24.0.

```js
let owner;
function acquire(id) {
  if (owner === undefined) owner = id;
  console.log(id, owner === id ? "enter" : "wait");
}
function release(id) {
  if (owner === id) owner = undefined;
}
acquire(1);
acquire(2);
release(1);
acquire(2);
release(1);
console.log("owner", owner);
```

**Salida comprobada (2026-12-21)**

```text
1 enter
2 wait
2 enter
owner 2
```

Asigna un identificador por solicitud. Una liberación tardía debe respetar al nuevo titular. Compara y actualiza de forma atómica y verifica antes de actuar.
