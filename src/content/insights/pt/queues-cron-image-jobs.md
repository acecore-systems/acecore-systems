---
title: Agendar a geração de imagens com Cloudflare Queues e Cron. Design para quando ninguém aparece depois do último voto
description: A geração de imagens que não avança mesmo após o prazo apenas ao ser acionada a cada voto é impulsionada por avaliação periódica e uma fila. Também testamos duplicações em acionamentos simultâneos.
date: "2026-12-31T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-ai-contact-chat-cover-v2.webp
tags:
  - Cloudflare Queues
  - Cron
  - Geração de imagens
processFigure:
  eyebrow: Diagrama da arquitetura
  title: Caminho de geração a partir de horário e votação
  steps:
    - title: Chegada de votação e do horário
      description: Chamar a mesma função de avaliação
      icon: i-lucide-inbox
    - title: Ledger de geração
      description: Tornar único por candidato e geração
      icon: i-lucide-settings
    - title: Consumidor da Queue
      description: Encerrar se já estiver concluído
      icon: i-lucide-check
---

Mesmo que você verifique, a cada voto recebido, se já se passaram 1 semana(s) desde a publicação, se o último voto de 1 chegar no 6º dia, ninguém fará a verificação depois disso. Processos cuja condição muda com o tempo decorrido também precisam ser acionados a partir do relógio.

Quem cria um Worker que seleciona o alvo de geração por votação combina o acionamento por horário com a aquisição do direito de execução, tolerante a entregas duplicadas.

Data de verificação: 21/12/2026

## Quando votação e Cron atendem à condição simultaneamente

Defina o número normal de votos necessários como 5 votos fictícios e permita a geração com 5 votos após 24 horas, ou com 1 voto após 168 horas. Se incluir a origem do acionamento na chave do job, votação e Cron solicitarão gerações separadas.

Com Python 3.13, salve o código a seguir em `example.py` e execute `python example.py`.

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

Resultado da execução

```text
[0, 0, 1, 0]
[('a', 2, 'running')]
```

Avançar apenas o relógio não funciona se houver zero votos válidos. Com 1 voto, registra-se 1 item; na tentativa nº 2 da mesma geração, são 0 itens. Na transição para a operação real, verificamos a geração e a publicação de 44 imagens e não houve geração duplicada nesse processo.

Para verificar as especificações, use [garantias de entrega do Cloudflare Queues](https://developers.cloudflare.com/queues/reference/delivery-guarantees/).

## Preenchendo a lacuna após passar para a fila

Também é possível parar entre o registro no ledger e o envio para a fila. Faça com que as linhas não enviadas possam ser recolhidas periodicamente e passe o candidato e a geração para a Queue. A duplicação na entrega é absorvida pela atualização condicional do destinatário.

No exemplo, se o processo falhar mantendo o estado running, não é possível retomar. Na operação real, registre também o horário de início do processamento e o ID da solicitação externa e consulte o destino de geração após um intervalo definido. Isso evita emitir novamente uma solicitação cobrável quando a imagem já foi concluída.

Consulte também [novas tentativas do Cloudflare Queues](https://developers.cloudflare.com/queues/configuration/batching-retries/).

## Criando um caso em que o Worker falha antes de registrar o envio bem-sucedido

No Wrangler, configure um binding DB no D1, um binding JOBS no producer do Queues e registre um consumer para a mesma fila. Em triggers.crons, configure, por exemplo, ["*/5 * * * *"]. O array abaixo substitui a fila, e due representa, em segundos, 7 dias após a publicação.

Em [configuração de Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/) e [envio e recebimento do Queues](https://developers.cloudflare.com/queues/get-started/), você pode verificar as especificações dos recursos utilizados.

Em uma pasta vazia, execute `npm init -y` e `npm install --save-exact miniflare@4.20260722.0` em sequência. Com o Node.js 24, salve o código a seguir em `lab.mjs` e inicie o ambiente local com `node lab.mjs`. Não é necessário implantar no Cloudflare.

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

Resultados da verificação

```text
messages 2 claims 1
```

Esses 2 itens são mensagens simuladas colocadas em um array. Com `Promise.all`, iniciamos simultaneamente o processamento de aquisição de 2 itens, e apenas 1 item teve sucesso na atualização condicional. Não medimos a ordem real de entrega do Queues nem o tempo até a reentrega. Como teste, se você definir o 3º argumento de `scan(10, send, true)` como `false`, um registro de envio permanecerá e não haverá reenvio na próxima varredura.

De scheduled, chame scan(Math.floor(event.scheduledTime/1000), j => env.JOBS.send(j)). No queue, faça o claim de cada message.body e apenas o processamento que alterou 1 linha seguirá para a geração. Mesmo que seja entregue primeiro, ele pode ser adquirido a partir de ready e não retrocede com a atualização posterior para queued. Quando houver transição de geração, cancele as linhas aguardando da geração antiga. Passe o mesmo id e gen para a solicitação de geração e, se a resposta for desconhecida, mantenha-a aguardando consulta.
