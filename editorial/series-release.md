# 技術記事の公開とX告知

[計画](series-schedule.json)は2026年12月21日に22件の一括承認を取得。変更時は再承認を受ける。PRのマージだけでは起動しない。今回の対象はSystemsの新規記事のみ。旧13案や既存記事・新設ページの夕方枠とは併用しないで対象を切り分ける。

## 準備

1. [執筆ガイド](../docs/04_運用設計/03_技術記事の執筆・参考リンク・公開方針.md)を確認し、承認対象だけを日付順に並べる。日本時間で承認翌日以降、他サイトを含めて新規は1日1本。朝9時は処理開始の目安。実際の公開はCIとPagesの完了後となる。既存分の18時枠はこの処理に含めない。
2. `npm ci` 後に `node scripts/series-release.mjs` と `node --test tests/series-release.test.mjs` で原稿、日程、文字数の概算、投稿先を確認する。承認者が確認した版の計画IDを記録し、内容変更時は再承認を受ける。
3. GitHubのEnvironment `series-publication` をmainに限定する。専用GitHub Appを当該repoに限定し、Contents、Pull requests、Environmentsに読み書き、Checks・Commit statusesに読み取りを付ける。Environment secretsに `SERIES_APP_CLIENT_ID` と `SERIES_APP_PRIVATE_KEY` を登録する。既存の翻訳Botは変更しない。
4. 専用の機密クライアントで[X OAuth 2.0](https://docs.x.com/fundamentals/authentication/oauth-2-0/authorization-code)のPKCE認可を行う。スコープは tweet.read、tweet.write、users.read、offline.access。Environment secretsに `X_CLIENT_ID`、`X_CLIENT_SECRET`、`X_REFRESH_TOKEN` を登録する。認可時のアカウント、[残高と料金](https://docs.x.com/x-api/getting-started/pricing)を確認する。認証情報はログに出さない。
5. 手動起動の既定は検査のみ。承認後、Environment変数 `APPROVED_SERIES_SHA256` に承認済みの計画ID、リポジトリ変数 `SERIES_ENABLED` に `true` を設定する。予定が過ぎていれば新しい日程を作る。翌日からの予約を同日に繰り上げない。

## 当日の処理

- 00:00 UTCのスケジュールを使う。遅延時は日本時間正午で打ち切り、当日分以外を拾わない。開始時にXのユーザー名を確認する。原稿1件、記事一覧、翻訳待ちだけを変更し、PR作成後にレビュー可能にする。
- CIとCloudflare Pagesが成功して、mainとPRの内容が想定どおりの場合だけSquash mergeする。統合後は既存の翻訳処理に任せる。本番URLの200応答、canonical、見出し、公開日時、検証結果の記載とmain上の原稿を確認する。
- 送信前に `series-x/<slug>` タグを作り、同じ記事の再送を防ぐ。成功すると投稿URLをログに残し、`series-posted/<slug>/<投稿ID>` も作る。既存のタグを削除しない。

## 障害対応

停止時は `SERIES_ENABLED` を無効にし、実行中のジョブも確認する。公開前ならPR、検査結果、mainとの差を調べる。公開済みなら本番ページとタグ、Xの実際のタイムラインを確認する。応答不明や未反映で停止した記事は、再起動で再送しない。投稿済みならURLを記録し、未投稿が確定した場合のみ、承認範囲に沿って個別対応する。未消化分のまとめ投稿はしない。

## 認証だけを検査する場合

手動起動で `verify_auth` を有効にすると、当日の公開指定より優先される。認証先への照会は課金対象になり得る。mainかつ承認済み計画に限り、GitHub AppのEnvironment secret保存を確認し、Xの更新トークンを交換する。新しい更新トークンを保存してから本人情報を読み、公開と投稿は行わない。交換後の保存に失敗した場合は再認可する。同じ環境で同時実行しない。AppのEnvironments権限はリポジトリ全体に及ぶため、保存先の変更をレビューする。
