---
title: "Cloudflare Vectorize実装ガイド：公開HTMLを安全に同期する"
description: "公開HTMLからcorpusを作り、Pagefindと併用しながらVectorizeを安全に同期・運用するための実装ガイドです。"
date: 2026-07-31T12:00
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
tags: ["技術", "Cloudflare", "Vectorize", "Workers AI", "サイト内検索"]
image: /images/insights/vectorize-safe-sync-hero.webp
callout:
  type: tip
  title: Vectorizeは「意味で探す」ための検索基盤
  text: "キーワードが完全に一致しなくても、質問と近い意味を持つ公開ページを候補として返せるCloudflareのベクトルデータベースです。既存のキーワード検索を置き換えるのではなく、言い換えや関連情報の発見を補う用途で価値が出ます。"
processFigure:
  eyebrow: Vectorize rollout
  title: 公開HTMLから安全な関連検索までの流れ
  description: "編集sourceを直接投入せず、実際に公開されるHTMLとデプロイ済みcommitを同期の基準にします。"
  variant: inline
  steps:
    - title: 公開HTMLをbuildする
      description: "canonical、locale、noindexを反映した静的HTMLを生成する。"
      icon: i-lucide-file-code-2
      accent: slate
    - title: corpusを決定論的に作る
      description: "本文をchunk化し、content hash由来のIDと監査用metadataを付ける。"
      icon: i-lucide-boxes
      accent: brand
    - title: PreviewのUIを確認する
      description: "意味検索は無効のまま、送信後のPagefind fallbackと表示上の送信案内を確認する。"
      icon: i-lucide-flask-conical
      accent: amber
    - title: 公開commitを本番へ同期する
      description: "build markerとcorpus versionを照合し、mutationの収束後にだけ有効化する。"
      icon: i-lucide-shield-check
      accent: emerald
compareTable:
  title: 検索機能と同期処理は、失敗時の方針を分ける
  before:
    label: すべてをVectorizeへ依存
    items:
      - "AI、Vectorize、D1のどれかが止まると、サイト内検索全体が使えなくなる"
      - "CMS原稿と公開ページの差が、そのまま検索結果の差になる"
      - "同期スクリプトの誤設定で、別環境や大量のvectorを変更できてしまう"
      - "コードがmergeされた時点で導入完了と判断しやすい"
  after:
    label: fail-soft検索＋fail-closed同期
    items:
      - "検索の送信でVectorizeを試し、失敗または結果なしならPagefindへ切り替える"
      - "corpusは公開HTMLから作り、canonical、noindex、localeを反映する"
      - "Production allowlist、削除率、公開commit、mutation完了を同期前後で検証する"
      - "実装、ローカル検証、PreviewのUI確認、本番稼働を別の状態として記録する"
statBar:
  items:
    - value: "意味で探す"
      label: キーワードの外も見つける
      description: "質問文や言い換えから、意図に近い公開ページを候補にできます。"
      icon: i-lucide-git-branch
    - value: "2つの検索"
      label: Pagefind＋Vectorize
      description: "通常検索を残したまま、必要なときだけ関連検索を加えられます。"
      icon: i-lucide-database
    - value: "公開HTML"
      label: 実際に見える内容を検索する
      description: "下書きではなく、利用者へ公開するページだけをcorpusにできます。"
      icon: i-lucide-test-tube-2
    - value: "段階導入"
      label: 小さく確認してから公開する
      description: "Previewで画面を確認し、Productionだけを同期対象にできます。"
      icon: i-lucide-badge-check
checklist:
  title: 次のサイトへ導入する前の確認
  items:
    - text: "既存のキーワード検索を残し、Vectorizeの停止時にも検索導線を保つ"
      checked: true
    - text: "embedding modelの実出力とindexのdimensions／metricを照合する"
      checked: true
    - text: "公開HTMLからcorpusを生成し、noindex、外部canonical、管理画面を除外する"
      checked: true
    - text: "content hash由来のIDで変更のないchunkを再embeddingしない"
      checked: true
    - text: "Previewのサイト内意味検索を無効にし、Vectorize／D1と同期権限はProductionへ限定する"
      checked: true
    - text: "upsert完了を確認してからdeleteし、大量削除には明示承認を要求する"
      checked: true
    - text: "検索APIにbody、query、locale、origin、rate limit、kill switchを設ける"
      checked: true
    - text: "公開commitとcorpus versionが一致するデプロイだけを本番同期する"
      checked: true
    - text: "実装済み、検証済み、Preview確認済み、本番稼働中を分けて記録する"
      checked: true
linkCards:
  - href: /insights/cloudflare-vectorize-implementation-guide/
    title: VectorizeとRAGの役割を先に理解する
    description: "意味検索とRAGの違い、出典を示す回答に必要な条件を短く解説します。"
    icon: i-lucide-route
  - href: https://developers.cloudflare.com/vectorize/
    title: Cloudflare Vectorize公式ドキュメント
    description: "index、binding、query、metadata filteringの現行仕様を確認できます。"
    icon: i-lucide-book-open
  - href: https://developers.cloudflare.com/vectorize/platform/limits/
    title: Vectorizeの現行limits
    description: "batch、topK、metadata、vector数の上限は変更されるため、実装時に再確認します。"
    icon: i-lucide-gauge
  - href: /insights/astro-cloudflare-site-architecture/
    title: Astro＋Cloudflareサイトの全体設計
    description: "静的HTML、Pages Functions、D1、検索をどのレイヤーへ置くか整理した記事です。"
    icon: i-lucide-layers-3
faq:
  title: よくある質問
  items:
    - question: Vectorizeを入れたらPagefindは不要ですか？
      answer: "不要にはしませんでした。Pagefindは静的HTMLから作れる低依存の通常検索、Vectorizeは言い換えや関連概念を探す補助検索として役割を分けています。AIやVectorizeが失敗しても通常検索を残せます。"
    - question: Vectorize導入にはD1やR2が必須ですか？
      answer: "必須ではありません。D1は検索APIのrate limit、R2は原文や生成物の保存に使えますが、Vectorize自体の必須保存先ではありません。公開HTML、JSON、D1、R2などから、要件に合う原文の置き場所を選びます。"
    - question: 現行実装のembedding modelとdimensionsはどう管理しますか？
      answer: "embedding model、dimensions、metricを一つの契約として管理します。モデルを変えるときは、実際の出力shapeを確認して別indexへ移行し、異なるdimensionsのvectorを同じindexへ混在させません。index設定は作成後に変更できないため、導入時に公式仕様と実出力を確認します。"
    - question: どの時点で導入完了と判断しますか？
      answer: "mergeやローカルtestだけでは完了にしません。PreviewではPagefindとUIのfallbackを確認し、Productionでは公開commitとcorpusの一致、本番index同期、mutation収束、関連検索、rate limit、停止手順まで確認して本番稼働と記録します。"
articleKind: implementation
---

> 公開チャットでPagesから検索本文を取得する通信が失敗した事例では、公開コーパスの本文を既存Vectorizeのmetadataへ保存し、出典・言語・件数の境界を維持しました。対象は公開コンテンツに限ります。JSONとSSEの応答確認、回答品質の評価はそれぞれ別の確認項目です。 [Portal PR #237](https://github.com/acecore-systems/aceserver-portal/pull/237) · [WIKI PR #143](https://github.com/acecore-systems/aceserver-wiki/pull/143)

差分同期の設計を試すときは、同じ公開HTMLからcorpusを再生成し、無変更時の追加・削除が発生しないことを先に確認します。次に公開記事を変更した小さな差分で、[Cloudflare Vectorize: API](https://developers.cloudflare.com/vectorize/reference/client-api/)に沿ってmutation完了と検索結果を確認してください。大量削除の停止閾値は製品仕様とは分けて決めます。

> **2026年9月26日追記:** Acecore Systemsの検索実装では、埋め込みモデルにCloudflare Workers AIの `@cf/baai/bge-m3` を使い、1024次元の専用Vectorize indexを参照しています。モデルや次元を変更するときは、corpusとindexを対応させて作り直す必要があります。以下の公開HTMLを基準に同期する設計と、Pagefindを残す方針は引き続き適用します。

## まず理解したい：Cloudflare Vectorizeとは

Cloudflare Vectorizeは、文章・画像などから作った **embedding**（意味の特徴を数値列にしたもの）を保存し、入力と近い意味を持つ情報を探すCloudflareのベクトルデータベースです。[Cloudflareの公式概要](https://developers.cloudflare.com/vectorize/)が説明するように、意味検索、推薦、分類、将来のRAGの検索層に使えます。

通常のキーワード検索は、商品名、固有名詞、エラーコードのように「その語を含むページ」を素早く見つけるのが得意です。一方Vectorizeは、使われた単語が完全に同じでなくても、質問の意図に近い文章を候補にできます。たとえば「サイトを改善したい」という問いに対して、「継続的なWeb運用支援」や「技術顧問」のページを見つける、といった使い方です。

> Vectorizeは、単体で回答文を生成するチャットボットではありません。まず関連する公開ページとURLを選び出す検索基盤です。生成AIを後から組み合わせる場合も、この検索結果を根拠として扱えます。

## 導入すると何がよくなるか

- **言い換えや質問文から探せる**：利用者がサイト内の正式な用語を知らなくても、近い意図のページを見つけやすくなります。
- **関連する知識を横断できる**：カテゴリや表現が異なる記事・FAQ・サービス案内でも、内容の近さを手掛かりに候補を出せます。
- **既存の検索体験を補強できる**：キーワード検索を残したまま「関連情報を探す」操作だけに使えば、検索UIを大きく作り替えずに発見性を上げられます。
- **RAGや推薦へつなげられる**：元ページとURLを返す設計にしておけば、将来のAI回答、関連記事、コンテンツ推薦にも同じ検索層を再利用できます。

ただし、意味検索は魔法ではありません。検索品質は、公開対象を正しく選んだcorpus、embedding model、検索結果の評価に左右されます。完全一致が重要な商品名やコードを探す通常検索まで置き換えるものではありません。

## まずは既存検索に重ねる

最初の導入では、既存のキーワード検索を残し、利用者が明示的に「関連する情報を探す」ときだけVectorizeを呼ぶ構成が扱いやすくなります。

1. 商品名・固有名詞・短い語句はPagefindなどの通常検索で探す
2. 質問文・言い換え・関連テーマはVectorizeの関連検索で補う
3. embedding providerやVectorizeが失敗したときは通常検索をそのまま残す

ここまでが、導入を検討するときに先に判断したい価値と適用範囲です。以下では、Astro／Cloudflare Pagesをはじめとする静的サイトへ再利用しやすい、実装と運用の設計へ進みます。

> **最初に採用しやすい構成**：通常Pages Previewは `SEARCH_ENABLED=false` としてサイト内のVectorize検索を無効にし、Vectorize／D1 bindingと自動同期はProductionだけに限定します。Previewでは検索画面とPagefind fallbackを確認し、本番では公開済みcommitから作ったcorpusだけを同期します。共有ネットワーク検索APIへの問い合わせは別経路です。これにより、試験中の変更や権限を本番検索へ持ち込まずに済みます。

導入を計画すると、単に「embeddingを作って `query()` する」だけでは足りないことが分かります。検索対象をどう作るか、Previewでサイト内のVectorize検索を無効にしつつProductionをどう守るか、誤った同期で大量削除しないか、公開中のページとindexが本当に一致しているか。実運用では、VectorizeのAPI呼び出しよりも、その前後の設計が重要です。

## 結論：検索はfail-soft、同期と公開はfail-closed

最も再利用しやすかった原則は、利用者向け検索と運用者向け同期で、失敗時の方針を分けることです。

| 対象               | 失敗時の方針 | 理由                                                                           |
| ------------------ | ------------ | ------------------------------------------------------------------------------ |
| 通常のサイト内検索 | fail-soft    | Vectorizeが止まってもPagefindで検索を続ける                                    |
| 関連検索API        | fail-soft    | エラーを短時間で閉じ、通常検索の結果を壊さない                                 |
| corpus生成         | fail-closed  | 対象ページ、locale、件数、metadataが不正なら作らない                           |
| index同期          | fail-closed  | 対象環境、既存ID、削除率、mutationを確認できなければ変更しない                 |
| 本番有効化         | fail-closed  | 公開commitとcorpusの一致、Production同期とmutation収束を確認してから有効にする |

「AI検索が落ちてもサイト検索は使える」ことと、「同期処理は疑わしければ1件も変更しない」ことを同時に満たします。

## 最初に決める4つのこと

Vectorizeを入れる前に、providerやindex名より先に次の4つを決めると、構成を選びやすくなります。

| 決めること   | はじめやすい選択                      | 理由                                             |
| ------------ | ------------------------------------- | ------------------------------------------------ |
| 利用者の目的 | 「関連するページを探す」              | いきなり回答生成まで作らず、検索品質を評価できる |
| 検索の入口   | 明示送信でVectorize、失敗時はPagefind | 送信範囲とfallbackを分かりやすく保てる           |
| corpusの正   | 公開済みHTML                          | 下書きや管理画面を検索結果へ混ぜない             |
| 公開の流れ   | PreviewでUI確認、Productionだけ同期   | 試験中の権限やデータを本番検索へ持ち込まない     |

この4つに答えられれば、embedding provider、D1、R2、回答生成の採用は、後から要件に合わせて選べます。

## Pagefindを置き換えず、役割を分ける

Vectorizeを入れる目的は、既存の検索を捨てることではありませんでした。

Pagefindはbuild済みHTMLから静的indexを作り、ブラウザ内で検索できます。商品名、サービス名、固有名詞のような明示的な語句を探す通常検索として扱いやすく、embedding providerやVectorizeの状態に依存しません。

Vectorizeは、検索語が本文と完全一致しない場合や、関連する概念からページを見つけたい場合に向いています。ただし、embedding生成とVectorize queryが必要になり、外部サービスの遅延、エラー、利用量も考慮する必要があります。

そこでUIも分けました。

1. 入力中は検索APIを呼ばず、送信時にだけ関連検索を実行する
2. 関連検索で結果がない、または失敗した場合はPagefindで検索する
3. APIには短いtimeoutを設ける
4. APIの失敗をPagefindのfallbackで吸収する
5. kill switchで関連検索だけを停止できるようにする

現行の検索モーダルは入力中に検索を実行しません。「検索する」を押したとき、表示で明記したうえで検索語を当サイトの検索APIへ送り、Cloudflare Workers AIの `@cf/baai/bge-m3` で数値表現に変換してVectorizeの公開情報と照合します。関連検索で結果がない場合やAPIが失敗した場合は、ブラウザ内のPagefindで検索します。その後、検索語をAcecore共通検索API（acecore.net）へ送り、関連サイトの公開情報も表示する場合があります。個人情報や機密情報は入力しないよう案内しています。

この構成なら、Vectorizeは検索体験を広げますが、検索全体の単一障害点にはなりません。

<figure class="article-diagram" data-layout="branches" data-tone="violet" data-count="3" aria-labelledby="diagram-cloudflare-vectorize-safe-implementation">
  <figcaption>
    <strong id="diagram-cloudflare-vectorize-safe-implementation">検索結果と取得異常を別の経路へ分ける</strong>
    <span>静的検索のfallbackは返信の根拠ではありません。停止条件はコード/PR確認までで、本番適用は未確認です。</span>
  </figcaption>
  <ol class="article-diagram__nodes">
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">1</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15z M16 16l5 5"/>
        </svg>
      </span>
      <strong>取得結果を分類</strong>
      <span>取得内容を結果あり・正常な0件・取得失敗や非2xx・不正形式に分類し、状態を明確に区別する。</span>
    </li>
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">2</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M6 3h9l4 4v14H6z M15 3v5h4 M9 12h7 M9 16h5"/>
        </svg>
      </span>
      <strong>サイト内検索UI</strong>
      <span>静的Pagefindへのfallbackはサイト内検索UIの経路に限り、外部返信の参照根拠とは切り離す。</span>
    </li>
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">3</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M5 5h14v14H5z M9 9v6 M15 9v6"/>
        </svg>
      </span>
      <strong>外部返信の判定</strong>
      <span>正常な0件は返信の根拠にならず、取得失敗・不正応答は保留する。停止条件の本番適用は未確認。</span>
    </li>
  </ol>
</figure>

## corpusはCMS原稿ではなく公開HTMLから作る

複数サイトで特に差が出たのは、何を検索対象の正とするかです。

CMS原稿やMarkdownを直接corpusにすると、実際の公開ページとの差が生まれます。

- `draft` や `noindex` の内容が混ざる
- 外部canonicalへ向けたページが残る
- layout由来の重複文言や管理UIが混ざる
- 変換後にだけ現れるtitle、description、URLを反映できない
- 多言語サイトでlocaleの境界が曖昧になる

そこで、Astroのbuild後に生成されたHTMLを読み、公開条件を反映してからcorpusを作りました。

日本語サイトで始めるなら、次の条件を満たすページだけを対象にすると扱いやすくなります。

- same-originのcanonicalを持つ
- `lang` が日本語である
- `noindex` ではない
- `/admin`、`/api`、404、送信完了ページではない
- `data-vectorize-ignore` やナビゲーションなどの非本文要素を除外できる
- 公開root-relative URLとtitleを持つ

本文は目標850文字、最大1,200文字、overlap 120文字でchunk化しました。この値は万能な正解ではなく、今回のページ長と日本語本文で採用した運用値です。別サイトでは、実際の文書構造と検索評価を見て調整します。

## content hashで差分同期を決定論的にする

vector IDを連番や実行時UUIDにすると、同じcorpusを再生成しても全件が別IDになります。これでは変更のない本文まで再embeddingし、古いIDの大量削除も必要になります。

そこで、locale、公開URL、chunk番号、本文からSHA-256を作り、IDとcorpus versionを決定論的に生成しました。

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

同期時は、期待するIDと現在のindex IDを比較します。

- 期待側にだけあるIDをembeddingしてupsertする
- 両方にあるIDは変更なしとしてskipする
- index側にだけあるIDを削除候補にする
- `v1-` 管理外のIDが混ざっていればmutation前に停止する

これにより、同じ公開内容からは同じcorpusができ、差分の理由を説明しやすくなります。

## embedding modelとindex設定を契約として固定する

embedding providerやmodelは、対象言語、検索品質、レイテンシ、費用で選びます。Acecore Systemsの現行構成は[Workers AIの `@cf/baai/bge-m3`](https://developers.cloudflare.com/workers-ai/models/bge-m3/) と1024 dimensions／cosineの専用indexです。別のmodelを採用するときは実際の出力を確認して新しい契約用のindexへ移行し、異なるdimensionsのvectorを同じindexに混在させません。

重要なのはモデル名そのものより、次の4か所を同じ契約にすることです。

| 場所            | 固定する値                    |
| --------------- | ----------------------------- |
| corpus metadata | model、dimensions、metric     |
| Vectorize index | dimensions、metric            |
| 検索API         | model、embedding length       |
| 同期スクリプト  | 許可model、dimensions、metric |

Cloudflareの[Create indexes](https://developers.cloudflare.com/vectorize/best-practices/create-indexes/)にもある通り、indexのdimensionsとmetricは作成後に変更できません。モデルの資料が曖昧な場合は推測でindexを作らず、現行ドキュメントと実出力を確認します。

metadata filteringを使う場合は、vector投入前にmetadata indexを作ります。先に投入したvectorは、後からmetadata indexを追加しただけでは対象にならず、再upsertが必要です。

また、製品limitsは変わります。2026年7月31日再確認時のVectorize V2では、Workers APIのupsert batch上限は1,000、HTTP APIは5,000です。通常の `topK` 上限は100で、`returnValues: true` または `returnMetadata: "all"` の場合は50です。実装時は必ず[現行limits](https://developers.cloudflare.com/vectorize/platform/limits/)と[client API](https://developers.cloudflare.com/vectorize/reference/client-api/)を再確認します。

同期のbatch数や検索の `topK` は、製品上限をそのまま使わず、再試行・監視できる小さな値から始めます。上限値と、自分たちが安全に運用できる処理件数は分けて決めます。

## 同期はupsertして収束を待ち、それからdeleteする

Vectorizeのinsert、upsert、deleteは非同期です。APIが成功しただけでは、その変更がqueryへ反映されたとは限りません。

安全な同期は次の順にしました。

1. corpusとindex設定を検証する
2. 現在の全vector IDをpaginationで取得する
3. upsert対象とdelete候補を計算する
4. upsertをbatch実行する
5. 返された `mutationId` が `processedUpToMutation` へ到達するまで待つ
6. upsertが収束した後にdeleteを実行する
7. deleteのmutationも同様に収束確認する

Cloudflareの[Vectorize API](https://developers.cloudflare.com/vectorize/reference/client-api/)でもmutationが非同期であることが明記されています。固定秒数のsleepだけで済ませず、mutation IDを使って完了を確認します。

さらに、同期スクリプトには次の停止条件を入れました。

- 同期先index名がProduction indexの完全一致allowlist外
- Production indexを同期処理から自動作成しようとした
- `--confirm-production` の値が対象index名と一致しない
- dimensions／metricが契約と異なる
- corpusのlocale、URL、metadata、content hashが不正
- source page数またはvector数が想定上限を超える
- 管理対象外IDが既存indexに混在する
- 既存vectorの20%を超える削除になる
- retry上限またはmutation待機時間を超える

大量削除が意図した変更の場合も、通常workflowでoverrideせず、別途reviewした移行手順に切り分けます。通常のpushやscheduleでは許可しません。

## 大量削除やmodel変更は、置換indexで移行する

既存indexの20%を超える削除は、通常の差分同期の範囲に残しません。20%はCloudflareの製品上限ではなく、通常workflowを止めて人が確認するために置いた運用上の判断基準です。

実際に既存indexで21.3%の削除が見込まれたときは、旧indexへ直接deleteせず、次の手順へ切り替えました。

1. 新しいmodel、dimensions、metricの契約に合うreplacement indexを作る
2. 公開済みcorpusを全量同期し、ID集合の一致と既知queryのcanaryを確認する
3. Worker／Pagesのbindingをreplacement indexへ切り替える
4. 本番の検索API、通常検索へのfallback、公開中のbindingを確認する
5. 旧indexの削除は別の明示承認で実行する

削除後に問題が起きた場合は、まず `SEARCH_ENABLED=false` で関連検索だけを止め、通常検索を残します。その後、replacement indexを再作成して全量同期・query確認・binding切替をやり直します。削除を最初のrollback手段にしないことが重要です。

## Previewのサイト内意味検索を無効にし、Productionだけを高権限の同期対象にする

導入初期にPreviewとProductionを分離して検証したことは、権限と停止条件を洗い出す助けになりました。一方、通常Pages PreviewにVectorize／D1 bindingを持たせる必要はありません。現行では `SEARCH_ENABLED=false` とし、Previewは送信後のPagefind fallbackとレイアウトを確認する場所です。共有ネットワーク検索APIへの問い合わせはこの設定とは別に実行されます。Vectorize／D1 binding、同期token、Production Environmentは本番だけへ限定します。

分ける対象は次の通りです。

- Vectorize index
- D1などの補助リソース
- Wrangler environment
- API token
- GitHub Environment
- 同期workflowのconcurrency
- 有効化用のrepository variable
- kill switch

同期tokenは、対象Cloudflare accountのVectorize Read / Writeに絞り、ほかの用途のAPI keyとは分離しました。Productionは保護された `main` からだけ実行し、GitHub Environmentのreviewerを通します。

ここには運用上のtrade-offもあります。Production Environmentにrequired reviewerを付けると、scheduleから起動した同期も承認待ちになる場合があります。初回公開だけ承認するのか、定期同期も毎回承認するのか、別jobへ分けるのかを、cronを追加する前に決める必要があります。

## 「公開中のcommit」と同じcorpusだけを本番同期する

GitHubの `main` と、現在Cloudflare Pagesで公開されているcommitは常に同じとは限りません。push直後はbuild中かもしれず、deploymentが失敗して前のcommitが公開されたままかもしれません。

そのため、Production同期では公開サイトにbuild markerを置き、次を確認しました。

- markerのcommitが40文字のGit SHAである
- そのcommitがrepositoryに存在する
- 保護された `main` の祖先である
- そのcommitをcheckoutしてcorpusを再生成できる
- markerのcorpus versionと再生成結果が一致する
- mutation直前にも同じcommitが公開中である

完了条件は、GitHub repository連携のCloudflare Pages deploymentです。手元やDirect Uploadで一時的に公開した成果物を、本番同期の基準にはしません。

これにより、「新しいcorpusを古いサイトへ同期する」「deploymentに失敗したcommitの内容だけ検索結果へ出す」といったズレを防げます。

## 定期照合のたびにサイトをビルドする必要はあるか

公開中の版と検索に反映済みの版が同じなら、定期照合で毎回サイトを作り直す必要があるかを見直せます。[Acecore公式サイトの定期照合](https://github.com/acecore-systems/acecore-net/pull/376)では、一致を確認できたときに再ビルドを省くようにしました。

ここで区別したいのは「一致した」と「版を取得できなかった」です。検証環境で、両方の版が同じ場合、公開側だけが進んだ場合、片方の情報を読めない場合を作ります。最後のケースまで一致と判定してしまうと、更新漏れを拾うための定期照合が機能しません。

## 公開検索APIにはコストとプライバシーの境界を置く

検索APIは、入力された文字列をembedding providerへ送る公開endpointです。検索精度だけでなく、乱用、課金、ログ、返却URLを設計対象にします。

たとえば、公開検索APIには次の境界を設けます。

| 項目         | 実装例                                                   |
| ------------ | -------------------------------------------------------- |
| method／形式 | same-originのJSON POSTだけを受理                         |
| body         | 2KiBまで。`Content-Length` がなくてもstream読取中に停止  |
| query        | NFKC正規化後2〜160文字                                   |
| locale       | `ja` のみ                                                |
| rate limit   | clientとglobalを分け、想定利用量と費用に合わせて制限する |
| 停止         | `SEARCH_ENABLED` で関連検索だけを停止                    |
| query        | raw queryをログ、corpus、Vectorize metadataへ保存しない  |
| 結果URL      | same-originの公開root-relative URLだけを許可             |
| エラー       | 段階別の構造化codeを返し、本文をログへ出さない           |

client側のUUIDだけでは、利用者が変更できるため強い課金境界にはなりません。Cloudflare接続情報から作るclient key、global limit、利用量監視を組み合わせます。規模や脅威に応じてTurnstile、WAF、Durable Objectsなども検討します。

D1はこの構成でrate limitに使っていますが、Vectorize導入の必須要件ではありません。R2も同様です。原文をどこから取得するか、rate limitをどこで持つかに応じて選びます。

## 関連検索と生成AIチャットを別の契約にする

関連検索は、利用者が明示操作した検索語をembeddingへ変換し、公開ページを近さで探す機能です。生成AIチャットは、質問や会話履歴をもとに回答を作る別の機能です。

両者を同じ「AI検索」として曖昧にしないことが重要です。送信するデータ、情報源、失敗時の表示、利用量、プライバシー説明を個別に設計し、関連検索のfallbackとして生成AIチャットへ勝手に送らないようにします。

## 検索先の責務を混ぜない

会社情報、サポート手順、規約、社内ナレッジのように、更新頻度や正確さが異なる情報源は検索先を分けます。

- 公開サイトの説明は、そのサイトの公開corpusだけを検索する
- 変更されやすい規約や手順は、公式の一次情報を検索する
- 関連検索が失敗しても、無関係な情報源へfallbackしない
- 根拠として選ばれたページだけをリンクする
- 情報源で確認できない内容は推測しない

これはRAGや案内チャットでも重要です。検索できる場所を増やすほど、どの質問をどの情報源へ送るか、情報がなかったときに何を答えないかを先に決めます。

## 実際に起きた失敗と、次に変えたこと

実装で再発しやすい問題を整理します。

| 症状                                     | 原因                                     | 次に行うこと                                                |
| ---------------------------------------- | ---------------------------------------- | ----------------------------------------------------------- |
| bindingを追加したが検索機能にならない    | API、corpus、再index、権限、UIが未設計   | index作成前に検索契約と運用フローを決める                   |
| index作成時にdimensionsを推測する        | モデル名だけを見て実出力を確認していない | 実際のembedding lengthを検査してから作る                    |
| metadata filterで既存vectorが出ない      | metadata indexより先に投入している       | metadata indexを先に作り、既存vectorを再upsertする          |
| 同期直後のqueryが不安定                  | mutationが非同期                         | `mutationId` とindex infoで収束を待つ                       |
| 大量の再embeddingとdeleteが出る          | vector IDが実行ごとに変わる              | content hash由来の決定論的IDにする                          |
| scheduleが進まずwaitingになる            | Production Environmentが承認を要求       | 定期同期と承認ポリシーを一緒に設計する                      |
| WindowsでtestやGitが失敗する             | `spawn EPERM`、lock、cacheなど環境要因   | baseline比較、Node version固定、fresh `npm ci` で切り分ける |
| APIがtimeoutしたのでコード不良と判断する | 一時障害、payload違い、provider遅延      | 正しいcontractで再試験し、単発結果と再現性を分ける          |

依存関係や実行環境の問題をVectorize変更へ誤帰属しないことも大切です。変更前のbaselineでも同じエラーが出るかを確認し、コード不良と環境不良を分けます。

## 「導入済み」を4段階に分けて記録する

記事や完了報告では、次の状態を分けると誤解が減ります。

| 状態             | 完了条件の例                                              |
| ---------------- | --------------------------------------------------------- |
| 実装済み         | API、corpus、同期スクリプト、UIがbranchにある             |
| ローカル検証済み | build、型検査、契約test、dry-runが成功した                |
| Preview確認済み  | 送信後のPagefind fallbackと検索UIの表示を確認した         |
| 本番稼働中       | 公開commitを同期し、mutation収束、API、停止手順を確認した |

この段階を完了報告やリリースノートでも分けて書けば、コードがあるだけの状態と、実際に安全に公開された状態を混同しません。

成功したtest数だけでなく、何がまだ未確認かを書くことが、次の担当者にとって最も有用な運用情報になります。

## 横展開するときの最小構成

別のAstro／Cloudflare Pagesサイトへ展開する場合、最小構成は次のようになります。

```txt
Astro build
  -> 公開HTML
  -> Pagefind index
  -> Vectorize corpus（locale / canonical / noindexを反映）

Cloudflare Pages Function
  -> input validation
  -> Cloudflare Workers AI (@cf/baai/bge-m3)
  -> Vectorize query
  -> 公開URLだけを返す

GitHub Actions
  -> 公開commitを解決
  -> corpusを再生成
  -> Production indexだけをallowlistで同期
  -> upsert収束後にdelete
  -> corpus versionを記録

Pages Preview
  -> SEARCH_ENABLED=false
  -> 送信後のPagefind fallbackを確認
```

最初からLLM回答生成まで入れる必要はありません。まず「関連するページを安全に返す」検索を作り、評価できる状態にします。回答生成を加える場合も、取得した原文、引用可能なURL、回答できない条件を別の契約として設計します。

## 検索結果の空配列と壊れた応答を区別する

本番の同期処理では、更新前の検索索引を消す前に、今回の一覧が最後まで取れたか確認します。たとえば記事AとBのうちAだけが返った場合、Bの公開終了と取得の途中停止は同じように見えます。ページ送りが完了しなかった回は削除候補を確定せず、前回の一覧を保持します。

検索の応答例 → 形式を確認 → 回答生成の判断

次の例を空のフォルダーに `check.mjs` として保存し、`node check.mjs` を実行します。Node.js 24.24.0 の標準機能だけを使います。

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

**実行結果**（確認日 2026年12月21日）

```text
lookup
empty
error
error
```

lookupではIDに対応する本文を取りに行きます。emptyは質問の見直し、errorは取得経路の点検へ分けます。実際のVectorize接続、類似度の評価、回答生成は含まず、本文の公開状態も別途確認します。

## まとめ

Cloudflare Vectorizeの導入で難しいのは、nearest-neighbor queryそのものではありません。

何を公開情報としてindexするか、変更のないchunkをどう見分けるか、誤った同期をどう止めるか、公開中のcommitとどう一致させるか、障害時に通常検索をどう残すか。この運用設計が、別のサイトへ展開したときの品質を決めます。

今回の結論はシンプルです。

- Pagefindを関連検索のfallbackとして残す
- 送信時の関連検索にVectorizeを使う
- corpusは公開HTMLから作る
- IDとversionをcontent hashで決定論的にする
- Previewのサイト内意味検索を無効にし、Vectorize／D1と同期権限はProductionへ限定する
- 検索はfail-soft、同期と公開はfail-closedにする
- 「実装」「ローカル検証」「PreviewのUI確認」「本番」を別の状態として記録する

この境界を先に作っておけば、Vectorizeを単発のAI機能ではなく、継続的に更新できる検索基盤として運用しやすくなります。

## 2026年10月6日追記：検索の0件と不正な応答を分ける

検索に一致が無いことと、取得失敗・非2xx・不正な応答形式は異なります。匿名化した返信処理の改修では、不正な応答や取得失敗を『検索を確認済み』へ置き換えて公開返信を生成しないようにしました。検索UIが静的なPagefindへfallbackする経路と、参照を根拠に外部へ送る返信の判定も分けます。

正常な0件でも、根拠がある回答を作れたとは限りません。生成内容、送信前検査、運用上の承認は別の境界です。会話状態と実行できる約束の照合は[AI返信のガード](/insights/ai-reply-capability-guardrails/)にまとめました。

この取得異常時の停止条件は、修正コードとPRレビューで確認した範囲です。当該経路の本番配信・実返信への適用は記録から確認できず、稼働中の機能として紹介するものではありません。
