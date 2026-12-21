---
title: "Astro网站无障碍改进实践指南"
description: "Astro无障碍改进可从联系表单等用户需要完成的任务开始。"
date: 2026-03-25T12:00
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
tags: ["技术", "Astro", "无障碍"]
image: "/images/insights/covers/astro-accessibility-guide-cover-v2.webp"
callout:
  type: info
  title: 无障碍适配是"面向所有人的UX改善"
  text: "无障碍并不只是为残障人士服务的。键盘操作、对比度、焦点显示直接关系到所有用户的易用性。做得越多，网站整体品质提升越大，是一项回报丰厚的投资。"
processFigure:
  title: 无障碍改进的推进流程
  steps:
    - title: 自动检查
      description: 使用axe DevTools和Lighthouse筛查出可以机器检测的问题。
      icon: i-lucide-scan
    - title: 手动检查
      description: 通过键盘操作和屏幕阅读器进行实际使用体验。
      icon: i-lucide-hand
    - title: 修复
      description: 添加aria属性、修正对比度、增加焦点样式。
      icon: i-lucide-wrench
    - title: 复查
      description: 确认PageSpeed的Accessibility得分达到100分。
      icon: i-lucide-check-circle
checklist:
  title: 当时实施的无障碍改进项目
  items:
    - text: 文本对比度达到4.5:1以上（大号文字为3:1以上）
      checked: true
    - text: 所有交互元素都有focus-visible样式
      checked: true
    - text: 装饰性图标已添加aria-hidden="true"
      checked: true
    - text: 外部链接已有屏幕阅读器提示
      checked: true
    - text: 表单具有内联验证和aria-invalid联动
      checked: true
    - text: 图片已添加width/height属性（防止CLS）
      checked: true
    - text: 列表元素已添加role="list"（针对list-style:none的补救）
      checked: true
faq:
  title: 常见问题
  items:
    - question: axe DevTools和Lighthouse有什么区别？
      answer: "Lighthouse是一个包含性能和SEO在内的综合审计工具，只检查部分无障碍项目。axe DevTools专注于无障碍性，使用更多规则进行细致检查。建议两者并用。"
    - question: 是否应该给所有元素都添加aria属性？
      answer: '不是。如果HTML的语义使用正确，就不需要aria。aria属性是用来补充"仅靠HTML无法传达的信息"的，过度使用反而会导致屏幕阅读器的朗读变得冗余。'
    - question: PageSpeed的Accessibility达到100分就代表符合WCAG标准吗？
      answer: "即使达到100分也不能完全断言符合WCAG标准。Lighthouse的检查项目有限，有些标准（如逻辑阅读顺序、恰当的alt文案等）只能通过手动检查确认。需要自动测试和手动测试双管齐下。"
articleKind: implementation
---

Astro无障碍改进可从联系表单等用户需要完成的任务开始。用键盘输入、修正错误并完成操作，对照[W3C WAI: Forms Tutorial](https://www.w3.org/WAI/tutorials/forms/)检查标签与通知。能否完成任务应独立于下文的自动检查得分验证。

**2026年9月26日补充：** 下文的代码和PageSpeed Accessibility 100分记录的是2026年3月的Astro + UnoCSS网站。当前公司网站的依赖声明为Tailwind CSS 4.3.3。这些局部检查和自动评分不能证明整个网站符合WCAG AA。评估时须确定涵盖的页面与完整流程，并通过自动和人工测试检查所有A级及AA级成功准则（[W3C符合性要求](https://www.w3.org/WAI/WCAG22/Understanding/conformance)）。

## 前言

提到"无障碍适配"，也许你会觉得这是容易被推后的项目。但实际着手后你会发现，对比度、键盘操作、焦点显示的改善直接提升了所有用户的使用体验。

本文按类别介绍了在Astro + UnoCSS网站上达到PageSpeed Accessibility 100分所实施的改善措施。

---

## 装饰性图标的aria-hidden

UnoCSS的Iconify图标（`i-lucide-*`）通常用作视觉装饰，但如果屏幕阅读器将其读出，会以"图片""不明图片"等方式提示，反而造成混淆。

### 解决方法

为装饰性图标添加 `aria-hidden="true"`。

```html
<span class="i-lucide-mail" aria-hidden="true"></span> 联系我们
```

在整个网站30多处图标上实施了此项适配。StatBar、Callout、ServiceCard、ProcessFigure等组件内的图标也容易遗漏，需要特别注意。

---

## 外部链接的屏幕阅读器提示

使用 `target="_blank"` 打开的外部链接，视觉上可以判断是在新标签页打开，但屏幕阅读器用户无法感知。

### 解决方法

为外部链接添加视觉上不可见的补充文本。

```html
<a href="https://example.com" target="_blank" rel="noopener noreferrer">
  Example
  <span class="sr-only">（在新标签页中打开）</span>
</a>
```

使用 `rehype-external-links` 插件，可以自动为Markdown中的外部链接添加 `target="_blank"` 和 `rel`。屏幕阅读器提示文本的添加在模板侧进行。

---

## 确保对比度

PageSpeed Insights最常指出的问题就是对比度不足。

### 常见问题

使用UnoCSS调色板中的 `text-slate-400` 时，相对于白色背景的对比度约为3:1，不满足WCAG AA的4.5:1标准。

### 解决方法

将 `text-slate-400` → `text-slate-500`（对比度4.6:1）即可达标。日期和说明文字等辅助文本中常用此颜色，请在全站范围内检查确认。

---

## focus-visible样式

对于使用键盘操作网站的用户来说，焦点指示器是了解"当前位置"的唯一线索。WCAG 2.4.7要求提供焦点显示。

### UnoCSS中的实现

为按钮和链接设置通用焦点样式。利用UnoCSS的快捷方式功能，只需一处定义就可以全局应用。

```typescript
shortcuts: {
  'ac-btn': '... focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:outline-none',
}
```

`focus-visible` 是一个伪类，在鼠标点击时不显示焦点环，仅在键盘操作时显示。比 `focus` 的UX更好，推荐使用。

### 容易遗漏的元素

- 复制按钮
- 返回顶部按钮
- 锚定广告的关闭按钮
- 模态框的关闭按钮

---

## 内联链接的下划线

PageSpeed会指出"链接仅靠颜色来区分"的问题。这是色觉受限用户无法辨别链接的问题。

### 解决方法

将仅在悬停时显示的下划线改为常驻显示。推荐使用UnoCSS的快捷方式统一管理。

```typescript
shortcuts: {
  'ac-link': 'underline decoration-brand-300 underline-offset-2 hover:decoration-brand-500 transition-colors',
}
```

---

## 关闭搜索后焦点回到哪里

在本站，从折叠菜单打开搜索后再关闭，键盘焦点会回到菜单。此时原来的搜索按钮可能已经隐藏。

不用鼠标打开菜单和搜索，关闭搜索后再按 Tab。焦点位置是否清楚？能否顺畅移到下一项？在菜单折叠前后的两种宽度下测试，也要试试标签较长的语言，因为相同宽度下布局也可能变化。

## 表单的无障碍性

在联系表单等用户需要输入的场景中，无障碍性尤为重要。

### 内联验证

在 `blur` / `input` 事件上即时显示错误消息，并联动以下aria属性：

- `aria-invalid="true"` ― 告知输入无效
- `aria-describedby` ― 引用错误消息的ID

```html
<input type="email" aria-invalid="true" aria-describedby="email-error" />
<p id="email-error" role="alert">请输入有效的电子邮件地址</p>
```

### 必填项标记

仅有视觉上的 `*` 标记是不够的。需要添加面向屏幕阅读器的补充文本。

```html
<span aria-hidden="true">*</span> <span class="sr-only">（必填）</span>
```

<figure class="article-diagram" data-layout="layers" data-tone="violet" data-count="3" aria-labelledby="diagram-astro-accessibility-guide">
  <figcaption>
    <strong id="diagram-astro-accessibility-guide">关联表单标签、操作与提示</strong>
    <span>此图概括 2026 年 3 月示例中的关系；自动检查不能证明整体符合 WCAG。</span>
  </figcaption>
  <ol class="article-diagram__nodes">
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">1</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M4 5h16 M4 10h16 M4 15h10 M4 20h7"/>
        </svg>
      </span>
      <strong>输入项与标签</strong>
      <span>为输入项提供可见标签，并通过星号以外的方式传达必填状态。</span>
    </li>
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">2</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M3 6h18v12H3z M6 9h.01 M9 9h.01 M12 9h.01 M15 9h.01 M18 9h.01 M6 13h.01 M9 13h.01 M12 13h.01 M15 13h.01 M8 16h8"/>
        </svg>
      </span>
      <strong>键盘焦点</strong>
      <span>通过 focus-visible 标示当前输入项，并检查键盘访问与编辑操作。</span>
    </li>
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">3</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M4 5h16v12H9l-5 4z M8 9h8 M8 13h5"/>
        </svg>
      </span>
      <strong>关联错误并播报提示</strong>
      <span>aria-invalid 与 aria-describedby 关联输入项和错误文案；role=alert 通知更新，并补充人工检查。</span>
    </li>
  </ol>
</figure>

---

## figure元素的role属性

为 `<figure>` 元素设置 `role="img"` 会导致子元素对屏幕阅读器隐藏。对于包含图标和说明文本的组件（InsightGrid、ProcessFigure、Timeline），应改为 `role="group"`，以保持内部内容的可访问性。

---

## 列表元素的role属性

使用CSS设置 `list-style: none` 后，Safari的屏幕阅读器（VoiceOver）会不再将其识别为列表，这是一个已知的Bug。

为面包屑导航、侧边栏、页脚的 `<ol>` / `<ul>` 添加 `role="list"` 来解决。请检查所有自定义了外观的列表。

---

## 其他改进

### 图片的width/height属性

未明确指定 `width` 和 `height` 的图片会在加载完成时导致布局偏移（CLS - Cumulative Layout Shift）。头像图片（32×32、48×48、64×64px）和YouTube缩略图（480×360px）等，请为所有图片指定尺寸。

### Hero轮播的aria-live

自动切换的轮播图对屏幕阅读器用户来说感知不到变化。准备一个 `aria-live="polite"` 区域，以"幻灯片 1 / 4：〇〇"的文本形式进行通知。

### dialog的aria-labelledby

`<dialog>` 元素应通过 `aria-labelledby` 引用标题元素的ID，使屏幕阅读器能够读出模态框的用途。

### 分页的aria-current

为当前页码设置 `aria-current="page"`，通过屏幕阅读器通知这是"当前页面"。

### 复制按钮的aria-label更新

复制到剪贴板成功时，动态更新 `aria-label` 为"已复制"，通过屏幕阅读器通知状态变化。

---

## 表单标签 — 本地验证

在空目录中将代码保存为 `check.mjs`，运行 `node check.mjs`。只需 Node.js 24.24.0 的内置功能。

```js
const ids = ["name", "mail", "mail"];
for (const target of ["name", "mail", "phone"]) {
  console.log(target, ids.filter((id) => id === target).length);
}
```

**实测输出 (2026-12-21)**

```text
name 1
mail 2
phone 0
```

每个标签应当只匹配一个字段。同步修改 for 和 id，再点击标签并用读屏软件验证。

## 总结

无障碍改进的每一项都是小改动，但积累起来可以大幅提升网站整体的品质。效果最显著的是以下三项：

1. **focus-visible的全局应用**：键盘导航体验得到了显著改善
2. **对比度修正**：仅将 `text-slate-400` → `text-slate-500` 就通过了WCAG AA标准
3. **外部链接的屏幕阅读器提示**：结合 `rehype-external-links` 自动适配所有链接

建议先用axe DevTools扫描网站，从可自动检测的问题开始着手解决。

---

## 本文所属系列

本文是"[Astro网站品质改善指南](/blog/website-improvement-batches/)"系列的一部分。也有关于性能、SEO和UX改善的独立文章。

## 补充：迁移到 Tailwind CSS v4 时也要验证操作体验

2026年9月30日补充。 迁移到 Tailwind CSS v4 后，应在生产页面再次确认原有 CSS reset 与 Preflight 的关系、CMS 图标、可见焦点和减少动态效果。是否关闭 Preflight 应结合现有样式决定，而非推荐给所有网站。

[Tailwind v4](https://tailwindcss.com/docs/upgrade-guide) / [Preflight](https://tailwindcss.com/docs/preflight)

## 2026年10月6日补充：认证按钮与注册后的引导

匿名化的改进替换为认证provider的官方图标，并检查了生产显示。可让读屏了解目的的名称是独立验证项。不能只依赖图标，还要检查按钮名称、键盘focus和注册后下一步的入口。

引导与focus实现检查，与用户实际完成注册的受验不同。这些记录尚未确认实际注册全流程或读屏测试，也不证明适配所有provider和辅助技术。
