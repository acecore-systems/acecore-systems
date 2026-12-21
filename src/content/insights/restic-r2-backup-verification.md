---
title: "R2とresticのバックアップ監視：保存成功から復元確認まで"
description: "R2とresticでsnapshotの鮮度・整合性・復元を分ける設計。OS更新に伴うPostgreSQL版選択、Sambaの隔離runtimeとDB・LDAP検査、完全復旧の残条件を紹介します。"
date: "2026-09-30T20:53:00+09:00"
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
image: /images/insights/covers/restic-r2-backup-verification-cover-v1.webp
tags: ["Cloudflare R2", "restic", "Backup"]
callout:
  type: note
  title: "完全復旧は別の検証"
  text: "定期バックアップと監視、保持処理、対象データの取り出し・整合性確認を実施しています。すべてのアプリケーションの起動確認や、認証情報の別管理を含む災害復旧の完了は実証していません。"
articleKind: implementation
processFigure:
  eyebrow: 構成図
  title: "復元前の見本から不一致の一覧まで"
  steps:
    - title: "入力"
      description: "復元前の見本"
      icon: i-lucide-inbox
    - title: "処理"
      description: "復元した内容を比較"
      icon: i-lucide-settings
    - title: "出力"
      description: "不一致の一覧"
      icon: i-lucide-check
---

> 2026年11月追記：別の復元試験では、暗号化snapshotから隔離環境へWebデータとDBを復元し整合性を確認しました。外部ストレージの独立した保護は別に照合する必要があります。取得・DB読込の成功だけで、全アプリの起動や完全な災害復旧は証明できません。

バックアップの定期処理が終わっても、必要なデータを取り戻せるとは限りません。R2とresticを使った社内運用から、保存、整合性確認、復元、サービス復旧を別々に評価する考え方を一般化して紹介します。既存の別サービスからの移行完了を示す事例ではありません。

## 復元試験はsnapshot IDと一つの利用目的を固定する

最初の試験では検証するsnapshot IDを記録し、空の隔離先へ必要なファイルを取り出します。設定なら参照先と権限、DBなら隔離環境への読込みまで確かめ、所要時間を記録してください。定期試験を同じ確認項目で続けると、保存の鮮度と復旧に使える範囲を比べられます。

[restic：隔離した場所への復元手順](https://restic.readthedocs.io/en/stable/050_restore.html)

## 保存対象と成功の定義を決める

resticの暗号化・重複排除を使い、R2のS3互換APIへ保存する構成です。S3互換でもすべての操作が同一ではないため、必要な操作を[対応表](https://developers.cloudflare.com/r2/api/s3/api/)で確認します。稼働中のデータベースなどは、ダンプやアプリケーションの静止化を含む、整合性を保った取得方法を設計します。

## ジョブの終了と保存の鮮度を分ける

最新の成功スナップショットの時刻、予定からの遅延、処理の失敗、検査と復元確認の結果を別々に監視します。ジョブが起動しただけでは成功扱いにせず、通知の失敗もバックアップ自体の失敗と区別して追跡します。

## 整合性と取り出しを確かめる

`restic check` の通常検査と、データ実体を読む検査は範囲が異なります。`--read-data` は全データを読み、部分検査なら確認した範囲を記録します。[公式の整合性検査](https://restic.readthedocs.io/en/stable/045_working_with_repos.html)を参照し、別の作業場所への[復元](https://restic.readthedocs.io/en/stable/050_restore.html)と、ファイル内容やハッシュの照合を組み合わせます。ファイルを取り出せてもアプリケーションの起動を確認したことにはなりません。

## 保持処理はリポジトリを理解する道具で行う

保持対象はresticのポリシーで選び、`forget`、`prune`、`check`を使って整理と検査を進めます。実行前に残すスナップショットを確認します。R2側で古いオブジェクトを一律に削除する方式は、残すスナップショットが共有するデータを失わせるおそれがあります。[resticの保持・削除手順](https://restic.readthedocs.io/en/stable/060_forget.html)に従い、画像配信など別用途のオブジェクト整理と混同しません。

## OS更新では復元検査側のPostgreSQLも確認する

OS更新後、復元検査が固定したPostgreSQLの旧majorの実行パスを参照して失敗しました。改修では、必要なserver実行ファイルがそろったインストール済みmajorを数値順で選び、初期化・起動・復元・照合・終了を同じ版で行います。実行可能な一式がなければ失敗し、別の稼働DBへ接続して成功扱いにはしません。

[PostgreSQLのSQL dump・復元資料](https://www.postgresql.org/docs/current/backup-dump.html)を確認し、dumpの形式と復元先の互換性も検査してください。版の自動選択はすべてのdumpの互換を保証するものではありません。今回の版選択は機械テストとCIで確認した変更で、実R2のDB復元検査は別の受入項目です。

## 隔離Sambaではruntimeまで再現して起動を確かめる

Sambaの復元後DBが読めても、内部socket用のruntimeが無いと隔離DCは起動できませんでした。network・PID・mount名前空間を分け、その分離を確認した内側だけで専用の`/run` tmpfsと`/run/samba`を用意します。本番のruntimeや待受へ検証プロセスを混ぜず、生成した隔離設定と復元先で動かします。

[公式samba-toolのdomain backup restoreとdbcheck](https://www.samba.org/samba/docs/current/man-html/samba-tool.8.html)を用い、復元DBの検査、隔離DCの起動、LDAPの準備完了まで確認しました。このSamba経路は実R2バックアップで検証済みです。全アプリのログイン・サービス接続・認証情報の別保管と回復を含む災害復旧の完了は、引き続き別の試験です。確認日：2026年10月14日。

<figure class="article-diagram" data-layout="layers" data-tone="amber" data-count="3" aria-labelledby="diagram-restic-r2-backup-verification">
  <figcaption>
    <strong id="diagram-restic-r2-backup-verification">snapshotからサービス別復元、完全復旧へ</strong>
    <span>Sambaは実R2の隔離DC・DB・LDAPまで確認。PostgreSQL版選択の実DB受入と全体復旧は別です。</span>
  </figcaption>
  <ol class="article-diagram__nodes">
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">1</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 3h10l4 4v14H5z"/><path d="M15 3v5h5M8 12h8M8 16h6"/></svg></span>
      <strong>成功snapshotと鮮度</strong>
      <span>実際の保存成功と検査範囲を記録。</span>
    </li>
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">2</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5M8 10l2 2 3-4"/></svg></span>
      <strong>隔離環境を再現</strong>
      <span>DB実行版・network/PID/mount・runtimeを確認。</span>
    </li>
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">3</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg></span>
      <strong>サービス別の起動を検査</strong>
      <span>SambaのDB・LDAPを検証。全アプリ復旧は未実証。</span>
    </li>
  </ol>
</figure>

## 完全復旧に必要な残りの確認

定期運用、監視・通知、保持処理、対象データの取り出しと整合性確認を実施しました。一方、すべてのアプリケーションの起動、設定や依存データを含む復旧手順、認証情報を別に保管して取り出す手順は、全体としての実証が残っています。復旧時間や失えるデータの範囲も実測で定める必要があり、完全な災害復旧や費用削減の達成を主張する記事ではありません。

## 2026年10月6日追記：古いlockと復元検査の占有

追加改修では、同じホストで処理の占有を確認してから通常の `restic unlock` を実行し、古いlockだけを扱いました。稼働中のlockまで消す `--remove-all` は使いません。競合には上限のある `--retry-lock` を使い、復元検査やpruneが失敗時に無限に再起動しないようにしました。ホスト内の占有だけで別ホストの競合が無いと証明できるわけではありません。

隔離した一時ディレクトリへ `restore --verify` で取り出し、対象に必要なファイルと整合性を確認した後、検証したsnapshotと設定の対応を記録しました。対象データの復元確認を先に行い、その後で保持対象を確認してpruneへ進みます。バックアップの鮮度は起動や再試行ではなく、実際に成功したsnapshotで評価します。

対象データの取り出しを確認した範囲と、全アプリの起動・認証情報の回復を含む完全復旧は引き続き別です。保守時間と取得失敗の扱いは[監視・障害調査の記事](/insights/openclaw-monitoring-investigation/)も参照してください。

## 復元したファイルを期待値と照らす

次の例を空のフォルダーに `check.mjs` として保存し、`node check.mjs` を実行します。Node.js 24.24.0 の標準機能だけを使います。

```js
const expected = new Map([
  ["config", "v2"],
  ["data", "abc"],
]);
for (const restored of [
  { config: "v2" },
  { config: "v1", data: "abc" },
  { config: "v2", data: "abc" },
]) {
  console.log(
    [...expected].filter(([k, v]) => restored[k] !== v).map(([k]) => k),
  );
}
```

**実行結果**（確認日 2026年12月21日）

```text
[ 'data' ]
[ 'config' ]
[]
```

欠落と古い版の両方を拾えます。実際に差が出たらスナップショットの日時と復元先を照合します。この比較は小さな文字列だけです。R2からの取得、権限、データベースの起動可否は別途確認します。
