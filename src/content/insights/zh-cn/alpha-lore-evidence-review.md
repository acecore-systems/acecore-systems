---
title: "检查AI是否与记录矛盾：区分未记载内容与不同事件的正史审查"
description: "将生成的文章与记录对照时，如何区分未记载、矛盾和不同场景？本文介绍阿尔法君固定31个案例的评估及其局限。"
date: "2026-11-17T12:00:00+09:00"
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
image: /images/insights/covers/ai-reply-capability-guardrails-cover-v1.webp
tags: ["AI", "验证", "运营"]
processFigure:
  title: "人数记录"
  steps:
    - title: "输入"
      description: "diary"
      icon: i-lucide-inbox
    - title: "检查"
      description: "人数记录"
      icon: i-lucide-settings
    - title: "结果"
      description: "guests match"
      icon: i-lucide-check
articleKind: implementation
---

当AI根据现有故事或业务记录生成文章时，如果把记录中未写明的内容一律判定为矛盾，就可能连新的表述也一并否决。反过来，我们也不希望漏掉推翻同一事件明确记载内容的文章。本文以阿尔法君正史候选内容的审查为例，梳理判定依据和评估范围。

<figure class="article-diagram" data-layout="flow" data-tone="violet" data-count="3" aria-labelledby="diagram-lore">
  <figcaption><strong id="diagram-lore">将候选内容与记录对照</strong><span>确认对象、事件和时间点相同后再作判定。</span></figcaption>
  <ol class="article-diagram__nodes">
    <li><strong>检查记录</strong><span>查找与候选内容相关的原文和对象。</span></li>
    <li><strong>对照场景</strong><span>查看指向同一事件和时间点的依据。</span></li>
    <li><strong>区分原因</strong><span>区分明确矛盾、超出范围和未记载。</span></li>
  </ol>
</figure>

## 未记载不等于矛盾

例如，如果记录中只写了“散步时看到了白云”，那么那次散步中看到的花是什么颜色，就属于未记载。不能仅凭记录中没有提到，就断定没有看到花。另一方面，如果记录明确写了同一次散步时“没有下雨”，就与“当时下了雨”这一候选内容矛盾。这是用于说明判断区别的虚构示例。

即使有相似的线索，也可能是另一天的散步。应确认对象、事件和时间点相同的依据，也不要把“如果下雨就回去”这样的条件句当作实际下过雨的记录。如果候选内容为时间点明确未确定的场景指定了相反的结果，就将其作为超出范围处理，而不是简单地判定为矛盾。

## 相对日期从哪天算起

假设一篇虚构日记写于2023年，即便在2026年翻译，“三年前的夏天”仍指2020年夏天。具体月日无法确定。

我们核对了[阿尔法的绘图日记](https://asv.acecore.net/zh-cn/alpha-diary/)中157篇文章的9种语言版本。分别记录日记日期、相隔年数和文中无法确定的信息。检查读者能否在不同语言中找到同一时期，同时避免提前透露后文的答案。

## 用固定案例比较改进效果

在内部审查变更记录中，我们以与生产环境相同的模型设置，评估了原有的固定29个案例和2个合成对照案例，共31个案例。v13在全部31个案例中的采纳或否决决定及其原因均符合预期，因错误判定矛盾而触发的重新生成有0次。这是固定数据集上的结果，并不能证明对所有文章的判定准确率，也不能证明生产环境中自然出现的正史追加内容已成功处理。

固定预期结果和输入，比较旧版与新版，并加入失败案例来检查回归。此时，如果无法将记录中的引文与候选内容的主张关联起来，重要的是将其标记为依据不足，以便由人工确认。制作AI评估集时，也可以参考[OpenAI评估最佳实践](https://platform.openai.com/docs/guides/evaluation-best-practices)。

首先，请准备少量实际可公开的记录和虚构对照案例，由人工写出“同一场景”“不同场景”“未记载”“明确矛盾”的预期判定。确认日期：2026年11月17日。

## 人数记录 — 本地验证

在空目录中将代码保存为 `check.mjs`，运行 `node check.mjs`。只需 Node.js 24.24.0 的内置功能。

```js
const diary = new Map([
  ["weather", "rain"],
  ["guests", 0],
]);
for (const [key, value] of [
  ["guests", 0],
  ["weather", "sun"],
  ["food", "rice"],
]) {
  console.log(
    key,
    !diary.has(key)
      ? "unknown"
      : diary.get(key) === value
        ? "match"
        : "conflict",
  );
}
```

**实测输出 (2026-12-21)**

```text
guests match
weather conflict
food unknown
```

零也是有效记录。只有日期、地点和事件相同，比较人数才有意义。
