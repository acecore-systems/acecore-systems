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

React NativeのiOSアプリに着信処理を組み込む人が、通知とSIPを呼ごとに突き合わせる処理を設計します。

確認日　2026年12月21日

## 電話番号を通話の識別子にしない

交換機側で発行した通話ごとの共通IDを使い、iOS側でCallKitのUUIDと対応させます。通知での着信報告はSwift側で進め、React Nativeは起動後に状態を受け取ります。以下は1通話の表示順を検証するモデルです。

Node.js 24 での実行例です。次のコードを `example.mjs` に保存し、`node example.mjs` を実行します。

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

仕様の確認には[AppleのVoIP通知処理](https://developer.apple.com/documentation/pushkit/responding-to-voip-notifications-from-pushkit)を使います。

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

[CallKitのCXProvider](https://developer.apple.com/documentation/callkit/cxprovider)も参照してください。

## 報告中に番号が届いたら、完了時に反映する

サーバーで通話UUIDを発行し、VoIP通知とSIP側のメタデータに同じ値を入れます。電話番号は同時着信の識別に使えません。Native側で直列にイベントを扱う前提で、二つの呼の順番を入れ替えます。

[CallKitの応答処理](https://developer.apple.com/documentation/callkit/cxproviderdelegate)、[React Nativeのネイティブモジュール](https://reactnative.dev/docs/turbo-native-modules-introduction)で、利用する機能の仕様を確認できます。

Node.js 24 で次のコードを `lab.mjs` に保存し、`node lab.mjs` で実行します。

```javascript
import assert from "node:assert/strict";
const calls = new Map(),
  log = [];
function step(id, event, name) {
  const s = calls.get(id) ?? { phase: "new" };
  calls.set(id, s);
  if (event === "sip") s.name = name;
  if (event === "push" && s.phase === "new") {
    s.phase = "reporting";
    log.push(["report", id, s.name ?? "?"]);
    s.sent = s.name;
  }
  if (event === "ok" && s.phase === "reporting") s.phase = "live";
  if (event === "failed" || event === "end") s.phase = "closed";
  if (s.phase === "live" && s.name && s.name !== s.sent) {
    log.push(["update", id, s.name]);
    s.sent = s.name;
  }
}
step("a", "push");
step("b", "sip", "Bob");
step("a", "sip", "Ann");
step("b", "push");
step("b", "failed");
step("a", "ok");
step("a", "end");
step("a", "sip", "late");
assert.deepEqual(log, [
  ["report", "a", "?"],
  ["report", "b", "Bob"],
  ["update", "a", "Ann"],
]);
console.log(JSON.stringify(log));
```

検証結果

```text
[["report","a","?"],["report","b","Bob"],["update","a","Ann"]]
```

実装ではPKPushRegistryDelegateで着信を受け、JSの起動を待たず下の処理を呼びます。結果を同じ直列キューへ戻し、okで保留中の表示名をupdateCallerへ渡します。失敗時はSIPセッションを解放し、PushKitの完了処理も一度だけ実行します。CXProviderDelegateの応答アクションは同じUUIDのセッションに渡し、接続結果に応じてfulfillまたはfailを呼びます。閉じた呼の記録には保持期限を設けます。以下は端末での検証が必要な接続部分です。

```swift
import CallKit

func report(_ provider: CXProvider, id: UUID, label: String?,
            result: @escaping (UUID, Error?) -> Void,
            completion: @escaping () -> Void) {
    let info = CXCallUpdate()
    info.remoteHandle = CXHandle(type: .generic, value: label ?? "着信")
    provider.reportNewIncomingCall(with: id, update: info) { error in
        result(id, error)
        completion()
    }
}
```

関連記事　[複数サービスの状態管理](/insights/multi-service-session-lifecycle/)
