---
title: Evite que artigos antigos apareçam na busca do Vectorize. Como verificar em relação à versão publicada do D1
description: Teste, com dados pequenos, como verificar candidatos do Vectorize no registro de publicação do D1 para excluir artigos retirados e trechos anteriores à revisão.
date: "2026-12-28T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-cloudflare-site-architecture-cover-v2.webp
tags:
  - Vectorize
  - Cloudflare D1
  - Busca no site
processFigure:
  eyebrow: Diagrama da arquitetura
  title: De candidatos da busca a resultados publicados
  steps:
    - title: Índice
      description: Retorna IDs com versão
      icon: i-lucide-inbox
    - title: Registro de publicação
      description: Verificar por ID do documento e versão
      icon: i-lucide-settings
    - title: Tela de busca
      description: Exibir apenas o conteúdo publicado
      icon: i-lucide-check
---

Logo após um artigo ser tornado privado, um trecho antigo pode permanecer nos resultados de busca. Em uma configuração em que o índice de busca e as configurações de publicação são atualizados separadamente, as buscas continuam sendo executadas enquanto se aguarda a atualização do índice.

Para quem está criando uma busca de artigos com o Vectorize, implementamos um processo que remove artigos privados e versões antigas mantendo a ordem dos resultados de busca.

Data de verificação: 21 de 12 de 2026

## Exemplo: IDs antigos são selecionados mesmo quando as contagens coincidem

Combine o ID do artigo e o número da versão em um par. Deixe o índice retornar apenas os IDs candidatos e obtenha o texto a ser exibido do registro de publicação após a verificação. No exemplo a seguir, ambos têm 3 itens, mas apenas 1 item pode realmente ser exibido.

Com o Python 3.13, salve o código a seguir em `example.py` e execute `python example.py`.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE live(doc TEXT PRIMARY KEY,rev INT,title TEXT)")
db.executemany("INSERT INTO live VALUES(?,?,?)",
               [("a",2,"改訂後"),("b",1,"手順"),("d",1,"新着")])
hits = [("a",1), ("c",1), ("b",1)]
expected = set(db.execute("SELECT doc,rev FROM live"))
print("missing", sorted(expected-set(hits)))
print("stale", sorted(set(hits)-expected))
def show():
    return [title for key in hits for title, in db.execute(
        "SELECT title FROM live WHERE doc=? AND rev=?", key)]
assert show() == ["手順"]
db.execute("DELETE FROM live WHERE doc='b'")
assert show() == []
print("after removal", show())
```

Resultado da execução

```text
missing [('a', 2), ('d', 1)]
stale [('a', 1), ('c', 1)]
after removal []
```

A versão antiga de a e o artigo privado c são excluídos, e, depois que b é retirado, o resultado fica vazio. Não faz sentido ocultar um título antigo e retornar o trecho do índice como está. Aplique a mesma verificação aos destaques e às sugestões.

Para verificar as especificações, use [Filtragem por metadados do Vectorize](https://developers.cloudflare.com/vectorize/reference/metadata-filtering/).

## Separe a verificação dos candidatos da verificação de todo o índice

Na verificação de todos os itens, confrontamos os 883 itens do D1 de publicação com os IDs dedicados do índice e excluímos 2 versões antigas dos resultados de busca. A diferença de conjunto acima só pode ser usada quando todos os IDs estiverem disponíveis. Não é possível concluir que os restantes não estão registrados apenas observando os poucos principais resultados de uma busca por similaridade.

Em produção, consulte os candidatos em lote e reordene-os conforme a classificação original. A filtragem prévia por metadados reduz as consultas desnecessárias, mas, se for preciso lidar com o momento logo após a despublicação, é necessária uma verificação de publicação no lado da entrega. Quando a verificação não for possível, não retorne o conteúdo antigo; suspenda a busca temporariamente.

Consulte também [Consultas e execução em lote do D1](https://developers.cloudflare.com/d1/worker-api/d1-database/).

## Reconsulte os resultados de busca nos dados publicados com uma única consulta SQL

Use o ID do índice como uma combinação de artigo e versão. Presumimos que você passará o array obtido no Worker com const { matches } = await env.INDEX.query(embedding, { topK: 8 }). Use o mesmo modelo de embedding usado no registro. A seguir, fixamos apenas essa resposta e preparamos uma tabela dedicada à publicação no D1 local.

Você pode verificar as especificações dos recursos usados em [Configuração inicial do Vectorize](https://developers.cloudflare.com/vectorize/get-started/intro/) e [Placeholders do D1](https://developers.cloudflare.com/d1/worker-api/prepared-statements/).

Em uma pasta vazia, execute `npm init -y` e `npm install --save-exact miniflare@4.20260722.0` em sequência. Com o Node.js 24, salve o código a seguir em `lab.mjs` e inicie o ambiente local com `node lab.mjs`. Não é necessário implantar na Cloudflare.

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
    "CREATE TABLE live(doc TEXT PRIMARY KEY, vector_id TEXT UNIQUE, title TEXT)",
  ).run();
  await sql("INSERT INTO live VALUES('a','a:2','A'),('b','b:1','B')").run();
  async function hydrate(matches) {
    const ids = [...new Set(matches.map((m) => m.id))];
    if (!ids.length) return [];
    const marks = ids.map(() => "?").join(",");
    const { results } = await sql(
      "SELECT vector_id,title FROM live WHERE vector_id IN (" + marks + ")",
    )
      .bind(...ids)
      .all();
    const lookup = new Map(results.map((r) => [r.vector_id, r.title]));
    return ids.filter((id) => lookup.has(id)).map((id) => lookup.get(id));
  }
  const hits = ["c:1", "b:1", "a:1", "b:1", "a:2"].map((id) => ({ id }));
  assert.deepEqual(await hydrate(hits), ["B", "A"]);
  await sql("DELETE FROM live WHERE doc='b'").run();
  assert.deepEqual(await hydrate([]), []);
  console.log(await hydrate(hits));
} finally {
  await mf.dispose();
}
```

Resultado da verificação

```text
[ 'A' ]
```

B desaparece e apenas A permanece. Não confie na ordem de retorno da cláusula IN; monte o resultado a partir da ordem dos candidatos. O design substitui primeiro a tabela de publicação e aceita lacunas na busca até que a nova versão seja registrada no índice. Ao despublicar, descarte também o cache de busca. Para conteúdo restrito a membros, separe-o da tabela de publicação e adicione as permissões de visualização como condições do SQL.

Artigo relacionado: [Introdução à busca com Vectorize](/insights/cloudflare-vectorize-implementation-guide/)
