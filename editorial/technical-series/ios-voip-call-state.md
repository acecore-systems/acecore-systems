---
title: "React NativeでIP電話を作る。PushKitとSIPの着信をCallKitで一つにまとめる"
description: "React Nativeの起動前に着信を受けるiOSアプリで、PushKitとSIPの到着順が変わっても同じCallKitの画面を更新する設計を試します。"
date: "{{PUBLISH_DATE}}"
author: gui
image: /images/insights/covers/multi-service-session-lifecycle-cover-v1.webp
tags: ["iOS", "React Native", "CallKit"]
processFigure:
  eyebrow: 構成図
  title: "着信の二つの入口"
  steps:
    - title: "Swiftの受信処理"
      description: "PushKitとSIPを受け取る"
      icon: i-lucide-inbox
    - title: "通話ごとの状態"
      description: "共通IDをUUIDに対応付ける"
      icon: i-lucide-settings
    - title: "CallKitとアプリ"
      description: "着信を報告して表示を更新"
      icon: i-lucide-check
---

iPhoneで着信を受けると、呼び出し通知と相手の番号が別々の経路から届くことがあります。両方で着信画面を作ると二重に鳴り、番号がそろうまで待つと着信の報告が遅れます。

## 電話番号を通話の識別子にしない

交換機側で発行した通話ごとの共通IDを使い、iOS側でCallKitのUUIDと対応させます。通知での着信報告はSwift側で進め、React Nativeは起動後に状態を受け取ります。以下は1通話の表示順を検証するモデルです。

Node.js 24 での実行例です。拡張子 .mjs で保存し、node example.mjs のように実行します。

```javascript
import assert from "node:assert/strict";
function replay(events) {
  let ended = false,
    reported = false,
    name = "着信";
  const calls = [];
  for (const e of events) {
    if (ended) continue;
    if (e === "end") {
      ended = true;
      if (reported) calls.push("end");
    } else if (e === "push" && !reported) {
      reported = true;
      calls.push("report:" + name);
    } else if (e === "sip" || e === "private") {
      name = e === "private" ? "非通知" : "テスト窓口";
      if (reported) calls.push("update:" + name);
    }
  }
  return calls;
}
assert.deepEqual(replay(["sip", "push"]), ["report:テスト窓口"]);
assert.deepEqual(replay(["push", "end", "sip"]), ["report:着信", "end"]);
console.log(replay(["push", "private", "end", "sip"]).join(" → "));
```

実行結果

```text
report:着信 → update:非通知 → end
```

番号が先なら最初の表示から反映し、後着なら表示を更新します。切断後の遅いSIP情報は画面を復活させません。非通知と判定した通話で連絡先検索から名前を復元しないようにします。

## Swiftで既存の着信を更新する

既存の構成では、SwiftでPushKitを登録してCallKitに着信を報告し、同じ呼のSIP情報で表示を更新する経路を模擬試験しました。下は報告済みの呼を更新する部分です。受信ハンドラ全体は含みません。

実装時にはAppleの要件に沿ってVoIP通知を速やかに報告し、報告の完了・エラーも扱います。モデルの終了判定を、そのまま通知を無視する分岐に使わないでください。端末ロック、アプリ未起動、利用者による強制終了は別の試験条件です。特に強制終了後の着信はここでは確認していません。

以下は組み込み用の抜粋です。上の実行結果には含みません。

```swift
import CallKit

func updateCaller(_ provider: CXProvider, uuid: UUID, label: String) {
    let change = CXCallUpdate()
    change.localizedCallerName = label
    provider.reportCall(with: uuid, updated: change)
}
```

## 参考資料

- [AppleのVoIP通知処理](https://developer.apple.com/documentation/pushkit/responding-to-voip-notifications-from-pushkit)
- [CallKitのCXProvider](https://developer.apple.com/documentation/callkit/cxprovider)
- [複数サービスの状態管理](/insights/multi-service-session-lifecycle/)
