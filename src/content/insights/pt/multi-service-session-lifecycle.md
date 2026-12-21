---
title: "Alinhar a validade do login entre serviços: renovação e reautenticação"
description: "Desenho geral de validade de login, separando acesso explícito, servidor, cookies e provedor de identidade."
date: "2026-09-30T13:37:47+00:00"
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
image: /images/insights/covers/multi-service-session-lifecycle-cover-v1.webp
tags: ["Authentication", "Session", "Web"]
callout:
  type: note
  title: "Caso interno generalizado"
  text: "Baseado em mudanças de política e publicação em produção. Prazos e configurações internas são omitidos; não comprova comportamento prolongado de todos os usuários nem segurança integral."
processFigure:
  title: "Expiração"
  steps:
    - title: "Entrada"
      description: "issued = 0"
      icon: i-lucide-inbox
    - title: "Verificação"
      description: "Expiração"
      icon: i-lucide-settings
    - title: "Resultado"
      description: "34 active"
      icon: i-lucide-check
articleKind: implementation
---

> Atualização de novembro de 2026: o login normal pode reutilizar sessão e consentimento válidos. Um token novo não significa nova autenticação: após verificar assinatura e outras alegações, confira o `auth_time` original e o prazo. Navegação ou reemissão não estende o prazo; autenticação adicional para ações sensíveis é definida separadamente.

Usar uma conta comum não torna idênticas as sessões das aplicações e do provedor de identidade. O caso alinha regras sem publicar destinos ou prazos.

## Comparar a mesma solicitação antes e depois da expiração

Use um prazo curto em testes. Execute separadamente login explícito, navegação e atualização em segundo plano, comparando a expiração no servidor. Depois, teste a mesma operação na interface e API, verificando reautenticação e recusa de acesso. Registre esse teste separado da operação prolongada em produção.

[OWASP：Projeto e testes da expiração de sessão](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)

## Identificar cada prazo

Inventarie separadamente a sessão do provedor, a sessão da aplicação e o cookie. Expiração absoluta, inatividade e rotação do identificador são controles diferentes. Trocar o identificador não exige estender a validade.

## Separar login explícito e acesso comum

O caso renova o período aplicável após um login explícito bem-sucedido, não por navegação, tráfego de fundo, renovação automática de tokens ou rotação do identificador; esses mantêm o prazo original. Um clique ou chegada ao callback não comprova autenticação: valide o resultado. Quando autenticação recente for necessária, verifique se reutilizar a sessão do provedor atende ao requisito.

## Aplicar a validade no servidor

Um cookie mais duradouro não define o período aceito pelo servidor. Confira prazo, revogação, cookie e limites do provedor. Regras iguais não implicam cookie compartilhado ou logout imediato em todos os serviços.

Valide o horário de autenticação e expiração da autoridade e limite a eles as sessões das aplicações. O contrato comum valida sessões; permissões de negócio continuam em cada aplicação. Um gateway com cookie próprio tem outro limite a inventariar e auditar.

<figure class="article-diagram" data-layout="layers" data-tone="violet" data-count="3" aria-labelledby="diagram-multi-service-session-lifecycle">
  <figcaption>
    <strong id="diagram-multi-service-session-lifecycle">Separar autenticação, sessões e permissões dos aplicativos</strong>
    <span>Uma regra comum de expiração não transforma esses estados em um só.</span>
  </figcaption>
  <ol class="article-diagram__nodes">
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">1</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z M4 21c.6-4 3.3-6 8-6s7.4 2 8 6"/></svg>
      </span>
      <strong>Provedor de identidade e callback</strong>
      <span>Valide o resultado da autenticação e o context/state do callback. O login, por si só, não concede acesso ao aplicativo.</span>
    </li>
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">2</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M4 6h16v12H4z M8 10h8 M8 14h5"/></svg>
      </span>
      <strong>Aplicativo, cookie e gateway</strong>
      <span>Verifique separadamente a expiração e a revogação da sessão no servidor, do cookie do navegador e da sessão do gateway.</span>
    </li>
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">3</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M12 3 19 6v5c0 4.5-2.8 7.8-7 10-4.2-2.2-7-5.5-7-10V6l7-3Z M9 12l2 2 4-4"/></svg>
      </span>
      <strong>Permissões de cada serviço</strong>
      <span>Cada aplicativo verifica as próprias permissões. O tráfego normal e a atualização em segundo plano não estendem o prazo nem implicam logout global.</span>
    </li>
  </ol>
</figure>

## Separar configuração e comportamento

Audite código e ajustes separadamente dos testes de login, limites de validade, login após expiração e logout. Confira quando a nova regra se aplica a sessões existentes e como páginas e APIs tratam a expiração. Registre decisões e horários, sem valores de sessão ou credenciais.

## Escopo confirmado

O histórico registra mudanças, publicação e ferramentas para auditar diferenças. Os registros não incluem login de usuários reais nem espera até a expiração efetiva. Não demonstra testes de tempo real em todos os dispositivos nem toda a segurança da revogação e reautenticação. Escolha prazos e verificações conforme dados e operações.

Consulte [sessões OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) e [autenticação](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html). Para outra camada, veja [sessões Cloudflare](https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/session-management/). As recomendações não significam que cada teste foi concluído neste caso.

## Atualização de 6 de outubro de 2026: continuidade da autenticação e permissões do aplicativo

No registro anonimizado de uma alteração de autenticação, foram separados a chegada ao callback OIDC, a validação do token, a continuidade da solicitação de autenticação original e as permissões para usar o aplicativo. Se faltar o contexto necessário para continuar, o fluxo não apresenta isso como um login bem-sucedido: retorna um erro seguro que permite retomar o processo. O destino de retorno também é validado; entrar em uma conta compartilhada não concede, por si só, permissões de negócio em cada aplicativo.

O mesmo contrato é verificado no login e no cadastro, ao adicionar ou remover provedores de autenticação e nos caminhos de recuperação. Os registros de alterações e deploy não comprovam que todas as pessoas conseguem entrar com todos os provedores nem que a preservação do último método de recuperação foi testada de ponta a ponta.

A ativação de um segundo fator, o login na plataforma de identidade, a passagem pelo controle de acesso e uma gravação protegida no aplicativo também são verificados separadamente. Um teste limitado de gravação não substitui a verificação de todos os fluxos formais de OIDC nem comprova a rejeição de uma conta desativada. O cadastro, a configuração inicial, as telas de alteração e a API consultam as mesmas regras de entrada; os testes verificam juntos os valores de limite que devem ser rejeitados ou aceitos. Nenhum comprimento específico é apresentado como padrão universal.

As telas e instruções de callback para login e cadastro também são separadas. Exibir uma tela ou confirmar o estado de saúde não equivale à aceitação da criação real de uma conta externa ou da concessão de consentimento. Ao remover um provedor, são revisados em conjunto o botão, o callback, a configuração, as instruções e os testes, e depois se verifica se restou algum caminho.

## Expiração — Teste local

Em uma pasta vazia, salve o código como `check.mjs` e execute `node check.mjs`. Basta usar Node.js 24.24.0.

```js
const issued = 0;
const absolute = 60;
const idle = 15;
for (const last of [20, 55]) {
  const end = Math.min(issued + absolute, last + idle);
  for (const now of [end - 1, end])
    console.log(now, now < end ? "active" : "expired");
}
```

**Saída verificada (2026-12-21)**

```text
34 active
35 expired
59 active
60 expired
```

Uma ação no minuto 55 mantém o limite de 60. Confira unidades e igualdade no limite.
