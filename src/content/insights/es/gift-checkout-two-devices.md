---
title: Comercio electrónico para enviar regalos sin conocer la dirección del destinatario. Cómo reflejar los datos introducidos por el destinatario en la pantalla del comprador
description: Un diseño que, cuando el destinatario introduce la dirección en otro dispositivo, devuelve al remitente únicamente el importe, incluidos los gastos de envío. Se verifica el comportamiento con pestañas antiguas y al reenviar la dirección.
date: "2026-12-25T11:30:00+09:00"
author: gui
image: /images/insights/covers/cloudflare-payment-event-boundaries-cover-v1.webp
tags:
  - EC
  - Web API
  - JavaScript
processFigure:
  eyebrow: Diagrama de configuración
  title: Las pantallas de ambos y el estado del pedido
  steps:
    - title: Pantalla del destinatario
      description: Confirmar la dirección de entrega
      icon: i-lucide-inbox
    - title: Servicio de pedidos
      description: Actualizar los gastos de envío y la versión del pedido
      icon: i-lucide-settings
    - title: Pantalla del remitente
      description: Volver a obtener solo el importe a pagar
      icon: i-lucide-check
---

El remitente mantiene el carrito abierto mientras el destinatario introduce la dirección desde otro teléfono móvil. Cuándo debe activarse el botón de pago. Para evitar que el pago se realice con unos gastos de envío antiguos, es necesario tanto actualizar la pantalla como comprobar la versión justo antes del pago.

La persona que implementa los pedidos de regalo crea una API que no acepta el pago con los gastos de envío anteriores una vez que el destinatario ha actualizado sus datos.

Fecha de verificación: 21 de 12 de 2026

## Crear dos respuestas a partir de un único pedido

La siguiente función es un ejemplo para usar en el servidor, una vez completadas la verificación de identidad y la comprobación de acceso al pedido. Al remitente solo se le devuelven los campos permitidos. Si se envía la dirección al navegador y luego se oculta con CSS, la dirección permanece en el contenido de la comunicación.

Ejemplo de ejecución en Node.js 24. Guarde el siguiente código como `example.mjs` y ejecute `node example.mjs`.

```javascript
import assert from "node:assert/strict";
const order = { rev: 1, price: 3000, shipping: null, address: null };
const notices = new Set();
function sender() {
  const { rev, price, shipping } = order;
  return { rev, total: shipping === null ? null : price + shipping };
}
function receive(address) {
  if (order.address !== null) return;
  Object.assign(order, { address, shipping: 600, rev: order.rev + 1 });
  notices.add("gift-42:ready");
}
const old = sender();
receive("架空の配送先");
receive("別の入力");
const latest = sender();
assert.equal(old.total, null);
assert.notEqual(old.rev, order.rev);
assert.deepEqual(latest, { rev: 2, total: 3600 });
assert.equal(notices.size, 1);
console.log(JSON.stringify(latest), notices.size);
```

Resultado de la ejecución

```text
{"rev":2,"total":3600} 1
```

Aunque la entrada se realice 2 veces, el candidato a notificación sigue siendo solo 1. Lo que se devuelve al remitente es únicamente la versión y el total. También en la funcionalidad de regalo existente, utilizamos un pedido simulado y verificamos el envío de 1 correo electrónico tras el registro y la visualización de los gastos de envío y el total en una pestaña separada.

Para consultar las especificaciones, utilice la [API de visibilidad de página de MDN](https://developer.mozilla.org/ja/docs/Web/API/Page_Visibility_API).

## Recargar los datos al volver a la pestaña

Si se vuelven a obtener los datos cuando la pestaña pasa a visible mediante visibilitychange del navegador, la actualización también llegará a quienes regresen tras consultar su correo. También se mantiene la actualización manual para quienes la utilizan con la pestaña abierta. Si las respuestas llegan en orden inverso, no se representa ninguna versión anterior a la actual.

Al pagar, el servidor recalcula la versión y el importe y, si no coinciden, solicita una nueva confirmación. El Set en memoria del ejemplo anterior no se comparte entre procesos. En producción, se aplica una restricción de unicidad a la combinación del ID del pedido y el tipo de notificación, y la primera confirmación de la dirección y la reserva de la notificación se guardan en la misma transacción.

El siguiente extracto es para su integración. No está incluido en el resultado de ejecución anterior.

```javascript
// ブラウザ側。render は画面表示用の関数
let shown = 0;
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState !== "visible") return;
  const res = await fetch("/api/gift/current", { cache: "no-store" });
  if (!res.ok) return;
  const view = await res.json();
  if (view.rev > shown) {
    shown = view.rev;
    render(view);
  }
});
```

Consulte también [fetch de MDN](https://developer.mozilla.org/ja/docs/Web/API/Window/fetch).

## Si se pulsa el botón de compra con una pantalla desactualizada

Se ejecuta en el servidor después de completar la autenticación del comprador y la comprobación de acceso al pedido correspondiente. La dirección se guarda en otro almacén; lo único que se pasa aquí es la clase tarifaria y la versión. En este ejemplo, el precio del producto se fija en 1000 yenes.

En [Comprobar la respuesta con Fetch](https://developer.mozilla.org/ja/docs/Web/API/Fetch_API/Using_Fetch) puede consultar las especificaciones de la funcionalidad que se utiliza.

Guarde el siguiente código como `lab.py` en una carpeta de trabajo vacía y ejecútelo con Python 3.13 utilizando `python lab.py`.

```python
import sqlite3
db=sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE orders(id INT PRIMARY KEY,rev INT,zone TEXT,state TEXT);
CREATE TABLE outbox(id INT,kind TEXT,amount INT,PRIMARY KEY(id,kind));
INSERT INTO orders VALUES(1,1,'near','open');
""")
def checkout(order,rev,amount):
    db.execute("BEGIN IMMEDIATE")
    with db:
        row=db.execute("SELECT rev,zone FROM orders WHERE id=? AND state='open'",(order,)).fetchone()
        if not row: return 409
        price=1000+{"near":300,"far":800}[row[1]]
        if (rev,amount)!=(row[0],price): return 409
        db.execute("UPDATE orders SET state='pending' WHERE id=?",(order,))
        db.execute("INSERT INTO outbox VALUES(?,'pay',?)",(order,price))
        return 202
with db:
    db.execute("UPDATE orders SET zone='far',rev=rev+1 WHERE id=1 AND state='open'")
codes=[checkout(1,*p) for p in [(1,1300),(2,1300),(2,1800),(2,1800)]]
assert codes==[409,409,202,409]
print(codes,db.execute("SELECT * FROM outbox").fetchall())
```

Resultado de la verificación

```text
[409, 409, 202, 409] [(1, 'pay', 1800)]
```

La pantalla que recibe 409 vuelve a obtener el pedido, muestra la diferencia y solicita confirmación al comprador. 202 solo llega hasta el guardado de la solicitud de pago. Otro proceso solicita el pago al destino de pago utilizando el ID del pedido y el número de intento de pago como clave, y lo confirma una vez comprobado el resultado. Si se permiten cambios de dirección pendientes, el importe volverá a desfasarse, por lo que en el lado receptor también se incluye open como condición de actualización.

Artículo relacionado: [Procesamiento de eventos de pago](/insights/cloudflare-payment-event-boundaries/)
