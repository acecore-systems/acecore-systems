---
title: Com “Estação Funabashi”, pontos de ônibus distantes se misturam. Até que ponto normalizar nomes de estações na pesquisa de rotas?
description: Apresentamos um JavaScript que filtra candidatos considerando a largura dos caracteres, o nome da linha e o tipo de transporte, com base em um exemplo em que pontos de ônibus com o mesmo nome de estações aparecem na pesquisa de rotas.
date: "2027-01-01T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-seo-and-structured-data-cover-v2.webp
tags:
  - Pesquisa de rotas
  - Unicode
  - JavaScript
processFigure:
  eyebrow: Diagrama de composição
  title: Fluxo de seleção de uma estação a partir do termo de pesquisa
  steps:
    - title: Campo de pesquisa
      description: Normalizar espaços em branco e a largura dos caracteres
      icon: i-lucide-inbox
    - title: Filtro de candidatos
      description: Conferir o tipo de transporte e o nome
      icon: i-lucide-settings
    - title: Grupo de estações
      description: Quando for único, selecionar; quando houver vários, apresentar
      icon: i-lucide-check
---

Ao pesquisar por “JR Estação Funabashi”, até um ponto de ônibus chamado “Funabashi” em outra região foi incluído como candidato. Se “estação” for removida antes da pesquisa, perde-se até mesmo a pista de que o usuário especificou o transporte ferroviário.

Quem implementa a seleção de candidatos de nomes de estações cria uma lógica que mantém as estações de mesmo nome e as ordena por proximidade da localização atual.

Data de verificação: 21 de 12 de 2026

## Decidir quais informações manter antes da normalização

A tabela abaixo é um índice fictício. Registros da mesma estação por linha são agrupados por ID de grupo. Por outro lado, estações com o mesmo nome em regiões diferentes mantêm IDs distintos. Este é um exemplo simplificado que trata apenas do prefixo JR.

Este é um exemplo de execução no Node.js 24. Salve o código a seguir em `example.mjs` e execute `node example.mjs`.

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

Resultado da execução

```text
船橋 R1,B1,B2
船橋駅 R1
中央駅 R2,R3
```

“Funabashi” gera 3 candidatos, “Estação Funabashi” gera 1 candidato e “Estação Central” gera 2 candidatos mesmo considerando apenas a ferrovia. Quando não for possível reduzir a um único candidato, apresente a região e a linha em conjunto. Mantenha também o termo de pesquisa original e projete de forma que uma nova seleção não exija uma nova digitação.

Para verificar a especificação, use [Normalização de strings do JavaScript](https://developer.mozilla.org/ja/docs/Web/JavaScript/Reference/Global_Objects/String/normalize).

## Exemplos fáceis de deixar passar em dados reais

Em um exemplo operacional, 2 pontos de ônibus distantes com o mesmo nome estavam impedindo a identificação da estação. Dados reais também incluem pontos de parada cujo nome termina em “estação”; por isso, a correspondência exata pelo nome oficial deve ser verificada primeiro, e o tipo deve poder ser especificado na tela.

O NFKC converte mais do que apenas a largura dos caracteres. Não sobrescreva o original; separe as colunas de pesquisa e aplique as mesmas regras à entrada e ao índice. Também é importante não decidir a criação de grupos de estações apenas pela correspondência de nomes.

Consulte também [Normalização Unicode do Python](https://docs.python.org/ja/3/library/unicodedata.html).

## Use a localização atual apenas para reordenar candidatos

Use os candidatos filtrados por nome e tipo de transporte. Obtenha o ID do grupo a partir da tabela de correspondências de estações com transferência possível. As coordenadas são valores fictícios usados para explicação e são passadas em graus de latitude e longitude.

Em [Remoção de duplicatas com Set](https://developer.mozilla.org/ja/docs/Web/JavaScript/Reference/Global_Objects/Set), é possível verificar a especificação do recurso utilizado.

No Node.js 24, salve o código a seguir em `lab.mjs` e execute `node lab.mjs`.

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

Resultado da verificação

```text
[ [ 'c', 1112 ], [ 'b', 30023 ] ]
```

Mesmo que R3, o mais próximo, seja colocado primeiro, R2 permanece. Para a distância exibida de R2, use a plataforma b mais próxima. Essa é uma distância direta aproximada para distâncias curtas e não permite saber o tempo a pé. Se não houver informações de localização, não exiba a distância; inclua o nome da linha ou o município para ajudar o usuário a escolher. Após a seleção, o que é passado não é o texto exibido, mas o ID da tabela de correspondências.
