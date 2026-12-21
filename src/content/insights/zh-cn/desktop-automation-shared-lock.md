---
title: "安全隔离认证界面的自动操作：防止共享桌面上的同时输入"
description: "介绍多个自动化流程操作同一界面时，如何设计互斥范围、冲突时的停止机制以及提交前的再次确认。"
date: "2026-11-17T12:00:00+09:00"
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
image: /images/insights/covers/multi-service-session-lifecycle-cover-v1.webp
tags: ["认证", "自动化", "运维"]
processFigure:
  title: "锁的归属"
  steps:
    - title: "输入"
      description: "owner"
      icon: i-lucide-inbox
    - title: "检查"
      description: "锁的归属"
      icon: i-lucide-settings
    - title: "结果"
      description: "1 enter"
      icon: i-lucide-check
articleKind: implementation
---

当多个自动化流程同时操作同一桌面时，一个流程可能会在另一个流程打开的界面中输入内容。处理认证界面时，重要的是将界面操作限制为每次一个流程，并在提交前立即确认目标。下面以不使用敏感信息或实际连接目标的模拟测试为例进行说明。

<figure class="article-diagram" data-layout="flow" data-tone="blue" data-count="3" aria-labelledby="diagram-desktop-lock">
  <figcaption><strong id="diagram-desktop-lock">防止界面操作冲突</strong><span>在使用共享界面期间，限制为只有一个操作流程。</span></figcaption>
  <ol class="article-diagram__nodes">
    <li><strong>获取操作权</strong><span>如果其他流程正在使用，则不进入界面。</span></li>
    <li><strong>再次确认目标</strong><span>提交前核对界面和连接目标。</span></li>
    <li><strong>释放并确认结果</strong><span>界面操作完成后，另行确认结果。</span></li>
  </ol>
</figure>

## 将同一桌面视为共享资源

即使每个自动化流程都有各自的锁，只要实际操作的是同一界面，就无法防止冲突。使用同一桌面的流程应参与共同的互斥机制，未能获取锁的流程应在点击或输入前停止。作为控制共享资源并发访问的机制示例，也可以参考[Windows 互斥锁的说明](https://learn.microsoft.com/en-us/windows/win32/sync/using-mutex-objects)。

在输入和界面切换期间保持互斥，并在提交前再次确认当前界面和连接目标。是否需要在耗时较长的外部处理期间继续占用界面，应根据实际使用界面的范围来判断。设计中还应考虑异常时如何释放锁、处理中断后的界面状态，以及如何处理结果不明的提交。

## 在模拟界面中验证的内容

对于内部已注册的认证流程，我们将界面切换以及提交前的再次确认和操作纳入了共享互斥的范围。在固定的模拟界面中，我们验证了提交成功、因冲突而停止、进入多因素认证以及点击时发生异常的情况。这并不代表使用实际认证信息进行过测试，也不代表适用于所有网站。

如果无法确定是否已经提交过，不要反复重试，而应确认目标系统的状态。锁是一种降低错误输入风险的机制，不能替代身份验证、授权，以及对输入内容和提交结果的确认。

## 首先尝试的事项

准备一个虚构表单，同时启动两个流程。确认只有一个流程进行操作，另一个流程在输入前停止；即使中途发生异常，后续流程也能够恢复执行。还应增加界面中途发生变化的情况，确保再次确认失败时不提交。确认日期：2026年11月17日。

## 锁的归属 — 本地验证

在空目录中将代码保存为 `check.mjs`，运行 `node check.mjs`。只需 Node.js 24.24.0 的内置功能。

```js
let owner;
function acquire(id) {
  if (owner === undefined) owner = id;
  console.log(id, owner === id ? "enter" : "wait");
}
function release(id) {
  if (owner === id) owner = undefined;
}
acquire(1);
acquire(2);
release(1);
acquire(2);
release(1);
console.log("owner", owner);
```

**实测输出 (2026-12-21)**

```text
1 enter
2 wait
2 enter
owner 2
```

每次申请使用新编号。迟到的释放请求不能影响新持有者。在共享存储中原子地比较并更新，操作前再次确认。
