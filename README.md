# Acecore Systems 公式ホームページ

このリポジトリは、Acecore Systems 公式ホームページのソースコードです。

技術記事とブランドの変更時は [AGENTS.md](AGENTS.md) の方針を確認してください。

- 本番サイト: https://systems.acecore.net
- 公開方式: Cloudflare Pages
- 対象言語: 日本語、英語、簡体字中国語、スペイン語、ポルトガル語、フランス語、韓国語、ドイツ語、ロシア語

## 技術スタック

- Astro v7
- Cloudflare Pages
- Pagefind
- Cloudflare Workers AI BGE-M3 / Cloudflare Vectorize
- Sveltia CMS

## 必要環境

- Node.js 24.22.1 以上（`.node-version` を参照）
- npm

## 開発

```bash
npm install
npm run dev
```

## ビルド

```bash
npm run validate:content
npm run validate:i18n
npm run build
npm run preview
```

`npm run build` の前にもコンテンツ検証が自動実行され、詳細ページ、料金、内部リンクの対応関係を確認します。

## サイト構成

| ページ       | パス                            | CMS                                                            |
| ------------ | ------------------------------- | -------------------------------------------------------------- |
| ホーム       | `/`                             | `src/data/home.json`                                           |
| サービス     | `/services/`                    | `src/data/services.json`                                       |
| サービス詳細 | `/services/it-advisor/` ほか    | `src/data/it-advisor.json` / `src/data/service-details/*.json` |
| 料金         | `/pricing/`                     | `src/data/pricing.json`                                        |
| 実績         | `/works/`                       | `src/data/works.json`                                          |
| 実績詳細     | `/works/acecore-site-platform/` | `src/data/work-details/*.json`                                 |
| 導入ガイド   | `/guide/`                       | `src/data/guide.json`                                          |
| 技術解説     | `/insights/`                    | `src/content/insights/*.md`                                    |
| お問い合わせ | `/contact/`                     | `src/data/contact.json`                                        |
| プライバシー | `/privacy/`                     | `src/data/privacy.json`                                        |

固定ページと技術解説は、上記9言語を静的HTMLとして公開します。日本語はprefixなし、翻訳ページは `/{locale}/` prefixを使い、各ページをself-canonicalとしたうえでhreflangとx-defaultで対応関係を示します。

技術解説は、Acecore公式サイトからSystemsの技術・運用判断に関する22記事と既存翻訳を移管し、`src/content/insights/` で管理します。日本語記事は直下、翻訳記事は `src/content/insights/{locale}/` に置き、言語別RSSも公開します。タグ・著者の専用一覧、コメントUI、記事のCMS編集は移管しません。

記事のfrontmatterと著者情報はSystemsの公開情報として管理し、旧 `/blog/` 形式の本文リンクは表示時に各言語の `/insights/` へ解決します。未移管の記事はAcecore公式サイトの同じ言語の絶対URLへ向けます。記事が参照するローカル画像は `public/uploads/` に同じ公開パスで保持し、Acecore公式サイトの配信には依存しません。

日本語ページのサイト内検索は、ブラウザ内で動くPagefindを主検索とし、Cloudflare Workers AI BGE-M3 / Cloudflare Vectorizeによる「関連する内容」を補助表示します。

PagefindとVectorizeのcorpusは公開後の日本語HTMLから生成します。通常のPages PreviewはVectorize bindingを持たずPagefindだけを使い、VectorizeはProduction indexだけを自動同期します。Vectorizeが未設定または利用できない場合も、Pagefindのキーワード検索は継続します。運用手順は [Vectorize検索運用](docs/04_運用設計/02_Vectorize検索運用.md) を参照してください。

BGE-M3用1024次元Production indexを使用し、`ja` namespaceで検索します。関連検索はProductionで有効、通常のPages Previewでは無効です。旧OpenAI用1536次元indexはrollback用に保持します。

サービス詳細は `development`、`it-advisor`、`site-functions`、`site-quality`、`operations` の5ルートを固定で公開しています。追加時はページルート、詳細データ、一覧導線、CMS schema、`scripts/validate-content.mjs` のroute定義を同時に更新します。

## CMS

Sveltia CMS は `/admin/` から利用します。CMS では日本語の固定ページ文言、実績、サイト設定、画像アップロードを管理します。日本語の技術解説は予約用の編集画面からも更新できます。翻訳と承認済み連載は既存のPull Request経路で扱います。

ログインはAcecoreIDに統一し、Pages Functionsが署名済み連携GitHub IDとrepositoryの現在push権限を照合します。保存すると同じ権限を再確認し、変更path、件数、容量、`main`のHEADを同期検証します。検証後は対象repositoryとContents writeだけに絞った専用GitHub Appの短期installation tokenで、内容を1 commitとして`main`へ直接反映します。その後はCloudflare PagesのGitHub連携deployで本番公開されます。コード、設定、schemaの変更は従来どおりPull RequestとCIを通します。認証境界、管理対象path、検証手順は [CMS保存・自動公開運用](docs/04_運用設計/01_CMS保存・自動公開運用.md) を参照してください。

設計文書の入口は [docs/README.md](docs/README.md) です。

技術記事は、読者が検索する課題と、活用法・実装のコツを中心に構成します。タイトル、本文、参考URL、日本語先行公開の基準は [技術記事の執筆・参考リンク・公開方針](docs/04_運用設計/03_技術記事の執筆・参考リンク・公開方針.md) を参照してください。

新しい技術記事は、日本語をレビューして先に公開できます。`src/i18n/translation-state.json` の `pendingInsights` に記事slug、日本語MarkdownのSHA-256（改行をLFに正規化）、未完成の翻訳localeを明示します。宣言した翻訳ファイルが既にある、slug・localeが不正、記事hashが古い場合は検証で止まります。宣言していない翻訳欠落も引き続きエラーです。記事一覧、言語切替、hreflang、RSS、サイトマップには実在する言語だけを掲載し、未翻訳記事への本文リンクは日本語へ向けます。

翻訳済み範囲のsource hashは、翻訳待ちの記事だけを除外して検証します。公開済み記事の日本語改訂は、公開済みの原本と既訳のハッシュを照合して[翻訳へ引き継ぎます](docs/seo-translation-handoff.md)。既存の固定ページJSONとUI定義は、既訳データを保持し、現行の構造・数値・URL・placeholder検査に通る文言の変更をCMS・通常PRの双方から引き継ぎます。[差分翻訳](docs/translation-delta.md)には翻訳待ちも含めた全日本語sourceのhashを使います。mainへの日本語sourceのpushから15分後にMeta Responses API（`muse-ember-1.1`、推論 `low`、バックグラウンド）へ新規翻訳を投入し、結果は毎時2分に回収します。過去30時間以内に投入ワークフローの実行がある場合や履歴を確認できない場合は、毎時17・32・47分にも回収します。夜間限定の処理ではありません。同じsource hashの受付状況は専用の進捗ブランチで確認します。

Metaと旧OpenAI Batchの回収時は `npm run update:i18n-state` で完成したlocaleを翻訳待ちから外し、全言語が揃った記事の宣言を削除します。変更した翻訳ファイルだけをPrettierで整形し、専用Translation Botが同一repositoryの `translation/openai/` branchからPRを作成します。自動マージ対象は、Bot、source marker、変更path、現在の全source hash、`Build and Format` を再検証します。behindの場合は検証済みHEAD SHAで最新mainへ追従させ、GitHubの必須checkが未完了ならsquash Auto-mergeを予約し、すべて揃ってcleanなら検証済みHEAD SHAを固定してsquash mergeします。

翻訳前に数値、URL、既存のplaceholder、inline code、fenced codeを一意の保護tokenへ置き換え、回収時に現在の日本語sourceから復元します。tokenの欠落・重複・未知のtokenは拒否し、復元後も数値・コード・リンク・固定frontmatterの一致検証を行います。保護方式の版は各リクエストのcustom_idに記録し、既に投入済みの旧方式の結果には従来の検証を適用します。同じ原稿の全結果を検証してからファイルを書き込むため、後半の言語が不正でも前半だけを適用しません。検証失敗時は処理を失敗のまま止め、処理ID・source hash・対象言語とsource path・原因をActions artifactに30日保存します。追加のモデル呼び出しや自動再翻訳は行いません。

移行の本番切替条件と旧認証へのロールバックは [AcecoreID管理ログイン移行の本番切替とロールバック](docs/acecoreid-admin-cutover.md) を参照してください。旧OAuthの説明が残る運用資料より、この移行手順を優先します。

## CMS の下書きと予約公開

通常の保存は即時公開です。管理画面の「下書き・公開予約」から、日本時間で公開開始を指定できます。[操作と本番の有効化手順](publication/README.md)を参照してください。
