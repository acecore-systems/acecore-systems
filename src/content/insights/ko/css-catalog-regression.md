---
title: 디자인 시스템 예제만 올바른가? Playwright로 배포 CSS와의 차이 감지하기
description: 예제 화면에만 있는 장식을 Playwright로 찾아내는 방법. 배포용 CSS와 동일한 컴포넌트를 별도의 페이지에 각각 로드하고 계산된 값을 비교합니다.
date: "2026-12-24T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-ux-and-code-quality-cover-v2.webp
tags:
  - Playwright
  - CSS
  - 디자인 시스템
processFigure:
  eyebrow: 구성도
  title: 동일한 컴포넌트를 두 환경에서 비교하기
  steps:
    - title: 동일한 HTML
      description: 선택 중인 요소를 고정하기
      icon: i-lucide-inbox
    - title: 독립적인 2개의 페이지
      description: 예제용과 배포용을 로드하기
      icon: i-lucide-settings
    - title: 계산된 값
      description: 서로 다른 속성을 표시하기
      icon: i-lucide-check
---

컴포넌트 카탈로그에서는 선택 중인 항목에 밑줄이 표시되지만, 도입한 환경에서는 표시되지 않습니다. CSS 파일 내용을 비교해도 카탈로그 측에서 추가한 오버라이드가 원인이라면 차이는 드러나지 않습니다.

컴포넌트를 배포하는 담당자는 CSS 예제에서는 확인되지 않던 좁은 화면에서의 텍스트 잘림을 CI에서 감지합니다.

확인일 2026년 12월 21일

## 일부러 망가뜨린 예제로 테스트 검증하기

Python에 playwright를 설치하고 python -m playwright install chromium 명령으로 관리 버전의 Chromium을 준비합니다. HTML은 동일하게 유지하고 한쪽에만 여분의 밑줄을 추가합니다. 브라우저가 결정한 최종값을 동일한 요소에서 읽어옵니다.

Python 3.13으로 다음 코드를 `example.py`에 저장하고, `python example.py`을 실행합니다.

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

실행 결과

```text
none underline
```

출력 결과의 왼쪽은 배포판, 오른쪽은 예제입니다. 색상·배경·굵기는 동일하지만 밑줄만 다릅니다. 오버라이드를 제거하면 4개 항목이 일치했습니다. 실제 수정에서도 예제 페이지 전용 장식을 제거하고, 41개 배포처용 CSS를 검증했습니다. 이는 전체 사이트의 모든 화면을 확인했다는 의미는 아닙니다.

사양 확인에는 [MDN의 getComputedStyle](https://developer.mozilla.org/ja/docs/Web/API/Window/getComputedStyle)을 사용합니다.

## 실제 컴포넌트로 교체할 때

inspect에 전달하는 문자열을 빌드한 CSS와 예제 측에서 추가되는 CSS로 교체합니다. 화면 너비, 다크 모드, 선택 상태와 포커스를 하나씩 변경합니다. 같은 페이지에서 2종류를 잇달아 로드하면 이전 지정이 그대로 남아 있으므로, 예제에서는 매번 새 페이지를 만듭니다.

텍스트 줄 바꿈이나 아이콘 잘림은 4개 항목이 일치한다는 것만으로는 파악할 수 없습니다. 긴 레이블을 배치하고 요소의 높이와 스크린샷도 비교합니다.

[Playwright 어서션](https://playwright.dev/docs/test-assertions)도 참조해 주세요.

## 좁은 화면에서만 깨지는 예제를 대조군으로 삼기

예제에서만 긴 문자열 중간에서 줄 바꿈이 가능한 상태를 만듭니다. 표시 너비를 변경했을 때의 scrollWidth와 clientWidth 차이로 영역을 넘어섰는지를 판정합니다.

[Playwright 설치](https://playwright.dev/python/docs/intro)에서 사용하는 기능의 사양을 확인할 수 있습니다.

빈 작업 폴더에서 다음 코드를 `lab.py`에 저장하고, Python 3.13으로 `python lab.py`을 실행합니다.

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

검증 결과

```text
320 [True, False]
768 [False, False]
```

320px 너비에서는 배포판만 True가 됩니다. 실제 테스트에서는 page.add_style_tag(path="dist/components.css")로 빌드 결과물을 읽고 동일한 HTML과 폰트를 사용합니다. 먼저 대조군의 실패를 확인하고, 수정 후에는 양쪽 모두 False를 기대값으로 설정합니다. 실패 시 page.screenshot으로 화면을 저장하면 텍스트 잘림과 의도한 가로 스크롤을 구분할 수 있습니다.

관련 글: [Astro 사이트 접근성 개선 실전 가이드](/insights/astro-accessibility-guide/)
