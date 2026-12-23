---
title: Quando o SQL do Durable Objects lê em excesso, use um índice para buscar o histórico mais recente de cada produto
description: Compare o plano de busca do SQLite antes e depois da adição de um índice. Explicamos por que as leituras diminuíram com dados sintéticos de 477 produtos e quais pontos medir no Durable Objects.
date: "2026-12-23T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-performance-tuning-cover-v2.webp
tags:
  - Cloudflare
  - SQLite
  - Durable Objects
processFigure:
  eyebrow: Diagrama
  title: Decisão de sincronização por produto
  steps:
    - title: Sincronização
      description: Passar um único ID de produto
      icon: i-lucide-inbox
    - title: Tabela de histórico
      description: Buscar por ID do produto e número de sequência
      icon: i-lucide-settings
    - title: Decisão de envio
      description: Comparar a versão confirmada mais recente
      icon: i-lucide-check
---

Quando reproduzimos a sincronização de produtos executada a cada minuto com dados sintéticos de 477 produtos, as leituras da busca no histórico ultrapassaram dez milhões de linhas. Isso ocorria porque, a cada verificação de “qual foi a última versão enviada” para cada produto, relíamos o histórico confirmado, que não parava de crescer.

Para desenvolvedores que executam a sincronização por produto em Durable Objects com backend SQLite. Execute a mesma busca 2 vezes no objeto local e determine se é possível reduzir o número de linhas lidas sem alterar os valores retornados.

Data de verificação: 21 de 12 de 2026

## Mesmo com LIMIT 1, o número de linhas examinadas não diminui

Considere um registro em que os números de sequência aumentam por produto. O que buscamos é o valor associado ao maior número de sequência de um produto. Coloque o ID do produto no início das condições de busca e, logo depois, a chave de ordenação. Primeiro, verifique localmente o valor retornado e o plano de busca, separadamente.

Com o Python 3.13, salve o código a seguir em `example.py` e execute `python example.py`.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE log(item INTEGER, rev INTEGER, value TEXT)")
db.executemany("INSERT INTO log VALUES(?,?,?)",
               [(i, n, f"{i}-{n}") for n in range(40) for i in range(477)])
q = "SELECT value FROM log WHERE item=? ORDER BY rev DESC LIMIT 1"
def read():
    plan = db.execute("EXPLAIN QUERY PLAN " + q, (42,))
    print([row[3] for row in plan])
    return db.execute(q, (42,)).fetchone()
before = read()
db.execute("CREATE UNIQUE INDEX latest ON log(item, rev DESC)")
assert read() == before == ("42-39",)
assert db.execute(q, (999,)).fetchone() is None
print(before[0])
```

Resultado da execução

```text
['SCAN log', 'USE TEMP B-TREE FOR ORDER BY']
['SEARCH log USING INDEX latest (item=?)']
42-39
```

O plano inicial mostra SCAN e, após a criação do índice, SEARCH e o nome do índice. Em ambos os casos, a resposta é 42-39. Como os nomes exibidos no plano variam de acordo com a versão do SQLite, aqui a verificação automática considera apenas o valor.

Use [planos de busca do SQLite](https://www.sqlite.org/eqp.html) para confirmar a especificação.

## Antes de migrar para Durable Objects

Em um objeto com backend SQLite, passe o mesmo SELECT para ctx.storage.sql.exec e registre o rowsRead do cursor. Meça separadamente a criação do índice na primeira inicialização e as leituras em operação normal. Se o processamento for repetido para cada produto, some o total correspondente a 1 ciclo completo.

A seguir está um trecho destinado à integração. Ele não está incluído no resultado da execução acima.

```javascript
// SQLite バックエンドの Durable Object 内で、上と同じ表を使う例
const cursor = ctx.storage.sql.exec(
  "SELECT value FROM log WHERE item=? ORDER BY rev DESC LIMIT 1",
  itemId,
);
const row = cursor.toArray()[0];
console.log({ rowsRead: cursor.rowsRead, found: Boolean(row) });
```

Em um teste separado, no qual reproduzimos no Workerd a sincronização de 477 produtos, a busca no histórico caiu de 10,011,276 linhas para 43,880 linhas. Aproximadamente 99.56% é um número referente apenas a essa busca. O pequeno registro acima serve apenas como exemplo para observar o plano de busca; não indica a economia na fatura nem a taxa de redução em todo o ambiente de produção.

Se o mesmo número de sequência estiver duplicado no registro existente, a criação do índice único falhará. Se o registro tiver apenas carimbo de data e hora, escolha primeiro um ID que defina a ordem entre registros com o mesmo horário.

Consulte também a [API de armazenamento SQLite do Durable Objects](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/).

## Como medir o número de linhas em um Durable Object real

Em seguida, crie um objeto e meça, na mesma instância, o antes e o depois da criação do índice. Para uso apenas local, comece sempre em uma área vazia. Como queremos tornar única a combinação do ID do produto com o número de sequência, verifique se há duplicatas antes da migração usando GROUP BY item, rev HAVING COUNT(*) > 1.

Você pode verificar a especificação dos recursos usados em [Criação de Durable Objects](https://developers.cloudflare.com/durable-objects/get-started/).

Em uma pasta vazia, execute `npm init -y` e `npm install --save-exact miniflare@4.20260722.0`, nessa ordem. Com o Node.js 24, salve o código a seguir em `lab.mjs` e inicie o ambiente local com `node lab.mjs`. Não é necessário implantar no Cloudflare.

```javascript
import { Miniflare } from "miniflare";
import assert from "node:assert/strict";
const mf = new Miniflare({
  modules: true,
  compatibilityDate: "2025-06-01",
  durableObjects: { LOG: { className: "Log", useSQLite: true } },
  script: `
    export class Log {
      constructor(ctx) { this.sql = ctx.storage.sql; }
      async fetch() {
        const sql = this.sql;
        sql.exec("CREATE TABLE IF NOT EXISTS log(item INTEGER,rev INTEGER)");
        if (!sql.exec("SELECT 1 FROM log LIMIT 1").toArray().length) {
          for (let i=0;i<1000;i++)
            sql.exec("INSERT INTO log VALUES (?,?)",i%50,Math.floor(i/50));
        }
        function measure() {
          const c = sql.exec("SELECT rev FROM log WHERE item=? ORDER BY rev DESC LIMIT 1", 7);
          const rev = c.toArray()[0].rev;
          return {rev,read:c.rowsRead};
        }
        const before = measure();
        sql.exec("CREATE UNIQUE INDEX IF NOT EXISTS latest ON log(item,rev DESC)");
        return Response.json([before,measure()]);
      }
    }
    export default {fetch(req,env) {
      return env.LOG.get(env.LOG.idFromName("trial")).fetch(req);
    }}`,
});
try {
  const [a, b] = await (await mf.dispatchFetch("https://local.test/")).json();
  assert.equal(a.rev, 19);
  assert.equal(b.rev, a.rev);
  assert.ok(b.read < a.read);
  console.log(a.rev, a.read, b.read);
} finally {
  await mf.dispose();
}
```

Resultado da verificação

```text
19 1020 1
```

A saída consiste no número de sequência mais recente, no número de linhas sem índice e no número de linhas com índice. Se você usar o mesmo objeto uma segunda vez, o índice já estará presente e não será possível comparar a melhoria. Encerre o processo de medição e recrie o objeto. Em produção, retire a criação da tabela e o carregamento inicial de dados do processamento de solicitações e compare primeiro, em um único objeto, tanto o tempo de escrita quanto as leituras.

Artigos relacionados　[Sincronização de dados de pesquisa](/insights/cloudflare-vectorize-safe-implementation/)
