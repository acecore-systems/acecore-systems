---
title: "GitとDVCで動画・音楽の編集素材を復元する：再生と編集を分けて確認"
description: "Gitの編集定義とDVCの素材を対応付け、ハッシュ、再生、編集アプリでの再保存を順に確認する方法を紹介します。"
date: "2026-11-17T12:00:00+09:00"
author: gui
image: /images/insights/covers/restic-r2-backup-verification-cover-v1.webp
tags: ["Git", "DVC", "制作"]
lastUpdated: "2026-12-21T09:45:00+09:00"
articleKind: implementation
processFigure:
  eyebrow: 構成図
  title: "必要な相対パスから復元漏れまで"
  steps:
    - title: "入力"
      description: "編集定義に残るファイル名"
      icon: i-lucide-inbox
    - title: "処理"
      description: "空の作業先へ一つずつ配置"
      icon: i-lucide-settings
    - title: "出力"
      description: "揃っていない素材を列挙"
      icon: i-lucide-check
---

動画や音楽の完成ファイルが再生できても、素材の参照切れやアプリの不足で編集を再開できるとは限りません。Gitで編集定義を管理し、DVCで大きな素材の版を対応付けるときに、復元できた範囲を分けて記録します。

<figure class="article-diagram" data-layout="flow" data-tone="blue" data-count="3" aria-labelledby="diagram-git-dvc-creative-restore">
  <figcaption><strong id="diagram-git-dvc-creative-restore">GitとDVCで動画・音楽の編集素材を復元する：再生と編集を分けて確認</strong><span>Gitの編集定義とDVCの素材を対応付け、ハッシュ、再生、編集アプリでの再保存を順に確認する方法を紹介します。</span></figcaption>
  <ol class="article-diagram__nodes">
    <li><strong>版を固定</strong><span>編集定義と素材の参照を揃える。</span></li>
    <li><strong>独立して復元</strong><span>空のキャッシュから取得しハッシュを照合。</span></li>
    <li><strong>用途を確認</strong><span>書き出し再生と編集・再保存を別々に試す。</span></li>
  </ol>
</figure>

## GitとDVCで何を揃えるか

Gitには編集プロジェクト、素材台帳、DVCの参照情報を保存し、大きな映像・音声素材はDVCの管理対象にします。素材の出所や利用条件も台帳に記録します。Gitに参照があるだけでは素材本体が保存された証拠にならないため、保存先への投入と独立した取得を別に確認します。[DVCのpullの説明](https://doc.dvc.org/command-reference/pull)では、参照に対応するデータを取得する方法を確認できます。

## 空のキャッシュから復元して照合する

社内の動画制作基盤では、独立した空キャッシュを使って2つの版を切り替え、元の版へ戻した素材のSHA-256を照合しました。編集定義の相対参照も確認し、元と復元先から生成した8秒の動画はバイト単位で一致しました。これは限定されたローカル復元と書き出しの結果で、外部保存先や別PCからの復元、編集画面での再保存を証明するものではありません。

別の動画版では60素材をローカル保存先から空キャッシュへ復元し、ハッシュと編集定義の参照を照合しました。この試験ではクラウド同期や編集画面での再読込は未実施でした。保存先が変わるなら、同じ手順を新しい保存先に対してやり直します。

音楽制作の別の試験では、独立したローカルキャッシュから7媒体を復元し、ハッシュとサイズ、3ステムと映像編集定義の相対参照を照合しました。Ardourのnative処理で保存・再読込・全尺出力を行い、固定WAVとのPCM差は0でした。これはnative処理による確認です。画面を操作して編集・別名保存・再オープンする一連のGUI確認、外部保存先からの新規復元、他PCでの確認はこの試験では実施していません。

## 再生できることと編集できることを確認する

1. 原本を上書きしない場所に、対象のGit版と素材を復元する。
2. 台帳のハッシュ、参照パス、素材の欠落を確認する。
3. 書き出した映像や音声を再生し、長さや欠落を確認する。
4. 編集アプリで開き、別名で保存し直し、再度開いて編集状態を確認する。

アプリのバージョン、フォント、プラグイン、音源や権利も復元に影響します。自動比較が一致しても、音や画面の意図どおりの品質は人の確認が必要です。まず架空素材の短いプロジェクトで一連の手順を試し、確認日と未確認の保存先を記録してください。確認日：2026年11月17日。

## 編集プロジェクトの素材不足を空のフォルダーで再現する

実素材で試すときは、未保存の編集があるフォルダーを避け、新たにクローンした作業用コピーで対象のコミットを選びます。Gitで管理した素材台帳と同じ版のDVCメタデータがあることを確認し、保存先を読み取れる環境で `dvc pull` を実行します。取得に失敗したら保存先の設定と対象データの有無を、取得に成功しても参照が切れるなら編集定義から見た相対パスを調べます。

次の例を空のフォルダーに `check.mjs` として保存し、`node check.mjs` を実行します。Node.js 24.24.0 の標準機能だけを使います。

```js
import { mkdtempSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const dir = mkdtempSync(join(tmpdir(), "media-test-"));
try {
  const files = ["mix.wav", "voice.wav"];
  for (const name of files) {
    writeFileSync(join(dir, name), "fixture");
    console.log(
      "missing",
      files.filter((f) => !existsSync(join(dir, f))),
    );
  }
} finally {
  rmSync(dir, { recursive: true });
}
```

**実行結果**（確認日 2026年12月21日）

```text
missing [ 'voice.wav' ]
missing []
```

完成音源だけを戻した段階では声の素材が不足します。実案件では編集ソフトの参照先とDVCで復元した場所を比較します。試験用ファイルの中身は文字列で、音声の再生、DVCの通信、プラグインの互換性は確認できません。
