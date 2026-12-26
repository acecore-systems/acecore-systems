---
title: 自动化 Paper 与 Dynmap 的渲染测试。恢复地形后，地图是否也会恢复原状
description: 在 Minecraft 测试世界中，比较方块更改与撤除前后的状态。本文介绍一种避免将已停止渲染的地图误判为合格的方法。
date: "2026-12-26T11:30:00+09:00"
author: gui
image: /images/insights/covers/minecraft-latency-investigation-cover-v1.webp
tags:
  - Minecraft
  - Paper
  - Dynmap
processFigure:
  eyebrow: 结构图
  title: 渲染与恢复的核对
  steps:
    - title: 测试世界
      description: 保存初始渲染
      icon: i-lucide-inbox
    - title: 更改地形
      description: 等待目标瓦片发生变化
      icon: i-lucide-settings
    - title: 恢复地形
      description: 再次核对差异是否消失
      icon: i-lucide-check
---

即使打开地图图像，如果在更改方块后图像仍保持原来的画面，也说明更新已经停止。如果只比较初始状态与恢复后的状态，那么就连从未更新过的地图也会被误判为通过。

希望自动判定 Paper 的地形更改是否已反映到 Dynmap 的人，可以利用本测试来区分瓦片的重新压缩与渲染变化。

确认日期　2026年12月21日

## 将中途是否发生变化也作为合格条件

在渲染条件相同的测试世界中，将更改前、更改后和撤除后的常规瓦片保存到不同的文件夹。下面是一个仅试用比较处理的示例。由于使用小型字节序列代替图像，因此即使没有服务器也可以尝试。

使用 Python 3.13，将以下代码保存到 `example.py`，并执行 `python example.py`。

```python
from pathlib import Path
from hashlib import sha256
from tempfile import TemporaryDirectory

def snapshot(folder):
    return {p.relative_to(folder).as_posix(): sha256(p.read_bytes()).hexdigest()
            for p in folder.rglob("*.png")}
def diff(a,b):
    return sorted(k for k in a.keys() | b.keys() if a.get(k) != b.get(k))

with TemporaryDirectory() as temp:
    root = Path(temp)
    files = [root/f"{i}.png" for i in range(3)]
    for p in files:
        p.write_bytes(b"original")
    before = snapshot(root)
    assert before
    for p in files[:2]:
        p.write_bytes(b"changed")
    middle = snapshot(root)
    for p in files[:2]:
        p.write_bytes(b"original")
    after = snapshot(root)
    assert diff(before,middle) == ["0.png","1.png"]
    assert before == after
    print(diff(before,middle), diff(before,after))
```

执行结果

```text
['0.png', '1.png'] []
```

只有更改对象中的 2 张瓦片发生了变化，恢复后的差异为空。在实际的隔离测试中，我们在 Paper 1.21.4 和 26.2 中更改了 64 个方块，并确认了 2 张常规瓦片的变化情况以及撤除后的匹配情况。瓦片数量会根据地形位置或渲染范围的不同而变化。

规格确认请参考[Paper 任务执行与线程](https://docs.papermc.io/paper/dev/scheduler/)。

## 在实际世界中要等待什么

在测试用的平坦区域固定坐标和视角，先完成全面渲染。接下来，在相同高度放置一个 8×8 的醒目方块，并等待目标图像更新。为避免在目标发生变化之前就判定为稳定，请按检测更改、消除渲染等待、连续重新加载后保持一致的顺序进行确认。超时即视为失败。

方块操作应由服务器端合适的执行线程来完成，图像比较则移交给单独的进程。PNG 的压缩方式一旦变化，即使是相同的画面，文件也会有所不同；如果出现差异，请同时比较解码后的像素。

还请参阅[Dynmap 源码与配置](https://github.com/webbukkit/dynmap)。

## 将 PNG 还原为像素后，等待连续 2 次保持一致

请先使用 python -m pip install Pillow 进行准备。对象为固定了白天地图和缩放级别的 1 张瓦片。假设可以同时获取渲染等待数量和瓦片，我们先在内存中的 PNG 上试行判定。

通过[Dynmap 操作命令](https://github.com/webbukkit/dynmap/wiki/Commands)和[Pillow 图像读取](https://pillow.readthedocs.io/en/stable/reference/Image.html)，可以确认所使用功能的规格。

在空的工作文件夹中，将以下代码保存到 `lab.py`，然后使用 Python 3.13 执行 `python lab.py`。

```python
from io import BytesIO
from PIL import Image
from hashlib import sha256
def tile(color,level):
    b=BytesIO()
    Image.new("RGB",(32,32),color).save(b,"PNG",compress_level=level)
    return b.getvalue()
def pixels(data):
    with Image.open(BytesIO(data)) as image:
        return image.size,sha256(image.convert("RGBA").tobytes()).digest()
def wait(samples,previous):
    last=None
    for n,(jobs,data) in enumerate(samples,1):
        current=pixels(data)
        if jobs or current==previous:
            last=None
            continue
        if current==last: return n,current
        last=current
    raise TimeoutError
a,b,c=tile("green",0),tile("red",6),tile("green",9)
assert a!=c and pixels(a)==pixels(c)
n,changed=wait([(0,a),(1,b),(0,b),(0,b)],pixels(a))
m,restored=wait([(0,b),(0,a),(0,c)],changed)
assert restored==pixels(a)
print(n,m,restored==pixels(a))
try: wait([(0,a)]*4,pixels(a))
except TimeoutError: print("unchanged")
else: raise AssertionError
```

验证结果

```text
4 3 True
unchanged
```

更改在第 4 次确认、恢复在第 3 次确认后即可确定。在实际服务器中，我们在隔离的测试世界里保存可见位置的方块状态和瓦片，并在服务器线程上放置标记。另行启动一个进程，以每秒 1 次的频率进行监控，最多监控 60 次，并预先安排即使失败也能通过 finally 将方块状态恢复为原来的处理。恢复完成后，请以更改时的像素为基准再次等待。由于仅凭图像无法了解渲染等待数量，因此如果无法获取，就将其记录为未确认。

相关文章　[地图瓦片迁移](/insights/dynmap-512-migration/)
