---
title: "使用Git和DVC恢复视频与音乐编辑素材：分别验证播放和编辑"
description: "介绍如何关联Git中的编辑定义与DVC中的素材，并依次验证哈希、播放及在编辑应用中重新保存。"
date: "2026-11-17T12:00:00+09:00"
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
image: /images/insights/covers/restic-r2-backup-verification-cover-v1.webp
tags: ["Git", "DVC", "制作"]
processFigure:
  title: "音频素材"
  steps:
    - title: "输入"
      description: "voice.wav"
      icon: i-lucide-inbox
    - title: "检查"
      description: "音频素材"
      icon: i-lucide-settings
    - title: "结果"
      description: "missing [ 'voice.wav' ]"
      icon: i-lucide-check
articleKind: implementation
---

即使视频或音乐的成品文件可以播放，也不一定能恢复编辑，素材引用失效或缺少应用程序都可能造成障碍。使用Git管理编辑定义、通过DVC关联大型素材的版本时，应分别记录已恢复到什么程度。

<figure class="article-diagram" data-layout="flow" data-tone="blue" data-count="3" aria-labelledby="diagram-git-dvc-creative-restore">
  <figcaption><strong id="diagram-git-dvc-creative-restore">使用Git和DVC恢复视频与音乐编辑素材：分别验证播放和编辑</strong><span>介绍如何关联Git中的编辑定义与DVC中的素材，并依次验证哈希、播放及在编辑应用中重新保存。</span></figcaption>
  <ol class="article-diagram__nodes">
    <li><strong>固定版本</strong><span>对应编辑定义与素材引用。</span></li>
    <li><strong>独立恢复</strong><span>从空缓存获取并核对哈希。</span></li>
    <li><strong>验证用途</strong><span>分别测试导出播放和编辑、重新保存。</span></li>
  </ol>
</figure>

## Git和DVC需要对应哪些内容

在Git中保存编辑项目、素材台账和DVC引用信息，将大型视频、音频素材交由DVC管理。素材的来源和使用条件也应记录在台账中。Git中有引用并不能证明素材本体已保存，因此要分别确认素材已上传至存储位置，以及能够独立获取素材。可以通过[DVC pull说明](https://doc.dvc.org/command-reference/pull)了解如何获取与引用对应的数据。

## 从空缓存恢复并核对

在内部视频制作平台中，我们使用独立的空缓存切换了2个版本，并核对了切回原版本后素材的SHA-256。我们还检查了编辑定义中的相对引用，从原始位置和恢复位置生成的8秒视频逐字节一致。这只是有限的本地恢复和导出结果，并不能证明可以从外部存储位置或其他PC恢复，也不能证明可以在编辑界面中重新保存。

在另一个视频版本中，我们将60个素材从本地存储位置恢复到空缓存，并核对了哈希和编辑定义中的引用。该测试未进行云同步，也未在编辑界面中重新加载。如果存储位置发生变化，应针对新的存储位置重新执行相同步骤。

在另一项音乐制作测试中，我们从独立的本地缓存恢复了7个媒体文件，核对了哈希、大小，以及3个分轨和视频编辑定义中的相对引用。我们使用Ardour的native处理进行保存、重新加载和全长导出，与固定WAV的PCM差异为0。这是通过native处理进行的验证。该测试未执行在界面中操作、编辑、另存为并重新打开的完整GUI验证，也未从外部存储位置进行全新恢复或在其他PC上验证。

## 验证能否播放和编辑

1. 将目标Git版本和素材恢复到不会覆盖原件的位置。
2. 检查台账中的哈希、引用路径以及是否有素材缺失。
3. 播放导出的视频或音频，检查时长和内容是否缺失。
4. 在编辑应用中打开，另存为后再次打开，检查编辑状态。

应用版本、字体、插件、音源和权利也会影响恢复。即使自动比较结果一致，声音和画面的质量是否符合预期仍需人工确认。请先使用虚构素材制作的短项目测试整套步骤，并记录验证日期和尚未验证的存储位置。验证日期：2026年11月17日。

## 音频素材 — 本地验证

在空目录中将代码保存为 `check.mjs`，运行 `node check.mjs`。只需 Node.js 24.24.0 的内置功能。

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

**实测输出 (2026-12-21)**

```text
missing [ 'voice.wav' ]
missing []
```

仅恢复混音文件仍缺少人声。比较编辑器引用路径与 DVC 恢复路径，另行测试播放和插件。
