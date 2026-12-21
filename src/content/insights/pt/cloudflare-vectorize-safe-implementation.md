---
title: "Guia de implementação do Cloudflare Vectorize: sincronize HTML público com segurança"
description: "Um guia detalhado para criar o corpus a partir do HTML público, manter o Pagefind disponível e operar a sincronização do Vectorize com segurança."
date: 2026-07-31T12:00
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
tags:
  ["Tecnologia", "Cloudflare", "Vectorize", "Workers AI", "Pesquisa interna"]
image: /images/insights/vectorize-safe-sync-hero.webp
callout:
  type: tip
  title: Vectorize é uma base de pesquisa por significado, não apenas por palavras
  text: "O banco de dados vetorial da Cloudflare pode devolver páginas públicas cujo significado é próximo ao de uma pergunta, mesmo quando as palavras-chave não coincidem exatamente. Seu valor está em complementar a pesquisa atual com paráfrases e informações relacionadas, não em substituí-la."
processFigure:
  eyebrow: Vectorize rollout
  title: Do HTML publicado à pesquisa relacionada segura
  description: "Em vez de inserir diretamente a fonte de edição, usamos como referência para a sincronização o HTML que realmente será publicado e o commit já implantado."
  variant: inline
  steps:
    - title: Fazer o build do HTML público
      description: "Gerar HTML estático que reflita canonical, locale e noindex."
      icon: i-lucide-file-code-2
      accent: slate
    - title: Criar o corpus de forma determinística
      description: "Dividir o texto em chunks e adicionar IDs derivados de content hash e metadata para auditoria."
      icon: i-lucide-boxes
      accent: brand
    - title: Verificar a interface em Preview
      description: "Manter a pesquisa semântica desativada ali e verificar o fallback do Pagefind após o envio e o aviso visível."
      icon: i-lucide-flask-conical
      accent: amber
    - title: Sincronizar o commit publicado em Production
      description: "Comparar o build marker com a corpus version e ativar somente depois da convergência das mutations."
      icon: i-lucide-shield-check
      accent: emerald
compareTable:
  title: Pesquisa e sincronização exigem políticas diferentes em caso de falha
  before:
    label: Depender de Vectorize para tudo
    items:
      - "Se AI, Vectorize ou D1 parar, toda a pesquisa interna deixa de funcionar"
      - "A diferença entre o rascunho do CMS e a página publicada aparece diretamente nos resultados"
      - "Uma configuração incorreta do script de sincronização pode alterar outro ambiente ou um grande número de vectors"
      - "É fácil considerar a implementação concluída assim que o código é merged"
  after:
    label: Pesquisa fail-soft ＋ sincronização fail-closed
    items:
      - "Tentar o Vectorize ao enviar a consulta e recorrer ao Pagefind em caso de falha ou ausência de resultados"
      - "Criar o corpus a partir do HTML público, refletindo canonical, noindex e locale"
      - "Validar a allowlist de Production, a taxa de exclusão, o commit publicado e a conclusão das mutations antes e depois da sincronização"
      - "Registrar implementação, validação local, verificação da interface em Preview e operação em Production como estados diferentes"
statBar:
  items:
    - value: "Pesquisa por significado"
      label: Encontrar mais que termos exatos
      description: "Ajuda com perguntas, paráfrases e páginas de tema relacionado."
      icon: i-lucide-git-branch
    - value: "Dois caminhos de pesquisa"
      label: Pagefind mais Vectorize
      description: "A pesquisa por palavras-chave continua disponível e o Vectorize a complementa de modo seletivo."
      icon: i-lucide-database
    - value: "HTML publicado"
      label: Pesquisar o que os leitores veem
      description: "O index acompanha as páginas realmente publicadas, não rascunhos do CMS."
      icon: i-lucide-test-tube-2
    - value: "Introdução gradual"
      label: Verificar antes de publicar
      description: "Interface, corpus e sincronização recebem limites de segurança próprios."
      icon: i-lucide-badge-check
checklist:
  title: Verificações antes de implementar no próximo site
  items:
    - text: "Manter a pesquisa por palavras-chave existente e preservar o caminho de pesquisa quando o Vectorize estiver indisponível"
      checked: true
    - text: "Comparar a saída real do embedding model com dimensions／metric do index"
      checked: true
    - text: "Gerar o corpus a partir do HTML público e excluir noindex, canonical externo e páginas administrativas"
      checked: true
    - text: "Usar IDs derivados de content hash para não recalcular embeddings de chunks sem alterações"
      checked: true
    - text: "Desativar a pesquisa semântica deste site em Preview e limitar Vectorize, D1 e permissões de sincronização a Production"
      checked: true
    - text: "Confirmar a conclusão do upsert antes do delete e exigir aprovação explícita para exclusões em massa"
      checked: true
    - text: "Definir body, query, locale, origin, rate limit e kill switch na API de pesquisa"
      checked: true
    - text: "Sincronizar em Production somente deployments cujo commit publicado corresponda à corpus version"
      checked: true
    - text: "Registrar separadamente implementado, validado, verificado em Preview e em operação em Production"
      checked: true
linkCards:
  - href: /insights/cloudflare-vectorize-implementation-guide/
    title: Entender primeiro os papéis de Vectorize e RAG
    description: "Uma introdução curta à pesquisa semântica, ao RAG e às condições necessárias para respostas com fontes."
    icon: i-lucide-route
  - href: https://developers.cloudflare.com/vectorize/
    title: Documentação oficial do Cloudflare Vectorize
    description: "Consulte as especificações atuais de index, binding, query e metadata filtering."
    icon: i-lucide-book-open
  - href: https://developers.cloudflare.com/vectorize/platform/limits/
    title: Limits atuais do Vectorize
    description: "Os limites de batch, topK, metadata e quantidade de vectors podem mudar; confira-os novamente durante a implementação."
    icon: i-lucide-gauge
  - href: /insights/astro-cloudflare-site-architecture/
    title: Arquitetura completa de sites Astro ＋ Cloudflare
    description: "Um artigo que organiza em quais camadas colocar HTML estático, Pages Functions, D1 e pesquisa."
    icon: i-lucide-layers-3
faq:
  title: Perguntas frequentes
  items:
    - question: O Pagefind se torna desnecessário depois de instalar o Vectorize?
      answer: "Não o removemos. Dividimos as funções: Pagefind é a pesquisa normal de baixa dependência, criada a partir de HTML estático; Vectorize é a pesquisa auxiliar para encontrar paráfrases e conceitos relacionados. Assim, a pesquisa normal continua disponível mesmo se AI ou Vectorize falhar."
    - question: D1 ou R2 é obrigatório para implementar o Vectorize?
      answer: "Não. O D1 pode, por exemplo, controlar o rate limit da API de pesquisa, mas não é um armazenamento obrigatório do Vectorize. O local do texto original também deve ser escolhido conforme os requisitos, entre HTML publicado, JSON, D1, R2 e outras opções."
    - question: Como gerenciar o embedding model e as dimensions na implementação atual?
      answer: "Model, dimensions e metric são um contrato compartilhado entre corpus, index, API e sincronização. Nunca misture vectors com dimensions diferentes no mesmo index. Como a configuração do index não pode ser alterada depois da criação, confira a especificação oficial atual e o shape real da saída antes de criar o index."
    - question: Em que momento a implementação é considerada concluída?
      answer: "Não consideramos merge ou testes locais suficientes. Em Preview verificamos Pagefind e o fallback da interface; em Production verificamos a correspondência entre commit publicado e corpus, a sincronização do index, a convergência das mutations, a pesquisa relacionada, o rate limit e o procedimento de interrupção antes de registrar a operação."
articleKind: implementation
---

> Quando a obtenção do texto do Pages falhou no chat público, o texto do corpus público foi salvo nos metadados do Vectorize existente, mantendo limites de fonte, idioma e quantidade. O escopo é apenas conteúdo público. Verificar respostas JSON e SSE e avaliar a qualidade são etapas distintas. [Portal PR #237](https://github.com/acecore-systems/aceserver-portal/pull/237) · [WIKI PR #143](https://github.com/acecore-systems/aceserver-wiki/pull/143)

Para testar sincronização incremental, regenere o corpus com HTML público idêntico e confirme ausência de adições ou exclusões sem alterações. Depois teste uma pequena mudança e confira conclusão da mutação e busca com [Cloudflare Vectorize: API](https://developers.cloudflare.com/vectorize/reference/client-api/). Defina limiares de exclusão separadamente dos limites do produto.

> **Atualização de 26 de setembro de 2026:** A busca da Acecore Systems usa Cloudflare Workers AI BGE-M3 e um índice Vectorize dedicado de 1024 dimensões. Mudar o modelo exige reconstruir o corpus e o índice. O método de sincronizar o HTML publicado e manter o Pagefind continua válido.

## Primeiro: o que é o Cloudflare Vectorize?

Cloudflare Vectorize é o banco de dados vetorial da Cloudflare. Ele armazena **embeddings** — representações numéricas das características e do significado de textos, imagens e outros dados — e encontra informações cujo significado é próximo de uma entrada. Como explica a [visão geral oficial](https://developers.cloudflare.com/vectorize/), ele pode servir para pesquisa semântica, recomendações, classificação e a camada de recuperação de futuras aplicações RAG.

A pesquisa comum por palavras-chave é excelente para encontrar rapidamente uma página que contém um nome de produto, nome próprio ou código de erro. O Vectorize ajuda quando as palavras usadas não correspondem exatamente. Uma pergunta como “quero melhorar meu site” pode encontrar uma página sobre suporte contínuo de operações web ou consultoria técnica, mesmo que a redação seja diferente.

> O Vectorize não é, por si só, um chatbot que gera respostas. Ele é uma base de pesquisa que seleciona páginas públicas relevantes e suas URLs. Se a IA generativa for adicionada depois, esses resultados poderão ser a camada de evidências da resposta.

## O que melhora ao adicioná-lo?

- **Encontrar paráfrases e perguntas**: os leitores não precisam conhecer os termos exatos usados no site para chegar a uma página próxima de sua intenção.
- **Conectar conhecimento relacionado entre conteúdos**: artigos, FAQs e páginas de serviço com textos diferentes podem ser descobertos por sua proximidade de significado.
- **Fortalecer a pesquisa existente em vez de substituí-la**: ao usá-lo apenas para uma ação explícita de “encontrar informações relacionadas” e manter a pesquisa por palavras-chave, a descoberta melhora sem reconstruir toda a UI.
- **Reutilizar a camada de recuperação depois**: retornar a página original e sua URL permite usar a mesma camada para respostas de IA com citações, artigos relacionados ou recomendações.

A pesquisa semântica não é mágica. Sua qualidade depende de um corpus público corretamente selecionado, de um embedding model adequado e da avaliação de resultados reais. Ela não deve substituir a pesquisa normal de nomes de produto ou códigos exatos.

## Primeiro, sobreponha-a à pesquisa existente

Em uma adoção inicial, o padrão mais acessível é manter a pesquisa atual por palavras-chave e chamar o Vectorize apenas quando o leitor pedir explicitamente informações relacionadas.

1. Usar Pagefind ou outra pesquisa comum para nomes de produtos, nomes próprios e termos curtos exatos.
2. Usar a pesquisa relacionada do Vectorize para perguntas, paráfrases e temas próximos.
3. Manter a pesquisa comum disponível se o embedding provider ou o Vectorize falhar.

Esse é o valor e o escopo que devem ser avaliados primeiro. O restante deste artigo mostra um procedimento reutilizável para sites Astro／Cloudflare Pages.

> **Uma primeira configuração prática:** a Pages Preview comum desativa a pesquisa Vectorize deste site com `SEARCH_ENABLED=false`. Os bindings de Vectorize/D1 e a sincronização automática ficam restritos a Production. Em Preview, confirme a interface de pesquisa e o fallback do Pagefind; em Production, sincronize somente o corpus criado a partir do commit publicado. As solicitações à API compartilhada de pesquisa em rede seguem um caminho separado. Assim, mudanças em teste e permissões amplas não chegam à pesquisa em produção.

Ao planejar a implementação do Vectorize, fica claro que apenas “criar embeddings e chamar `query()`” não é suficiente. Como criar o conteúdo pesquisável, como desativar a pesquisa Vectorize deste site em Preview enquanto se protege Production, como evitar exclusões em massa causadas por uma sincronização incorreta e como confirmar que as páginas publicadas realmente correspondem ao index? Na operação real, o projeto ao redor das chamadas da API do Vectorize é mais importante do que as chamadas em si.

## Conclusão: pesquisa fail-soft; sincronização e publicação fail-closed

O princípio mais fácil de reutilizar foi separar a política de falha entre a pesquisa voltada ao usuário e a sincronização operada pela equipe.

| Alvo                        | Política em caso de falha | Motivo                                                                                                                                |
| --------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Pesquisa interna normal     | fail-soft                 | Continuar pesquisando com Pagefind mesmo se o Vectorize parar                                                                         |
| API de pesquisa relacionada | fail-soft                 | Encerrar rapidamente o erro sem danificar os resultados da pesquisa normal                                                            |
| Geração do corpus           | fail-closed               | Não gerar se páginas, locale, contagem ou metadata estiverem incorretos                                                               |
| Sincronização do index      | fail-closed               | Não alterar se ambiente, IDs existentes, taxa de exclusão ou mutations não puderem ser confirmados                                    |
| Ativação em Production      | fail-closed               | Ativar somente após a correspondência entre commit publicado e corpus e a convergência da sincronização e das mutations de Production |

Isso atende simultaneamente a duas condições: “a pesquisa do site continua disponível quando a pesquisa com AI falha” e “a sincronização não altera nem um único item quando há qualquer dúvida”.

## Decida primeiro estas quatro coisas

Antes de escolher provider ou nome de index, responda a estas quatro perguntas. Elas tornam a arquitetura muito mais fácil de avaliar.

| Decisão              | Opção simples para começar                                       | Por quê                                                                                      |
| -------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Objetivo do leitor   | “Encontrar páginas relacionadas”                                 | Em vez de gerar respostas imediatamente, você pode primeiro avaliar a qualidade da pesquisa. |
| Entrada da pesquisa  | Vectorize no envio; Pagefind em caso de falha                    | Envio de dados e fallback ficam fáceis de entender.                                          |
| Corpus de referência | HTML publicado                                                   | Rascunhos e telas administrativas não aparecem acidentalmente nos resultados.                |
| Fluxo de publicação  | Verificar a interface em Preview; sincronizar somente Production | Dados de teste e permissões não entram na pesquisa em produção.                              |

Depois de responder a essas quatro perguntas, escolha embedding provider, D1, R2 e uma futura geração de respostas de acordo com seus próprios requisitos.

## Não substituir o Pagefind: dividir responsabilidades

O objetivo de adotar o Vectorize não era descartar a pesquisa existente.

O Pagefind cria um index estático a partir do HTML gerado e pode pesquisar no navegador. Ele é fácil de usar como pesquisa normal para termos explícitos, como nomes de produtos, serviços e nomes próprios, e não depende do estado de um embedding provider ou do Vectorize.

O Vectorize é adequado quando o termo pesquisado não corresponde exatamente ao texto ou quando queremos encontrar uma página a partir de um conceito relacionado. No entanto, ele exige a geração de embeddings e uma query ao Vectorize, o que também traz latência de serviços externos, erros e consumo a serem considerados.

Por isso, também separamos a interface.

1. Não pesquisar durante a digitação; chamar a API somente ao enviar a consulta
2. Executar o Pagefind se a pesquisa relacionada falhar ou não retornar resultados
3. Definir um timeout curto na API
4. Tratar falhas da API com o fallback do Pagefind
5. Permitir que apenas a pesquisa relacionada seja interrompida por um kill switch

O modal de pesquisa atual não pesquisa durante a digitação. Apenas ao executar «Pesquisar» o termo é enviado à API de pesquisa deste site, como informa a interface. O Cloudflare Workers AI `@cf/baai/bge-m3` converte o termo em embedding para compará-lo com as informações públicas do site no Vectorize. Se a pesquisa relacionada falhar ou não retornar resultados, o Pagefind é executado no navegador como fallback. Depois, o termo também pode ser enviado à API de pesquisa compartilhada da Acecore (acecore.net) para mostrar informações públicas de sites relacionados. A interface pede que não sejam inseridos dados pessoais ou confidenciais.

Com essa estrutura, o Vectorize amplia a experiência de pesquisa sem se tornar um ponto único de falha para toda a função.

<figure class="article-diagram" data-layout="branches" data-tone="violet" data-count="3" aria-labelledby="diagram-cloudflare-vectorize-safe-implementation">
  <figcaption>
    <strong id="diagram-cloudflare-vectorize-safe-implementation">Separar resultados de pesquisa e falhas de obtenção</strong>
    <span>O fallback da busca estática não fundamenta uma resposta externa. A condição de parada foi revisada em código/PR; o uso em produção não está confirmado.</span>
  </figcaption>
  <ol class="article-diagram__nodes">
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">1</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15z M16 16l5 5"/>
        </svg>
      </span>
      <strong>Classificar a resposta</strong>
      <span>Distinguir resultados, zero resultado válido, falhas ou respostas não 2xx e dados malformados.</span>
    </li>
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">2</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M6 3h9l4 4v14H6z M15 3v5h4 M9 12h7 M9 16h5"/>
        </svg>
      </span>
      <strong>Interface de busca do site</strong>
      <span>O fallback estático do Pagefind pertence à busca do site; mantenha-o separado da base de uma resposta externa.</span>
    </li>
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">3</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M5 5h14v14H5z M9 9v6 M15 9v6"/>
        </svg>
      </span>
      <strong>Decisão sobre resposta externa</strong>
      <span>Zero resultados não fundamentam a resposta. Em caso de falha ou dados inválidos, suspenda; o uso em produção não foi confirmado.</span>
    </li>
  </ol>
</figure>

## Criar o corpus a partir do HTML público, não dos rascunhos do CMS

A principal diferença entre os sites estava na escolha da fonte de verdade do conteúdo pesquisável.

Criar o corpus diretamente de rascunhos do CMS ou Markdown causa diferenças em relação às páginas realmente publicadas.

- Conteúdo marcado como `draft` ou `noindex` pode ser incluído
- Páginas que apontam para um canonical externo podem permanecer
- Texto duplicado do layout e interfaces administrativas podem ser incluídos
- title, description e URL que aparecem somente após a conversão não são refletidos
- Os limites de locale ficam ambíguos em sites multilíngues

Por isso, lemos o HTML gerado após o build do Astro e criamos o corpus somente depois de aplicar as condições de publicação.

Em um site multilíngue, o primeiro corpus pode incluir, por exemplo, apenas páginas de um idioma escolhido que atendam às condições abaixo.

- Ter canonical same-origin
- Ter `lang` em japonês
- Não estar marcada como `noindex`
- Não ser `/admin`, `/api`, 404 ou uma página de confirmação de envio
- Permitir a exclusão de elementos que não fazem parte do conteúdo, como `data-vectorize-ignore` e navegação
- Ter uma URL pública root-relative e title

Dividimos o texto em chunks com meta de 850 caracteres, máximo de 1,200 e overlap de 120 caracteres. Esses valores não são uma resposta universal; são parâmetros operacionais adotados para o tamanho das páginas e o texto em japonês deste caso. Em outro site, ajuste-os de acordo com a estrutura real dos documentos e a avaliação da pesquisa.

## Tornar a sincronização incremental determinística com content hash

Se os vector IDs forem números sequenciais ou UUIDs gerados durante a execução, até o mesmo corpus produzirá IDs diferentes na próxima geração. Isso recalcula embeddings de texto sem alterações e exige a exclusão em massa dos IDs antigos.

Por isso, criamos SHA-256 a partir de locale, URL pública, número do chunk e texto, gerando deterministicamente o ID e a corpus version.

```js
const identity = [locale, url, String(chunkIndex), text].join("\u001f");
const digest = sha256(identity);

const vector = {
  id: `v1-${digest.slice(0, 48)}`,
  text,
  metadata: {
    locale,
    url,
    chunkIndex,
    contentHash: digest,
  },
};
```

Durante a sincronização, comparamos os IDs esperados com os IDs atuais do index.

- Gerar embeddings e fazer upsert dos IDs que existem apenas no conjunto esperado
- Tratar IDs presentes nos dois lados como inalterados e fazer skip
- Considerar para exclusão os IDs que existem apenas no index
- Interromper antes de qualquer mutation se houver IDs fora do escopo gerenciado `v1-`

Assim, o mesmo conteúdo público produz o mesmo corpus, facilitando a explicação do motivo de cada diferença.

## Fixar o embedding model e as configurações do index como um contrato

Escolha o provedor e o modelo de embeddings conforme os idiomas, a qualidade da pesquisa, a latência e o custo. A Acecore Systems usa atualmente [Workers AI `@cf/baai/bge-m3`](https://developers.cloudflare.com/workers-ai/models/bge-m3/) com um índice cosine dedicado de 1024 dimensões. Ao adotar outro modelo, verifique a saída real e migre para um índice separado para a nova configuração. Nunca misture vetores de dimensões diferentes no mesmo índice.

Mais importante do que o nome do modelo é manter o mesmo contrato nos quatro pontos abaixo.

| Local                   | Valor fixado                          |
| ----------------------- | ------------------------------------- |
| corpus metadata         | model, dimensions e metric            |
| Vectorize index         | dimensions e metric                   |
| API de pesquisa         | model e embedding length              |
| Script de sincronização | model, dimensions e metric permitidos |

Como descrito em [Create indexes](https://developers.cloudflare.com/vectorize/best-practices/create-indexes/) da Cloudflare, dimensions e metric do index não podem ser alterados depois da criação. Se a documentação do modelo for ambígua, não crie o index por suposição: confirme a documentação atual e a saída real.

Ao usar metadata filtering, crie o metadata index antes de inserir os vectors. Os vectors já inseridos não passam a ser incluídos apenas porque um metadata index foi adicionado depois; é necessário fazer o upsert novamente.

Os limits do produto também mudam. Reconfirmado em 31 de julho de 2026, no Vectorize V2, o limite de upsert batch da Workers API é 1,000 e o da HTTP API é 5,000. O limite normal de `topK` é 100 e cai para 50 com `returnValues: true` ou `returnMetadata: "all"`. Durante a implementação, consulte sempre os [limits atuais](https://developers.cloudflare.com/vectorize/platform/limits/) e a [client API](https://developers.cloudflare.com/vectorize/reference/client-api/).

Escolha conscientemente batches e valores de `topK` menores e seguros de observar, em vez de usar diretamente os limites máximos do produto. O limite do provider e um tamanho de batch que sua equipe consegue repetir e monitorar com segurança são decisões diferentes.

## Fazer upsert, esperar a convergência e somente então executar delete

As operações insert, upsert e delete do Vectorize são assíncronas. Uma resposta de sucesso da API não significa que a mudança já esteja refletida nas queries.

Definimos a seguinte ordem para uma sincronização segura.

1. Validar o corpus e a configuração do index
2. Obter todos os vector IDs atuais com pagination
3. Calcular os itens para upsert e os candidatos a delete
4. Executar o upsert em batches
5. Esperar até que o `mutationId` retornado alcance `processedUpToMutation`
6. Executar o delete somente depois da convergência do upsert
7. Confirmar também a convergência da mutation de delete

A [Vectorize API](https://developers.cloudflare.com/vectorize/reference/client-api/) da Cloudflare também declara que mutations são assíncronas. Não dependa apenas de um sleep por um número fixo de segundos; use o mutation ID para confirmar a conclusão.

Além disso, incluímos no script as seguintes condições de parada.

- O nome do index de destino não corresponde exatamente à allowlist do index de Production
- O processo tenta criar automaticamente um index de Production
- O valor de `--confirm-production` não corresponde ao nome do index de destino
- dimensions／metric diferem do contrato
- locale, URL, metadata ou content hash do corpus é inválido
- A quantidade de source pages ou de vectors excede o limite esperado
- O index existente contém IDs fora do escopo gerenciado
- Mais de 20% dos vectors existentes seriam excluídos
- O limite de retries ou o tempo de espera pela mutation é excedido

Mesmo uma exclusão em massa intencional é tratada em um procedimento de migração revisado separadamente, sem override no workflow normal. Ele nunca é permitido em um push normal ou schedule.

## Usar um index de substituição para uma grande exclusão ou mudança de modelo

Uma exclusão acima de 20% não deve ficar na sincronização diferencial rotineira. Esses 20% não são um limite de produto da Cloudflare: são uma proteção operacional que interrompe o fluxo normal para revisão humana.

Quando um index existente teria 21,3% dos vetores removidos, não apagamos diretamente. Mudamos para esta sequência:

1. Criar um index de substituição compatível com o novo contrato de modelo, dimensions e metric.
2. Sincronizar integralmente o corpus publicado e verificar a convergência do conjunto de IDs e canaries de queries conhecidas.
3. Trocar o binding de Worker ou Pages para o index de substituição.
4. Verificar a API de busca de Production, o fallback de busca comum e o binding ativo.
5. Excluir o index antigo somente com uma aprovação explícita separada.

Se houver um problema após a exclusão, defina primeiro `SEARCH_ENABLED=false` para parar apenas a busca relacionada e preservar a busca comum. Em seguida, recrie e sincronize integralmente o index de substituição, verifique as queries e troque o binding de novo. Excluir um index nunca deve ser a primeira ação de rollback.

## Desativar a pesquisa semântica deste site em Preview e fazer de Production o único destino de sincronização com privilégios altos

Separar Preview e Production na fase inicial ajudou a identificar permissões e condições de parada. Porém, uma Pages Preview normal não precisa de bindings de Vectorize ou D1. A configuração atual mantém `SEARCH_ENABLED=false`: Preview serve para verificar o fallback do Pagefind após o envio e o layout. As solicitações à API compartilhada de pesquisa em rede são independentes dessa configuração. Bindings de Vectorize e D1, tokens de sincronização e o Production Environment ficam limitados a Production.

Separamos os seguintes elementos.

- Vectorize index
- Recursos auxiliares como D1
- Wrangler environment
- API token
- GitHub Environment
- concurrency do workflow de sincronização
- repository variable de ativação
- kill switch

Restringimos o token de sincronização a Vectorize Read / Write na conta Cloudflare de destino e o separamos das chaves de API usadas para outros fins. Production só pode ser executado a partir do `main` protegido e passa pelos reviewers do GitHub Environment.

Isso também envolve um trade-off operacional. Quando o Production Environment exige reviewer, uma sincronização iniciada por schedule também pode ficar aguardando aprovação. Antes de adicionar o cron, é preciso decidir se apenas a primeira publicação será aprovada, se toda sincronização periódica exigirá aprovação ou se haverá jobs separados.

## Sincronizar em Production apenas o corpus do commit que está publicado

O `main` no GitHub e o commit atualmente publicado no Cloudflare Pages nem sempre são iguais. Logo após um push, o build pode ainda estar em andamento; se o deployment falhar, o commit anterior pode continuar publicado.

Por isso, colocamos um build marker no site publicado e verificamos o seguinte durante a sincronização de Production.

- O commit do marker é um Git SHA de 40 caracteres
- O commit existe no repository
- Ele é ancestral do `main` protegido
- É possível fazer checkout desse commit e gerar novamente o corpus
- A corpus version do marker corresponde ao resultado regenerado
- O mesmo commit continua publicado imediatamente antes da mutation

O critério de conclusão é um deployment do Cloudflare Pages conectado ao GitHub repository. Um artefato publicado temporariamente de forma local ou por Direct Upload não serve como referência para a sincronização em Production.

Isso evita divergências como “sincronizar um corpus novo em um site antigo” ou “mostrar nos resultados apenas o conteúdo de um commit cujo deployment falhou”.

## É preciso gerar o site a cada conferência?

Quando as versões publicada e indexada coincidem, é possível dispensar uma nova compilação. A [verificação periódica da Acecore](https://github.com/acecore-systems/acecore-net/pull/376) faz isso após confirmar a igualdade.

Simule versões iguais, uma versão publicada mais recente e uma versão ilegível. Tratar falha de leitura como igualdade impede detectar atualizações perdidas.

## Definir limites de custo e privacidade para a API pública de pesquisa

A API de pesquisa é um endpoint público que envia o texto digitado para um embedding provider. Além da precisão, seu projeto precisa considerar abuso, custo, logs e as URLs retornadas.

Uma API pública de pesquisa deve implementar ao menos os limites abaixo.

| Item             | Exemplo implementado                                                         |
| ---------------- | ---------------------------------------------------------------------------- |
| method／formato  | Aceitar somente JSON POST same-origin                                        |
| body             | Até 2KiB; interromper durante a leitura do stream mesmo sem `Content-Length` |
| query            | 2〜160 caracteres depois da normalização NFKC                                |
| locale           | Somente `ja`                                                                 |
| rate limit       | Limites por client e globais adequados a custo, tráfego e modelo de ameaça   |
| interrupção      | Desativar somente a pesquisa relacionada com `SEARCH_ENABLED`                |
| query            | Não armazenar a raw query em logs, corpus ou Vectorize metadata              |
| URL do resultado | Permitir apenas URL pública root-relative e same-origin                      |
| erro             | Retornar um code estruturado por etapa sem registrar o corpo                 |

Um UUID apenas no client não é um limite forte de custo, pois pode ser alterado pelo usuário. Combinamos uma client key derivada das informações de conexão da Cloudflare, um global limit e monitoramento de uso. Dependendo da escala e da ameaça, também podem ser considerados Turnstile, WAF e Durable Objects.

Nesta arquitetura, D1 é usado para rate limit, mas não é obrigatório para implementar o Vectorize. O mesmo vale para R2. Escolha conforme a origem do texto e onde o rate limit precisa ser armazenado.

## Dar contratos distintos à pesquisa relacionada e ao chat de AI generativa

Uma pesquisa de «conteúdo relacionado» pode enviar o termo a um embedding provider somente depois de uma ação explícita e comparar o embedding com as informações públicas do site no Vectorize. Já um chat de AI separado envia a pergunta e, se necessário, o contexto da conversa a um serviço de respostas para gerar uma resposta.

Não se deve reduzir ambos a uma vaga «pesquisa de AI». Dados transmitidos, escopo das fontes, exibição de falhas, uso e explicações de privacidade devem ser projetados separadamente; um fallback da pesquisa Vectorize nunca deve ser enviado silenciosamente ao guia de AI.

## Não misturar as responsabilidades das fontes de pesquisa

Sites, centrais de ajuda, políticas e bases de conhecimento internas têm responsabilidades diferentes. Defina antes a qual fonte cada tipo de pergunta pertence.

- Pesquisar informações públicas de produtos e serviços no corpus do site
- Buscar regras e procedimentos vinculantes em sua fonte oficial
- Não fazer fallback para uma fonte inadequada se o Vectorize falhar
- Vincular somente fontes realmente selecionadas como evidência
- Não inferir regras ou informações não confirmadas

Isso também é importante em RAG e chats de orientação. Quanto mais fontes pesquisáveis forem adicionadas, mais necessário é decidir previamente para onde enviar cada tipo de pergunta e o que não responder quando não houver informação.

## Falhas reais e o que mudamos depois

Estes são problemas que tendem a se repetir e devem ser considerados desde o início.

| Sintoma                                                | Causa                                                      | Próxima ação                                                                                |
| ------------------------------------------------------ | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Adicionar um binding não produz uma função de pesquisa | API, corpus, reindex, permissões e UI não foram projetados | Definir o contrato de pesquisa e o fluxo operacional antes de criar o index                 |
| dimensions são deduzidas ao criar o index              | O nome do modelo foi usado sem confirmar a saída real      | Verificar o embedding length real antes da criação                                          |
| Vectors existentes não aparecem no metadata filter     | Eles foram inseridos antes do metadata index               | Criar primeiro o metadata index e fazer novo upsert dos vectors existentes                  |
| A query fica instável logo após a sincronização        | A mutation é assíncrona                                    | Aguardar a convergência com `mutationId` e informações do index                             |
| Há muitos embeddings recalculados e deletes            | O vector ID muda a cada execução                           | Usar IDs determinísticos derivados de content hash                                          |
| Um schedule fica parado em waiting                     | O Production Environment exige aprovação                   | Projetar em conjunto a sincronização periódica e a política de aprovação                    |
| Testes ou Git falham no Windows                        | Fatores do ambiente como `spawn EPERM`, lock ou cache      | Separar com comparação de baseline, Node version fixada e um novo `npm ci`                  |
| Um timeout da API é considerado falha do código        | Falha temporária, payload incorreto ou atraso do provider  | Testar novamente com o contrato correto e separar um resultado isolado da reprodutibilidade |

Também é importante não atribuir incorretamente problemas de dependência ou ambiente à mudança do Vectorize. Confirme se o mesmo erro aparece no baseline anterior à alteração e separe falhas do código de falhas do ambiente.

## Registrar “implementado” em quatro etapas

Em artigos e relatórios de conclusão, separar os estados abaixo reduz mal-entendidos.

| Estado                    | Exemplo de condição de conclusão                                                                         |
| ------------------------- | -------------------------------------------------------------------------------------------------------- |
| Implementado              | API, corpus, script de sincronização e UI existem na branch                                              |
| Validado localmente       | build, typecheck, testes de contrato e dry-run concluídos                                                |
| Verificado em Preview     | Fallback do Pagefind após o envio e UI de pesquisa verificados                                           |
| Em operação em Production | Commit publicado sincronizado, convergência das mutations, API e procedimento de interrupção confirmados |

Registre esses estados separadamente também em relatórios de conclusão e notas de versão. Assim, código existente e uma operação de produção realmente segura não serão confundidos.

Registrar não apenas o número de testes concluídos, mas também o que ainda não foi verificado, é a informação operacional mais útil para a próxima pessoa responsável.

## Configuração mínima para expandir a outro site

Ao aplicar a solução em outro site Astro／Cloudflare Pages, a configuração mínima se parece com o fluxo abaixo.

```txt
Astro build
  -> HTML público
  -> Pagefind index
  -> Vectorize corpus (reflete locale / canonical / noindex)

Cloudflare Pages Function
  -> input validation
  -> Cloudflare Workers AI (@cf/baai/bge-m3)
  -> Vectorize query
  -> retorna apenas URLs públicas

GitHub Actions
  -> resolve o commit publicado
  -> regenera o corpus
  -> sincroniza somente o index de Production incluído na allowlist
  -> executa delete após a convergência do upsert
  -> registra a corpus version

Pages Preview
  -> SEARCH_ENABLED=false
  -> verificar o fallback do Pagefind após o envio
```

Não é necessário incluir geração de respostas por LLM desde o início. Primeiro, crie uma pesquisa que “retorne páginas relacionadas com segurança” e possa ser avaliada. Mesmo ao acrescentar geração de respostas, trate o texto obtido, as URLs que podem ser citadas e as condições em que não se deve responder como contratos separados.

## Respostas da busca — Teste local

Em uma pasta vazia, salve o código como `check.mjs` e execute `node check.mjs`. Basta usar Node.js 24.24.0.

```js
function next(result) {
  if (!Array.isArray(result?.matches)) return "error";
  if (!result.matches.length) return "empty";
  return result.matches.every((m) => typeof m?.id === "string" && m.id.trim())
    ? "lookup"
    : "error";
}
for (const r of [
  { matches: [{ id: "a" }] },
  { matches: [] },
  {},
  { matches: [{}] },
])
  console.log(next(r));
```

**Saída verificada (2026-12-21)**

```text
lookup
empty
error
error
```

Para lookup recupere o texto publicado, para empty reveja a pergunta e para error investigue a consulta. Preserve o índice anterior se a paginação parar.

## Resumo

A parte difícil da implementação do Cloudflare Vectorize não é a nearest-neighbor query em si.

O que incluir no index como informação pública, como identificar chunks sem alterações, como impedir uma sincronização incorreta, como corresponder ao commit publicado e como preservar a pesquisa normal durante uma falha: esse projeto operacional define a qualidade quando a solução é expandida para outro site.

Nossa conclusão é simples.

- Manter o Pagefind como fallback da pesquisa relacionada
- Usar o Vectorize para a pesquisa relacionada após o envio
- Criar o corpus a partir do HTML público
- Gerar ID e version de forma determinística com content hash
- Desativar a pesquisa semântica deste site em Preview e limitar Vectorize, D1 e permissões de sincronização a Production
- Tornar a pesquisa fail-soft e a sincronização e publicação fail-closed
- Registrar “implementação”, “validação local”, “verificação da interface em Preview” e “Production” como estados diferentes

Com essas fronteiras definidas desde o início, fica mais fácil operar o Vectorize não como uma função isolada de AI, mas como uma base de pesquisa que pode ser atualizada continuamente.

## Atualização de 6 de outubro de 2026: diferenciar zero resultados de uma resposta inválida

Uma busca sem correspondências é diferente de uma falha na consulta, de uma resposta HTTP que não seja 2xx ou de um formato de resposta inválido. Em uma alteração anonimizada do fluxo de respostas, falhas de consulta e respostas inválidas deixaram de ser tratadas como uma busca confirmada para então gerar uma resposta pública. O fallback da interface de busca para o Pagefind estático também é separado da decisão de enviar externamente uma resposta baseada em fontes.

Mesmo uma busca normal com zero resultados não garante que exista uma resposta fundamentada em evidências. A geração do conteúdo, a verificação antes do envio e a aprovação operacional são limites distintos. A relação entre o estado da conversa e as promessas que podem ser cumpridas é descrita em [Salvaguardas para respostas de IA](/insights/ai-reply-capability-guardrails/).

Essa condição de parada em caso de falha na consulta foi confirmada no código corrigido e na revisão do PR. Os registros não permitem confirmar a implantação em produção desse caminho nem sua aplicação a respostas reais; ele não é apresentado como funcionalidade em operação.
