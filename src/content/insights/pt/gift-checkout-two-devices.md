---
title: Criar um e-commerce que permite enviar presentes sem saber o endereço do destinatário. Como refletir as informações inseridas pelo destinatário na tela do comprador
description: Uma arquitetura que retorna ao remetente apenas o valor incluindo a taxa de entrega quando o destinatário insere o endereço em outro dispositivo. Verificamos o comportamento com guias antigas e ao reenviar o endereço.
date: "2026-12-25T11:30:00+09:00"
author: gui
image: /images/insights/covers/cloudflare-payment-event-boundaries-cover-v1.webp
tags:
  - EC
  - Web API
  - JavaScript
processFigure:
  eyebrow: Diagrama de estrutura
  title: As duas telas e o estado do pedido
  steps:
    - title: Tela do destinatário
      description: Confirmar o endereço de entrega
      icon: i-lucide-inbox
    - title: Serviço de pedidos
      description: Atualizar a taxa de entrega e a versão do pedido
      icon: i-lucide-settings
    - title: Tela do remetente
      description: Buscar novamente somente o valor do pagamento
      icon: i-lucide-check
---

O remetente mantém o carrinho aberto, enquanto o destinatário insere o endereço em outro smartphone. Quando o botão de pagamento deve ser ativado? Para que o pagamento não seja processado com uma taxa de entrega antiga, é preciso tanto manter a tela atualizada quanto verificar a versão logo antes do pagamento.

Quem implementa um pedido de presente cria uma API que não aceita o pagamento com uma taxa de entrega antiga após a atualização do destinatário.

Data de verificação: 2026/12/21

## Criar duas respostas a partir de um único pedido

A função a seguir é um exemplo para uso no servidor, após a verificação de identidade e a verificação de acesso ao pedido. Ela retorna somente os campos permitidos ao remetente. Enviar o endereço ao navegador e ocultá-lo com CSS deixa o endereço no conteúdo da comunicação.

Este é um exemplo de execução no Node.js 24. Salve o código a seguir em `example.mjs` e execute `node example.mjs`.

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

Resultado da execução

```text
{"rev":2,"total":3600} 1
```

Mesmo inserindo os dados 2 vezes, há apenas 1 candidato a notificação. Somente a versão e o total são devolvidos ao remetente. No recurso de presente existente, também confirmamos, com pedidos simulados, 1 e-mail após o cadastro e a exibição da taxa de entrega e do total em uma guia separada.

Usamos a [API de visibilidade de página da MDN](https://developer.mozilla.org/ja/docs/Web/API/Page_Visibility_API) para verificar a especificação.

## Recarregar ao voltar para a guia

Se você recarregar quando a guia ficar visível por meio do visibilitychange do navegador, a atualização também chega a quem volta depois de verificar o e-mail. Também mantemos a atualização manual para quem continua usando a página aberta. Se as respostas voltarem fora de ordem, nenhuma versão mais antiga que a atual é renderizada.

No pagamento, o servidor recalcula a versão e o valor e, em caso de divergência, pede uma nova confirmação. O Set em memória no exemplo acima não é compartilhado entre processos. Em produção, adicione uma restrição de unicidade ao ID do pedido e ao tipo de notificação e salve a confirmação inicial do endereço e a reserva da notificação na mesma transação.

A seguir está um trecho para integração. Ele não está incluído no resultado da execução acima.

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

Consulte também o [fetch da MDN](https://developer.mozilla.org/ja/docs/Web/API/Window/fetch).

## Se o botão de compra for pressionado com a tela ainda desatualizada

Execute no servidor após concluir a autenticação do comprador e a verificação de acesso ao pedido correspondente. O endereço fica em outro local de armazenamento; somente a categoria de tarifa e a versão são passadas aqui. No exemplo, o valor do produto é fixado em 1000 ienes.

Você pode verificar as especificações dos recursos utilizados em [Verificar a resposta com o Fetch](https://developer.mozilla.org/ja/docs/Web/API/Fetch_API/Using_Fetch).

Em uma pasta de trabalho vazia, salve o código a seguir em `lab.py` e, usando o Python 3.13, execute `python lab.py`.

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

Resultado da verificação

```text
[409, 409, 202, 409] [(1, 'pay', 1800)]
```

A tela que recebe 409 busca novamente o pedido, mostra a diferença e pede confirmação ao comprador. 202 cobre somente até o salvamento da solicitação de pagamento. Outro processamento faz a solicitação ao destino de pagamento usando o ID do pedido e o número da tentativa de pagamento como chave e conclui após a confirmação do resultado. Permitir alterações de endereço pendentes faria o valor divergir novamente, por isso o lado receptor também inclui open como condição de atualização.

Artigo relacionado: [Processamento de eventos de pagamento](/insights/cloudflare-payment-event-boundaries/)
