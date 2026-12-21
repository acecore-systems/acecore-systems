---
title: "Como projetar um site Astro + Cloudflare que cresce por funcionalidade"
description: "Como combinamos Astro e Cloudflare Pages com chat de contato com IA, Sveltia CMS, blog multilíngue, CTA de serviços, renderização segura de Markdown e comentários sem serviço externo."
date: 2026-06-07T19:00
lastUpdated: "2026-12-21T17:54:00+09:00"
author: gui
tags: ["Tecnologia", "Astro", "Cloudflare", "Site", "AI", "CMS"]
image: "/images/insights/covers/astro-cloudflare-site-architecture-cover-v2.webp"
callout:
  type: tip
  title: Defina fronteiras antes de adicionar recursos
  text: "Chat com IA, CMS, localização e comentários são úteis, mas precisam de fronteiras claras quando ficam no mesmo site institucional. Astro gera HTML estático, Cloudflare entrega o site e processa pequenas APIs, e GitHub mantém as mudanças revisáveis."
processFigure:
  eyebrow: Site Architecture
  title: Camadas de expansão do site
  description: Manter o site estático por padrão e adicionar partes dinâmicas só quando necessário.
  variant: inline
  steps:
    - title: Entregar
      description: Gerar HTML com Astro e publicar no Cloudflare Pages.
      icon: i-lucide-rocket
      accent: brand
    - title: Editar
      description: Editar a fonte japonesa no Sveltia CMS e revisar por PRs.
      icon: i-lucide-file-pen-line
      accent: emerald
    - title: Traduzir
      description: Separar traduções em PRs, sem expor todos os idiomas no CMS.
      icon: i-lucide-languages
      accent: amber
    - title: Guiar
      description: Usar chat com IA e CTAs de serviço para levar o visitante ao formulário certo.
      icon: i-lucide-route
      accent: slate
compareTable:
  title: Diferenças entre apenas adicionar funções e adicioná-las como uma arquitetura completa
  before:
    label: Adicionar função por função
    items:
      - "IA, CMS, comentários e formulários acabam seguindo princípios de projeto diferentes"
      - "Scripts e painéis de serviços externos aumentam, dispersando a responsabilidade de explicação"
      - "URLs multilíngues, índice de pesquisa e ambiente de preview ficam sujeitos a divergências"
      - "A relação entre as funções não fica visível, dificultando decidir a ordem de adoção"
  after:
    label: Adicionar por camadas
    items:
      - "É possível explicar separadamente os papéis de Astro, Cloudflare, GitHub e da API da OpenAI"
      - "As APIs dinâmicas ficam concentradas em Pages Functions, e o armazenamento pode ser aproximado do Cloudflare com D1"
      - "Atualizações do CMS, tradução multilíngue, pesquisa, RSS e sitemap usam a mesma estrutura de conteúdo"
      - "O conteúdo fica fácil de percorrer como índice por finalidade e ordem de adoção"
checklist:
  title: Verificação de projeto ao reutilizar a arquitetura em outro site
  items:
    - text: "Separar o que pode ser gerado estaticamente do que exige uma API"
      checked: true
    - text: "Separar o CMS como entrada de edição, a tradução como PR e a decisão de publicação como build"
      checked: true
    - text: "Não enviar dados pessoais à IA de atendimento; permitir orientação apenas com informações publicadas"
      checked: true
    - text: "Transmitir o contexto do formulário por parâmetros de URL e manter valores recebidos em categorias estáveis"
      checked: true
    - text: "Definir explicitamente na configuração o nome físico do D1 e o binding de dados enviados, como comentários"
      checked: true
    - text: "Não confiar em saídas da IA nem em conteúdo enviado por usuários como HTML; usar listas de permissões"
      checked: true
faq:
  title: Perguntas frequentes
  items:
    - question: Por onde devo começar?
      answer: "Primeiro consolide as páginas estáticas do Astro, o blog, RSS, sitemap e OGP. Em seguida adicione CMS e vários idiomas; quando houver necessidade de uma jornada de atendimento, acrescente chat de IA, CTAs de serviços e comentários."
    - question: Tudo deve ser criado somente com Cloudflare?
      answer: "Não. Algumas partes, como a IA de atendimento, usam a API da OpenAI. O importante é aproximar do Cloudflare a entrega, os limites de API, o banco de dados e a proteção contra bots, decidindo conscientemente onde usar serviços externos."
    - question: Um site pequeno também precisa de tudo isso?
      answer: "Não é necessário começar com tudo. Porém, se houver planos de adicionar CMS, jornada de atendimento, vários idiomas ou comentários, definir cedo URLs, armazenamento, ambiente de preview e índice de pesquisa facilitará o trabalho futuro."
linkCards:
  - href: /pt/blog/astro-ai-contact-chat/
    title: Design técnico do chat de contato com IA
    description: Fronteiras de API e controle de respostas usando informações do site.
    icon: i-lucide-bot
  - href: /pt/blog/cms-selection-and-turnstile/
    title: Guia de instalação do Sveltia CMS
    description: CMS, GitHub backend, OAuth e operação com PRs para sites estáticos.
    icon: i-lucide-badge-check
  - href: /pt/blog/copilot-translation-pipeline/
    title: Blog multilíngue com Sveltia CMS
    description: Publicar páginas estáticas localizadas em vez de depender só de tradução na UI.
    icon: i-lucide-languages
  - href: /blog/service-cta-contact-prefill/
    title: Passar contexto do CTA para o formulário
    description: Levar o contexto do serviço lido para categoria e assunto do formulário.
    icon: i-lucide-route
  - href: /pt/blog/ai-chat-markdown-link-safety/
    title: Renderização segura de links Markdown em IA
    description: Renderizar links permitidos sem tratar a saída de IA como HTML confiável.
    icon: i-lucide-shield-check
  - href: /pt/blog/cloudflare-only-blog-comments/
    title: Comentários de blog usando só Cloudflare
    description: Comentários sem serviço externo, com Pages Functions, D1 e Turnstile.
    icon: i-lucide-message-square-text
articleKind: implementation
---

Antes de adicionar CMS ou busca ao Astro e Cloudflare, diferencie editores, dados públicos e processamento por usuário. Comece com artigos estáticos e Functions para envios ou APIs externas; confira apenas as conexões necessárias em [Cloudflare Pages: Bindings](https://developers.cloudflare.com/pages/functions/bindings/) para limitar o escopo.

**2026-12-21** [Como o site oficial salva o conteúdo](https://github.com/acecore-systems/acecore-net/blob/main/publication/README.md) · Só a opção “Publicar agora” grava em `main` ao salvar. Rascunhos e artigos agendados ficam em outra branch. Os rascunhos não aparecem no site. O processo de publicação começa a partir do horário escolhido e a página aparece ao final do build.

**Configuração anterior**

**Atualização de 26 de setembro de 2026:** Este artigo registra a arquitetura de junho de 2026. No código posterior, o CMS grava diretamente em `main` por meio de um GitHub App após verificar permissões, conteúdo e HEAD; as traduções usam OpenAI Batch e PRs; e a IA de contato chama um Worker compartilhado via Service Binding. As referências abaixo à tradução com Copilot, ao salvamento do CMS por PR e às chamadas diretas à API de IA descrevem a implementação anterior. Consulte os guias de [CMS](/pt/blog/cms-selection-and-turnstile/), [tradução](/pt/blog/copilot-translation-pipeline/) e [IA](/pt/blog/astro-ai-contact-chat/).

Ao começar com Astro e Cloudflare Pages, normalmente basta publicar páginas estáticas rápidas e seguras.

Depois surgem novas necessidades: edição pelo navegador, páginas localizadas, orientação com chat de IA, contexto do serviço no formulário e comentários.

Este artigo é um índice de implementação: ajuda a decidir em qual camada cada função fica, em que ordem adicionar e qual guia detalhado ler depois. O exemplo é o site da Acecore, mas o padrão funciona em outros sites Astro + Cloudflare.

## Resumo

A arquitetura separa responsabilidades:

| Camada      | Responsabilidade                         |
| ----------- | ---------------------------------------- |
| Astro       | Páginas, blog, OGP, RSS, sitemap e UI    |
| Cloudflare  | Pages, Pages Functions, D1 e Turnstile   |
| GitHub      | PRs, diffs de CMS, traduções e histórico |
| Sveltia CMS | Fonte japonesa, autores, tags e imagens  |
| OpenAI API  | Respostas do chat de contato             |
| Pagefind    | Índice de busca para HTML revisado       |

O que pode ser estático fica estático. O que precisa de runtime vai para pequenas APIs.

## APIs pequenas no Cloudflare

Chat com IA e comentários seguem o mesmo padrão.

Astro renderiza a UI. Pages Functions cuida da fronteira de API. Secrets, bindings D1, Turnstile, Origin checks e rate limit ficam fora do navegador.

## Por que salvar e publicar eram etapas separadas em junho de 2026

Sveltia CMS não é banco de dados em runtime. Ele cria mudanças no Git.

Conteúdo japonês, autores, tags, imagens e JSON passam por PR, build e review antes de produção.

## Tradução como conteúdo estático

Localização não é só traduzir a tela no navegador.

Cada idioma tem URL, title, description, OGP, JSON-LD, RSS, sitemap e hreflang próprios.

## Canais de contato separados

O chat com IA ajuda quem ainda está escolhendo. O CTA de serviço preserva contexto. O formulário registra a consulta formal.

Cada um tem uma função.

## Saída de IA não é HTML confiável

Links Markdown vindos da IA são tratados como texto até serem validados.

Só links permitidos por allowlist viram nós DOM seguros.

## Comentários dentro do Cloudflare

Os comentários não usam widget externo.

Pages Functions recebe GET/POST, D1 guarda comentários e Turnstile protege envios. Para um blog institucional pequeno, isso é suficiente.

<figure class="article-diagram" data-layout="boundary" data-tone="teal" data-count="3" aria-labelledby="diagram-astro-cloudflare-site-architecture">
  <figcaption>
    <strong id="diagram-astro-cloudflare-site-architecture">Limites públicos entre conteúdo, envios e administração</strong>
    <span>O conteúdo estático revisado pode ser pesquisado; envios e administração têm limites distintos. Preview e produção exigem verificações separadas.</span>
  </figcaption>
  <ol class="article-diagram__nodes">
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">1</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M6 3h9l4 4v14H6z M15 3v5h4 M9 12h7 M9 16h7"/>
        </svg>
      </span>
      <strong>Conteúdo estático revisado</strong>
      <span>Publique artigos revisados como HTML estático e inclua-os no índice Pagefind.</span>
    </li>
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">2</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M4 5h16v12H9l-5 4z M8 9h8 M8 13h5"/>
        </svg>
      </span>
      <strong>Envios de visitantes</strong>
      <span>Comentários usam uma API dinâmica e armazenamento; não misture formulários ou outros dados na busca estática. Indexar exige moderação e nova geração.</span>
    </li>
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">3</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M12 2l8 4v6c0 5-3 8.5-8 10-5-1.5-8-5-8-10V6z M9 12h6"/>
        </svg>
      </span>
      <strong>Administração e ambientes</strong>
      <span>Mantenha a administração fora da busca pública. Verifique Preview e produção separadamente; configuração não comprova execução.</span>
    </li>
  </ol>
</figure>

## Ler por objetivo

Não é preciso ler tudo primeiro. Comece pela função que você quer adicionar.

| Objetivo                                    | Leia primeiro                                                                                      |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Editar artigos e imagens pelo navegador     | [Guia de instalação do Sveltia CMS](/pt/blog/cms-selection-and-turnstile/)                         |
| Publicar páginas multilíngues indexáveis    | [Como operar um blog multilíngue com Sveltia CMS](/pt/blog/copilot-translation-pipeline/)          |
| Orientar visitantes com chat de IA          | [Design técnico do chat de contato com IA](/pt/blog/astro-ai-contact-chat/)                        |
| Renderizar links seguros em respostas de IA | [Renderização segura de links Markdown em respostas de IA](/pt/blog/ai-chat-markdown-link-safety/) |
| Levar contexto do serviço ao formulário     | [Passar contexto do CTA para o formulário](/blog/service-cta-contact-prefill/)                     |
| Adicionar comentários sem serviço externo   | [Comentários de blog Astro usando só Cloudflare](/pt/blog/cloudflare-only-blog-comments/)          |

## Ordem de implementação

Para um site parecido, a ordem prática é:

1. Consolidar páginas estáticas, blog, RSS, sitemap e OGP com Astro.
2. Adicionar Sveltia CMS para editar a fonte japonesa.
3. Gerar páginas localizadas como HTML estático.
4. Adicionar orientação com chat de IA e CTAs de serviço.
5. Proteger links Markdown, prefill de formulário, Origin checks e rate limits.
6. Adicionar comentários dentro do Cloudflare só quando forem necessários.

## Páginas publicadas — Teste local

Em uma pasta vazia, salve o código como `check.mjs` e execute `node check.mjs`. Basta usar Node.js 24.24.0.

```js
const posts = [
  { path: "/a/", live: true },
  { path: "/b/", live: false },
];
const index = new Set(["/b/"]);
const live = new Set(posts.filter((p) => p.live).map((p) => p.path));
console.log("add", [...live.difference(index)]);
console.log("remove", [...index.difference(live)]);
```

**Saída verificada (2026-12-21)**

```text
add [ '/a/' ]
remove [ '/b/' ]
```

Se rascunhos continuarem visíveis, confira as remoções. Confirme o ambiente e o fim da paginação antes de excluir.

## Conclusão

Astro + Cloudflare permite ampliar um site institucional sem perder as vantagens da entrega estática.

Use esta página como entrada e adicione apenas as partes que seu site precisa, sem enfraquecer a base estática.

## Complemento: separar ambientes e configuração de build dos Workers

Adicionado em 30 de setembro de 2026. Generalizamos melhorias de configuração sem nomes de serviços ou ajustes internos. Com vários Workers no mesmo repositório, relacione cada configuração Wrangler à raiz do código e aos destinos de build e deploy. Arquivos separados não comprovam isolamento.

Confira variáveis, segredos e destinos de D1, R2 e Service Binding em produção e testes. Bindings e variáveis dos ambientes Worker não são herdados automaticamente: declare-os por ambiente. A falta de configuração obrigatória deve interromper o processamento, sem recorrer silenciosamente à produção. Staging persistente e Previews por branch ou PR são fluxos distintos.

Defina um único caminho de publicação em produção e exija verificações prévias. Builds ou versões não produtivos servem para validação; o sucesso não os promove à produção. Nos builds Git, confira branch, commit, raiz, configuração, ambiente e comando de deploy. Uma publicação Pages bem-sucedida não comprova o deploy de outro Worker. Verifique CI, build de produção, versões e conexões ativas e comportamento no domínio separadamente. São verificações para adaptar o projeto, não prova de isolamento de todos os serviços.

Veja [ambientes Worker](https://developers.cloudflare.com/workers/wrangler/environments/), [Builds com vários Workers](https://developers.cloudflare.com/workers/ci-cd/builds/advanced-setups/) e [configuração de Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/). Distinga a [configuração de Pages Functions](https://developers.cloudflare.com/pages/functions/wrangler-configuration/).

## Complemento: limitar novas tentativas e isolar falhas por fonte

Adicionado em 30 de setembro de 2026. Importar feeds públicos como RSS é uma operação diferente de publicar RSS. Limite a espera e as tentativas para que uma falha temporária não mantenha o trabalho ativo indefinidamente.

Trate as fontes separadamente. Uma falha não deve interromper entradas que possam ser atualizadas de forma independente. Não apresente sucesso parcial como total: mantenha resultados por fonte e falhas pendentes no relatório. Confira obtenção, dados gerados, builds de produção e páginas públicas separadamente. São verificações gerais, não prova de todas as condições de falha ou de futuras integrações.

## Atualização de 6 de outubro de 2026: contrato da API e escopo da verificação de anexos

Em uma alteração anonimizada, foi corrigido um caminho em que a divergência entre os contratos de sessão e limite do frontend e do backend transformava a resposta em 503 mesmo após a operação ter sido concluída com sucesso. O resultado HTTP, o estado salvo e a exibição na interface são conferidos separadamente; novas tentativas do cliente são tratadas para não duplicar uma gravação.

A exibição de um campo de anexo também não significa que a transferência, o armazenamento e a recuperação do arquivo real tenham sido verificados. Uma mudança apenas na interface ou na API não conclui essa verificação. Os limites entre um site público estático e uma interface administrativa privada são descritos em [Autenticação e agregação do painel privado](/insights/private-dashboard-access-and-aggregation/); a conciliação de estados externos de pagamento está em [Gestão de estados de webhook](/insights/cloudflare-payment-event-boundaries/).
