# 技術記事の日本語原稿 22本

個別に掲載判断をするための原稿。サイトの公開対象外。ここへの追加では公開・翻訳・SNS投稿を開始しない。

## 公開時の扱い

- 承認された原稿だけを1本ずつ最新の main から作成した専用ブランチの src/content/insights/ に同じファイル名で配置する。日付の {{PUBLISH_DATE}} は実際の公開日時（日本時間、オフセット付き）で置き換える。
- src/lib/insight-links.mjs の記事一覧に追加し、整形後の日本語ファイルと未翻訳の言語に対する pendingInsights を宣言する。翻訳状態と合わせて確認し、既訳の状態は維持する。
- 検索コーパスの容量、翻訳待ちがある状態のテスト、生成HTMLを確認する。各記事のPRを一括マージしない。

## 検証条件

2026年12月21日、各記事先頭のプログラムをPython 3.13またはNode.js 24で実行し、掲載出力と照合。16はPlaywrightのChromium、20はmarkdown-it-py、22はMidoを使用。22はファイルを新規作成するため空のフォルダで実行する。補助的なフレームワークの抜粋、実回線・実機・外部APIの動作はこの一括検証に含めていない。

## 目次

- 01 [Durable ObjectsのSQLが読みすぎるとき、商品ごとの最新履歴を索引で引く](durable-objects-sql-index.md)
- 02 [D1で在庫の仮押さえを解除する。期限切れとキャンセルが重なっても二重に戻さないSQL](d1-stock-hold-release.md)
- 03 [D1のポイント集計を差分更新にする。訂正と再実行で残高をずらさない方法](d1-dirty-account-rollup.md)
- 04 [ふりがな検索を後付けする。Cloudflare D1で手入力を残す分割更新](d1-kana-backfill.md)
- 05 [Vectorizeの検索に古い記事を出さない。D1の公開版と照合する方法](vectorize-published-revisions.md)
- 06 [APIが36件目で429を返したら？ 途中から再開できるバッチの作り方](http-429-checkpoint.md)
- 07 [CSVの差分同期で何を比較する？ 取得日時と業務データを切り分ける](delta-sync-business-keys.md)
- 08 [Discord Botの巡回が止まったら、どのメッセージから読み直す？](discord-polling-recovery.md)
- 09 [Cloudflare QueuesとCronで画像生成を予約する。最後の投票から誰も来ない場合の設計](queues-cron-image-jobs.md)
- 10 [住所を知らない相手に贈れるECを作る。受取人の入力を注文者の画面に反映する方法](gift-checkout-two-devices.md)
- 11 [Asteriskの通話にリアルタイム字幕を付ける。8kHz音声の区切り方と遅延の測り方](asterisk-caption-latency.md)
- 12 [React NativeでIP電話を作る。PushKitとSIPの着信をCallKitで一つにまとめる](ios-voip-call-state.md)
- 13 [Discordの読み上げBotが正常終了を失敗扱いする。Songbirdの再生イベントを追う](songbird-playback-events.md)
- 14 [通話要約をCRMに自動登録する。顧客の取り違えと二重登録を防ぐデータ設計](crm-call-summary-commit.md)
- 15 [iPhoneの名刺OCRで代表・直通・FAXを分ける。Visionの認識結果を入力候補に変える](ios-business-card-ocr.md)
- 16 [デザインシステムの見本だけが正しい？ Playwrightで配布CSSとの差を検出する](css-catalog-regression.md)
- 17 [RedmineプラグインからGitHubの設計書を読む。複数リポジトリと改名に対応する設計](redmine-repository-docs.md)
- 18 [「船橋駅」で遠方のバス停が混じる。経路検索の駅名をどこまで正規化するか](station-stop-resolution.md)
- 19 [予約の空き枠を計算する。スタッフの予定とメニュー別の同時受付上限を両立する方法](reservation-capacity-sweep.md)
- 20 [AI翻訳でMarkdownのリンクが変わる。原稿と生成HTMLを別々に検査する](markdown-link-translation-test.md)
- 21 [PaperとDynmapの描画テストを自動化する。地形を戻したら地図も元に戻るか](dynmap-tile-regression.md)
- 22 [Ardourとsfizzで管楽器に強弱を付ける。CC11の効き方を同じMIDIノートで比べる](ardour-sfizz-cc11.md)
