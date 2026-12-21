---
title: "处理Discord会议音频：录音、转录与停止时的确认"
description: "介绍如何分别设计从音频接收到转录的处理流程，以及同意、保留和停止时的完成确认。"
date: "2026-11-17T12:00:00+09:00"
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
image: /images/insights/covers/nextcloud-talk-operations-notifications-cover-v1.webp
tags: ["Discord", "音频", "运维"]
processFigure:
  title: "会议决定"
  steps:
    - title: "输入"
      description: "lines"
      icon: i-lucide-inbox
    - title: "检查"
      description: "会议决定"
      icon: i-lucide-settings
    - title: "结果"
      description: "review / ok"
      icon: i-lucide-check
articleKind: implementation
---

在根据会议音频生成会议纪要的系统中，除了确保能够接收音频，还需要设计如何向参与者说明情况、音频的发送目的地，以及停止时尚未完成的处理。本文不展示实际对话或音频，而是介绍经过验证的处理边界。

<figure class="article-diagram" data-layout="flow" data-tone="blue" data-count="3" aria-labelledby="diagram-discord-audio-processing-boundaries">
  <figcaption><strong id="diagram-discord-audio-processing-boundaries">处理Discord会议音频：录音、转录与停止时的确认</strong><span>介绍如何分别设计从音频接收到转录的处理流程，以及同意、保留和停止时的完成确认。</span></figcaption>
  <ol class="article-diagram__nodes">
    <li><strong>参加前</strong><span>说明录音、发送目的地和保留情况。</span></li>
    <li><strong>接收与分段</strong><span>对音频分段并追踪处理中任务的数量。</span></li>
    <li><strong>停止</strong><span>关闭新任务接收，并等待正在处理的片段。</span></li>
  </ol>
</figure>

## 分别设计录音与转录

开始前，向参与者说明是否录音、发送目的地、保存期限和使用目的，并确定如何处理不希望参加或被录音的人员。还需要在有人中途加入或会议重新开始时提供清晰的通知。音频和转录内容可能包含个人信息，因此应事先确定访问权限、删除方法以及日志中保留的内容。

从技术上讲，连接、接收音频、分段、转录和生成会议纪要是不同的阶段。通过[Discord语音连接文档](https://docs.discord.com/developers/topics/voice-connections)确认连接的前提条件，并核对实际使用的库及其提供方的条件。

## 释放已完成的任务，停止时等待

在公司内部的Rust版会议机器人中，我们大约每隔15秒或在出现静音时对音频进行分段，并限制转录的并发处理数量。如果将已完成的任务保留到结束，待处理数量的显示中就会混入已完成的任务，因此我们改为只追踪正在运行的任务。停止时，先收取已接收的音频并关闭新任务接收，再等待正在处理的片段完成。

在回归测试中，我们确认连续处理16个片段后，追踪数量会恢复为零，并且停止时会先保存最后一个正在处理的片段再退出。这是对控制流程的测试，并不能证明生产环境中长时间会议的内存变化或所有参与者的音频质量。

## 对照转写稿和会议纪要的结尾

2026年12月检查的一场约81分钟的会议中，记录一直持续到结束前8秒，但决议提取只处理了1,490项中的774项。仅看连接时长和最后保存时间，发现不了后半段的遗漏。

输入文本超出了处理长度上限。我们压缩了重复信息，并让每条决议都能追溯到原发言。部署修复时，还没在下一场长会上验证能否提取最后一条决议。

用一段虚构对话测试，开头提议周三，临近结束改为周五。纪要应写周五，依据也应指向后面的发言。

## 从合成音频开始测试

使用虚构的短音频测试静音、连续发言、处理容量已满以及停止前的片段。分别确认接收、转换、发送和保存完成到了哪一步，并确定失败时的重试和删除方法。在实际会议中启用之前，应先向参与者说明并取得同意，确认权限和保存期限。确认日期：2026年11月17日。

## 会议决定 — 本地验证

在空目录中将代码保存为 `check.mjs`，运行 `node check.mjs`。只需 Node.js 24.24.0 的内置功能。

```js
const lines = [
  [1, "水曜"],
  [8, "保留"],
  [12, "金曜"],
];
const [id, day] = lines.at(-1);
for (const [ref, value] of [
  [1, "水曜"],
  [1, "金曜"],
  [12, "金曜"],
]) {
  console.log(ref, value, ref === id && value === day ? "ok" : "review");
}
```

**实测输出 (2026-12-21)**

```text
1 水曜 review
1 金曜 review
12 金曜 ok
```

即便星期正确，引用最初提议也应退回。实际会议中请人工标注最终决定。
