---
title: 只有设计系统的示例是正确的？用 Playwright 检测与分发 CSS 的差异
description: 使用 Playwright 找出仅存在于示例画面中的装饰。将与分发用 CSS 相同的组件加载到不同页面，并比较计算后的值。
date: "2026-12-24T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-ux-and-code-quality-cover-v2.webp
tags:
  - Playwright
  - CSS
  - 设计系统
processFigure:
  eyebrow: 结构图
  title: 在两种环境中比较同一组件
  steps:
    - title: 相同的 HTML
      description: 固定选中元素
      icon: i-lucide-inbox
    - title: 独立的2个页面
      description: 加载示例用和分发用
      icon: i-lucide-settings
    - title: 计算后的值
      description: 显示不同的属性
      icon: i-lucide-check
---

组件目录中选中项带有下划线，但在部署环境中却没有。即使比较 CSS 文件的内容，如果原因是目录侧添加的覆盖，也看不出差异。

组件分发者通过 CI 检测出在 CSS 示例中被隐藏的窄屏文字截断问题。

确认日期　2026年12月21日

## 用损坏的示例验证测试

在 Python 中安装 playwright，并通过 python -m playwright install chromium 准备托管版 Chromium。HTML 共用，仅给其中一侧额外添加下划线。从同一元素读取由浏览器确定的最终值。

使用 Python 3.13，将下列代码保存到 `example.py`，然后执行 `python example.py`。

```python
from playwright.sync_api import sync_playwright
base = """[aria-current] { color: white; background: navy;
          font-weight: 700; text-decoration: none }"""
extra = "[aria-current] { text-decoration: underline }"
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    def inspect(css):
        page = browser.new_page(viewport={"width":375,"height":700})
        page.set_content(f"<style>{css}</style><a aria-current='page'>選択中</a>")
        result = page.locator("a").evaluate("""el => {
          const s = getComputedStyle(el);
          return [s.color,s.backgroundColor,s.fontWeight,s.textDecorationLine];
        }""")
        page.close()
        return result
    shipped = inspect(base)
    demo = inspect(base + extra)
    print(shipped[-1], demo[-1])
    assert shipped[:3] == demo[:3] and shipped != demo
    assert inspect(base) == shipped
    browser.close()
```

执行结果

```text
none underline
```

输出左侧为分发版，右侧为示例。颜色、背景和字重相同，只有下划线不同。移除覆盖后，4项已全部一致。实际修复中也移除了示例页面特有的装饰，并验证了面向41个分发目标的 CSS。这并不表示已经查看了全站的所有页面。

要确认规范，请使用 [MDN 的 getComputedStyle](https://developer.mozilla.org/ja/docs/Web/API/Window/getComputedStyle)。

## 换成真实组件时

将传递给 inspect 的字符串替换为构建后的 CSS 和示例侧额外添加的 CSS。逐一更改设备宽度、深色模式、选中和焦点状态。在同一页面连续加载2种样式时，先前的指定会残留，因此示例每次都新建页面。

仅凭4项一致，无法判断文字换行或图标缺失。应放置较长的标签，并比较元素的高度和截图。

另请参阅 [Playwright 的断言](https://playwright.dev/docs/test-assertions)。

## 以仅在窄屏下损坏的示例作为对照

仅让示例处于可在长字符串中间换行的状态。通过改变显示宽度时 scrollWidth 与 clientWidth 的差值，判断是否超出边框。

通过 [Playwright 的安装](https://playwright.dev/python/docs/intro)，可以确认所使用功能的规范。

在空工作文件夹中，将下列代码保存到 `lab.py`，并使用 Python 3.13 执行 `python lab.py`。

```python
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser=p.chromium.launch()
    for width in (320,768):
        flags=[]
        for extra in ("","button{overflow-wrap:anywhere}"):
            page=browser.new_page(viewport={"width":width,"height":480})
            page.set_content("<button>"+"W"*44+"</button>")
            page.add_style_tag(content="button{width:100%;font:16px monospace;white-space:normal}"+extra)
            page.evaluate("document.fonts.ready")
            flags.append(page.locator("button").evaluate("e=>e.scrollWidth>e.clientWidth+1"))
            page.close()
        print(width,flags)
        assert flags==[width==320,False]
    browser.close()
```

验证结果

```text
320 [True, False]
768 [False, False]
```

只有320px的分发版会为 True。实际测试时通过 page.add_style_tag(path="dist/components.css") 加载构建产物，并使用相同的 HTML 和字体。首先确认对照组失败，修复后则将两者为 False 设为期望值。失败时用 page.screenshot 保存画面，即可区分文字截断与有意设置的横向滚动。

相关文章: [Astro网站无障碍改进实践指南](/insights/astro-accessibility-guide/)
