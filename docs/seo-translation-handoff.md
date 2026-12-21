# 日本語原本の改訂と自動翻訳

種類: 手順書
状態: 有効
確認日: 未確認

通常のPR・週次SEO・CMSの対象更新から、日本語正本を8言語へ引き継ぐ手順を定める。

## 目的

日本語PRの統合後に既存のBatchが8言語へ反映する。週次SEOは日本語正本の調査・改訂・AI校閲・Draft PRまで担当する。

## 前提

該当なし

## 手順

### 翻訳待ち

公開済みの記事は、通常PRとCMS AIでは日本語のMarkdownだけを変更できる。検証は前回確認した原本、公開済み8訳、旧訳の更新日を照合する。記事の公開日や著者、画像、保護対象の従来チェックも行う。Sveltiaの保存対象は固定JSONで、記事更新は通常PRまたはCMS AIを使う。新規記事には従来の `pendingInsights` の宣言が必要。

週次SEOは記事を整形してからHEADを基点へ合わせた状態で `node scripts/stage-seo-translation.mjs --source <日本語path> --base-sha <改訂元commit>` を実行する。`<改訂元commit>` は改訂前のHEADの完全なSHA。記事と自動生成された宣言を同じPRに含める。`src/i18n/pending-seo-revisions.json` に新正本hash、元正本とhash、既存8訳のhashを記録する。翻訳本文・翻訳済みhashを偽更新しない。

完了後の宣言は通常検査を免除しない。次回SEO stagingで全訳更新済みの宣言を除去する。週次SEOが未翻訳の同一記事を続けて修正する際は、先行PRを含むHEADから同じ手順で現在の原本hashを更新する。通常PRの追記は公開済み既訳との自動照合で確認する。通常の翻訳と同様に、検証・PR・統合・公開の各状態を区別する。

### 固定ページとUI文言

`src/data/` の [Batch対象JSON](../scripts/i18n-source-hash.mjs) と、`src/i18n/ui.ts`・`src/i18n/contact-form.ts` の `ja` にある既存文言は、日本語を更新する。CMS保存と通常PRを受け付ける。既訳の全言語を保持し、構造・数値・URL・placeholder等の従来検査が成立する変更を扱う。JSONの新規構造や言語別の資源追加は既存の公開待ち宣言や個別の更新手順を使う。Astroや他のTypeScriptの直書き文言は、このBatchの対象一覧外。

### 既存Batchへの接続

mainの日本語更新から[Metaの差分翻訳](translation-delta.md)に渡す。旧global sourceHashは保持し、検証時だけ、全8訳が保持された宣言の元正本を代入したhashとの一致も認める。翻訳の現在sourceHash算出は通常どおり現正本を使うため、翻訳済みと誤認しない。翻訳結果と状態が更新された後は通常の現正本検査へ戻る。新記事用pendingInsightsとは分離する。集約前に複数の原本が更新された場合は現在の翻訳待ちをすべて含め、該当原本の結果がそろってから翻訳済み状態を進める。

## 検証

### 翻訳待ちの検証

検証は、宣言と一致する新正本に対して原バイトhashが保持された旧訳だけを元正本と比較する。変更された訳は現行正本との通常検査へ戻る。翻訳待ち宣言なし・正本不一致・旧訳改ざんは許可しない。旧訳は既存URLで保持し、その更新日を日本語改訂日に偽更新しない。

### 翻訳の遅れの扱い

PRとCloudflare Pagesのプレビューでは、日本語正本の変更に8訳が追いついていないことだけが原因の検証エラーを警告扱いにし、終了コードは0とする。対象は、sourceHashの古さ、数値・配列長・キー集合の不一致、訳の欠落である。mainとCloudflare Pagesのmain、翻訳Bot（`translation/` で始まるbranch）、ローカル既定は従来どおり失敗する。URL・placeholder・inline code・リンク・禁止文字・翻訳待ち宣言の不正は、環境によらず常に失敗する。判定は `scripts/i18n-translation-lag.mjs` の `resolveLagMode` が行う。

`I18N_STRICT=1` で強制厳格、`I18N_ALLOW_TRANSLATION_LAG=1` で強制緩和にできる。GitHub Actionsでは、警告を `::warning::` としても表示する。

## 切り戻し

該当なし

## 参照

該当なし
