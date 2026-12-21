# 技術記事の公開とX予約

[承認済みの22本](series-schedule.json)は、2026年12月22日から2027年1月12日まで日本時間11時30分に公開処理を始める。Xは @acecorenet の標準機能で各日12時に別途予約する。公開処理からXの認証・投稿APIを呼び出さない。既存記事・新設ページの告知は対象外。

## 記事公開

1. [執筆ガイド](../docs/04_運用設計/03_技術記事の執筆・参考リンク・公開方針.md)を確認し、`node scripts/series-release.mjs` で計画IDを照合する。日付・原稿・告知文・宛先の変更時は再承認を受ける。
2. GitHubのEnvironment `series-publication` はmain限定。専用GitHub AppにはContents、Pull requestsの読み書きとChecks、Commit statusesの読み取りを使う。Environment secretsは `SERIES_APP_CLIENT_ID` と `SERIES_APP_PRIVATE_KEY`、Environment変数は `APPROVED_SERIES_SHA256` を使用する。
3. リポジトリ変数 `SERIES_ENABLED` が true のとき、毎日02:30 UTCに起動する。手動起動の既定は検査のみ。当日11時30分から正午前に限り1本をPR化し、CIとPagesの合格後にマージする。mainの原稿、公開ページのcanonical、タイトル、公開日、本文を照合する。遅延分を翌日にまとめて公開しない。

## 公開と告知を止める場合

Xの予約は公開結果にかかわらず指定時刻に送信される。障害時は正午前に対象記事の本番URLとPRを確認し、未公開ならXの予約一覧で該当日の告知を延期する。GitHubの実行停止や日程変更はXに反映されない。記事公開を止めるには SERIES_ENABLED を false にし、進行中の実行も確認する。再開時にXの送信履歴と予約を照合し、二重告知を避ける。
